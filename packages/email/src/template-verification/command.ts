import { randomUUID } from "node:crypto"
import { lstat, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { basename, dirname, parse, resolve } from "node:path"
import { parseArgs } from "node:util"

import { Cause, Effect, Exit } from "effect"

import type { PublicEmailTemplateDefinition } from "./registry.js"
import {
  EmailTemplateVerificationError,
  type RenderedEmailTemplateFixture,
  verifyPublicEmailTemplatesEffect,
} from "./verification.js"

const commandName = "email:templates:verify"
const artifactManifestName = ".email-template-verification.json"

export async function runEmailTemplateVerificationCommand(
  options: {
    readonly args?: readonly string[]
    readonly cwd?: string
    readonly publicExports?: Readonly<Record<string, unknown>>
    readonly registry?: readonly PublicEmailTemplateDefinition[]
    readonly writeStderr?: (value: string) => void
    readonly writeStdout?: (value: string) => void
  } = {}
): Promise<number> {
  const writeStderr = options.writeStderr ?? ((value) => process.stderr.write(value))
  const writeStdout = options.writeStdout ?? ((value) => process.stdout.write(value))

  try {
    const input = parseCommandInput(options.args ?? process.argv.slice(2), options.cwd)
    const exit = await Effect.runPromiseExit(
      verifyPublicEmailTemplatesEffect({
        publicExports: options.publicExports,
        registry: options.registry,
      })
    )

    if (Exit.isFailure(exit)) {
      const failedReason = exit.cause.reasons.find(Cause.isFailReason)

      if (failedReason) {
        writeStderr(`${JSON.stringify(createFailureReport(failedReason.error), null, 2)}\n`)
      } else {
        writeStderr(
          `${JSON.stringify(createFailureReport(new Error("Email template verification failed.")), null, 2)}\n`
        )
      }

      return 1
    }

    const artifacts =
      input.outputDirectory !== null && input.outputDirectory.length > 0
        ? await writeRenderedArtifacts(exit.value, input.outputDirectory)
        : new Map<string, { readonly html: string; readonly text: string }>()

    writeStdout(
      `${JSON.stringify(
        {
          command: commandName,
          ok: true,
          outputDirectory: input.outputDirectory,
          templates: exit.value.map((template) => ({
            artifacts: artifacts.get(template.id) ?? null,
            exportName: template.exportName,
            htmlBytes: Buffer.byteLength(template.html),
            id: template.id,
            textBytes: Buffer.byteLength(template.text),
          })),
        },
        null,
        2
      )}\n`
    )

    return 0
  } catch (cause) {
    writeStderr(`${JSON.stringify(createFailureReport(cause), null, 2)}\n`)

    return 1
  }
}

function parseCommandInput(args: readonly string[], cwd = process.cwd()) {
  const { values } = parseArgs({
    allowPositionals: false,
    args,
    options: {
      "output-dir": {
        type: "string",
      },
    },
    strict: true,
  })
  const rawOutputDirectory = values["output-dir"]?.trim()

  if (
    values["output-dir"] !== undefined &&
    (rawOutputDirectory === undefined || rawOutputDirectory.length === 0)
  ) {
    throw new Error("--output-dir must not be empty.")
  }

  const outputDirectory =
    rawOutputDirectory !== undefined && rawOutputDirectory.length > 0
      ? resolve(cwd, rawOutputDirectory)
      : null

  if (
    outputDirectory !== null &&
    outputDirectory.length > 0 &&
    outputDirectory === parse(outputDirectory).root
  ) {
    throw new Error("--output-dir must not be a filesystem root.")
  }

  return {
    outputDirectory,
  }
}

async function writeRenderedArtifacts(
  templates: readonly RenderedEmailTemplateFixture[],
  outputDirectory: string
) {
  await mkdir(outputDirectory, {
    recursive: true,
  })
  await assertOutputDirectoryIsSafe(outputDirectory)

  const previousArtifactNames = await readOwnedArtifactManifest(outputDirectory)
  const renderedArtifacts = templates.map((template) => ({
    htmlPath: resolve(outputDirectory, `${template.id}.html`),
    template,
    textPath: resolve(outputDirectory, `${template.id}.txt`),
  }))
  const currentArtifactNames = templates.flatMap((template) => [
    `${template.id}.html`,
    `${template.id}.txt`,
  ])
  const currentArtifactNameSet = new Set(currentArtifactNames)
  const staleArtifactPaths = previousArtifactNames
    .filter((fileName) => !currentArtifactNameSet.has(fileName))
    .map((fileName) => resolve(outputDirectory, fileName))
  const manifestPath = resolve(outputDirectory, artifactManifestName)

  await Promise.all(
    [
      manifestPath,
      ...renderedArtifacts.flatMap(({ htmlPath, textPath }) => [htmlPath, textPath]),
      ...staleArtifactPaths,
    ].map((filePath) => assertPathIsNotSymbolicLink(filePath))
  )

  const artifacts = new Map(
    await Promise.all(
      renderedArtifacts.map(async ({ htmlPath, template, textPath }) => {
        await Promise.all([
          writeFileAtomically(htmlPath, template.html),
          writeFileAtomically(textPath, `${template.text}\n`),
        ])

        return [
          template.id,
          {
            html: htmlPath,
            text: textPath,
          },
        ] as const
      })
    )
  )

  await Promise.all(staleArtifactPaths.map((filePath) => rm(filePath, { force: true })))
  await writeFileAtomically(
    manifestPath,
    `${JSON.stringify(
      {
        files: currentArtifactNames.sort(),
        schemaVersion: 1,
      },
      null,
      2
    )}\n`
  )

  return artifacts
}

async function readOwnedArtifactManifest(outputDirectory: string): Promise<readonly string[]> {
  const manifestPath = resolve(outputDirectory, artifactManifestName)

  try {
    await assertPathIsNotSymbolicLink(manifestPath)

    const parsed: unknown = JSON.parse(await readFile(manifestPath, "utf8"))

    if (
      !isRecord(parsed) ||
      parsed.schemaVersion !== 1 ||
      !Array.isArray(parsed.files) ||
      !parsed.files.every(isOwnedArtifactFileName)
    ) {
      throw new Error("Email template artifact manifest is invalid.")
    }

    return parsed.files
  } catch (cause) {
    if (isMissingFileError(cause)) {
      return []
    }

    if (cause instanceof SyntaxError) {
      throw new Error("Email template artifact manifest is invalid.", { cause })
    }

    throw cause
  }
}

async function assertOutputDirectoryIsSafe(outputDirectory: string): Promise<void> {
  const statistics = await lstat(outputDirectory)

  if (statistics.isSymbolicLink()) {
    throw new Error("Email template output directory must not be a symbolic link.")
  }

  if (!statistics.isDirectory()) {
    throw new Error("Email template output path must be a directory.")
  }
}

async function assertPathIsNotSymbolicLink(filePath: string): Promise<void> {
  try {
    if ((await lstat(filePath)).isSymbolicLink()) {
      throw new Error("Email template artifact paths must not be symbolic links.")
    }
  } catch (cause) {
    if (isMissingFileError(cause)) {
      return
    }

    throw cause
  }
}

async function writeFileAtomically(filePath: string, contents: string): Promise<void> {
  const temporaryPath = resolve(
    dirname(filePath),
    `.${basename(filePath)}.${process.pid}.${randomUUID()}.tmp`
  )

  try {
    await writeFile(temporaryPath, contents, {
      flag: "wx",
    })
    await rename(temporaryPath, filePath)
  } finally {
    await rm(temporaryPath, {
      force: true,
    })
  }
}

function isOwnedArtifactFileName(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:html|txt)$/.test(value)
}

function isMissingFileError(cause: unknown): boolean {
  return (
    cause instanceof Error &&
    "code" in cause &&
    typeof cause.code === "string" &&
    cause.code === "ENOENT"
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function createFailureReport(cause: unknown) {
  if (cause instanceof EmailTemplateVerificationError) {
    return {
      command: commandName,
      error: {
        exportName: cause.exportName ?? null,
        format: cause.format,
        message: cause.message,
        reason: cause.reason,
        tag: cause._tag,
        templateId: cause.templateId,
      },
      ok: false,
    } as const
  }

  return {
    command: commandName,
    error: {
      message: cause instanceof Error ? cause.message : "Email template verification failed.",
      tag: "EmailTemplateVerificationCommandError",
    },
    ok: false,
  } as const
}
