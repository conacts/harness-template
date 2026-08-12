import { spawnSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

import { assert, describe, expect, it } from "@effect/vitest"
import { Cause, Effect, Exit } from "effect"
import { createElement } from "react"

import * as publicTemplateExports from "../templates/index.js"
import {
  OrganizationInvitationEmail,
  organizationInvitationEmailFixture,
} from "../templates/organization-invitation-content.js"
import { WelcomeEmail, welcomeEmailFixture } from "../templates/welcome.js"
import { runEmailTemplateVerificationCommand } from "./command.js"
import { definePublicEmailTemplate, publicEmailTemplateRegistry } from "./registry.js"
import { EmailTemplateVerificationError, verifyPublicEmailTemplatesEffect } from "./verification.js"

const emailPackageDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "../..")

describe("public email template fixtures", () => {
  it("shares the typed representative fixtures with React Email preview", () => {
    expect(OrganizationInvitationEmail.PreviewProps).toBe(organizationInvitationEmailFixture)
    expect(WelcomeEmail.PreviewProps).toBe(welcomeEmailFixture)
    expect(publicEmailTemplateRegistry.map((definition) => definition.fixture)).toEqual([
      organizationInvitationEmailFixture,
      welcomeEmailFixture,
    ])
  })

  it("renders every fixture as complete HTML and plain text", async () => {
    const rendered = await Effect.runPromise(verifyPublicEmailTemplatesEffect())
    const invitation = rendered.find((template) => template.id === "organization-invitation")
    const welcome = rendered.find((template) => template.id === "welcome")

    assert.ok(invitation)
    assert.ok(welcome)

    for (const output of [invitation.html, invitation.text]) {
      expect(output).not.toMatch(/\bundefined\b/i)
      expect(output.toLocaleLowerCase()).toContain(
        organizationInvitationEmailFixture.inviterName.toLocaleLowerCase()
      )
      expect(output.toLocaleLowerCase()).toContain(
        organizationInvitationEmailFixture.organizationName.toLocaleLowerCase()
      )
      expect(output).toContain(organizationInvitationEmailFixture.acceptUrl)
    }

    for (const output of [welcome.html, welcome.text]) {
      expect(output).not.toMatch(/\bundefined\b/i)
      expect(output.toLocaleLowerCase()).toContain(welcomeEmailFixture.name.toLocaleLowerCase())
      expect(output).toContain(welcomeEmailFixture.productName)
    }
  })

  it("fails when a public template export has no fixture", async () => {
    const PasswordResetEmail = {
      $$typeof: Symbol.for("react.memo"),
    }
    const exit = await Effect.runPromiseExit(
      verifyPublicEmailTemplatesEffect({
        publicExports: {
          ...publicTemplateExports,
          PasswordResetEmail,
        },
      })
    )

    const error = getFailureError(exit)

    expect(error).toBeInstanceOf(EmailTemplateVerificationError)
    expect(error).toMatchObject({
      exportName: "PasswordResetEmail",
      format: "registry",
      reason: "missing-fixture",
    })
  })

  it("fails when preview and verification use different fixture objects", async () => {
    function DriftEmail(props: { readonly value: string }) {
      return createElement("p", null, props.value)
    }

    DriftEmail.PreviewProps = {
      value: "preview-only",
    }

    const exit = await Effect.runPromiseExit(
      verifyPublicEmailTemplatesEffect({
        publicExports: {
          DriftEmail,
        },
        registry: [
          definePublicEmailTemplate({
            component: DriftEmail,
            exportName: "DriftEmail",
            fixture: {
              value: "verification-only",
            },
            id: "drift",
            requiredValues: (fixture) => [fixture.value],
          }),
        ],
      })
    )
    const error = getFailureError(exit)

    expect(error).toMatchObject({
      exportName: "DriftEmail",
      format: "registry",
      reason: "invalid-registry",
      templateId: "drift",
    })
  })

  it("accepts representative values after normal HTML escaping", async () => {
    function EscapedEmail(props: { readonly name: string; readonly url: string }) {
      return createElement(
        "div",
        null,
        createElement("p", null, props.name),
        createElement("a", { href: props.url }, props.url)
      )
    }

    const fixture = {
      name: "Research & Development",
      url: "https://app.example.test/invitation?first=one&second=two",
    } as const

    EscapedEmail.PreviewProps = fixture

    const rendered = await Effect.runPromise(
      verifyPublicEmailTemplatesEffect({
        publicExports: {
          EscapedEmail,
        },
        registry: [
          definePublicEmailTemplate({
            component: EscapedEmail,
            exportName: "EscapedEmail",
            fixture,
            id: "escaped",
            requiredValues: (value) => [value.name, value.url],
          }),
        ],
      })
    )

    expect(rendered).toHaveLength(1)
    expect(rendered[0]?.html).toContain("Research &amp; Development")
    expect(rendered[0]?.html).toContain("first=one&amp;second=two")
  })

  it("distinguishes invalid registry metadata from a missing fixture", async () => {
    const exit = await Effect.runPromiseExit(
      verifyPublicEmailTemplatesEffect({
        registry: [...publicEmailTemplateRegistry, publicEmailTemplateRegistry[0]],
      })
    )
    const error = getFailureError(exit)

    expect(error).toMatchObject({
      exportName: "OrganizationInvitationEmail",
      format: "registry",
      reason: "invalid-registry",
      templateId: "organization-invitation",
    })
  })

  it("fails on missing representative content", async () => {
    function IncompleteEmail() {
      return createElement("p", null, "Fixture rendered safely.")
    }

    const fixture = {}

    IncompleteEmail.PreviewProps = fixture

    const exit = await Effect.runPromiseExit(
      verifyPublicEmailTemplatesEffect({
        publicExports: {
          IncompleteEmail,
        },
        registry: [
          definePublicEmailTemplate({
            component: IncompleteEmail,
            exportName: "IncompleteEmail",
            fixture,
            id: "incomplete",
            requiredValues: () => ["Representative recipient"],
          }),
        ],
      })
    )

    const error = getFailureError(exit)

    expect(error).toMatchObject({
      format: "html",
      reason: "missing-content",
      templateId: "incomplete",
    })
  })

  it("returns a nonzero command result for invalid fixture output", async () => {
    function InvalidEmail(props: { readonly value: string }) {
      return createElement("p", null, props.value)
    }

    const fixture = {
      value: "literal undefined",
    }

    InvalidEmail.PreviewProps = fixture

    const registry = [
      definePublicEmailTemplate({
        component: InvalidEmail,
        exportName: "InvalidEmail",
        fixture,
        id: "invalid",
        requiredValues: (templateFixture) => [templateFixture.value],
      }),
    ]
    const stderr: string[] = []
    const stdout: string[] = []
    const exitCode = await runEmailTemplateVerificationCommand({
      args: [],
      publicExports: {
        InvalidEmail,
      },
      registry,
      writeStderr: (value) => stderr.push(value),
      writeStdout: (value) => stdout.push(value),
    })

    expect(exitCode).toBe(1)
    expect(stdout).toEqual([])
    expect(stderr.join("")).toContain('"reason": "undefined-output"')
    expect(stderr.join("")).not.toContain("<p")
  })

  it("sets a nonzero process exit for invalid fixture output", async () => {
    const cacheDirectory = join(emailPackageDirectory, "node_modules/.cache")

    await mkdir(cacheDirectory, {
      recursive: true,
    })

    const runnerDirectory = await mkdtemp(join(cacheDirectory, "email-template-verification-cli-"))
    const runnerPath = join(runnerDirectory, "invalid-fixture.mts")
    const commandModuleUrl = pathToFileURL(
      join(emailPackageDirectory, "src/template-verification/command.ts")
    ).href
    const registryModuleUrl = pathToFileURL(
      join(emailPackageDirectory, "src/template-verification/registry.ts")
    ).href

    try {
      await writeFile(
        runnerPath,
        `
import { runEmailTemplateVerificationCommand } from ${JSON.stringify(commandModuleUrl)}
import { definePublicEmailTemplate } from ${JSON.stringify(registryModuleUrl)}

function InvalidEmail(props: { readonly value: string }) {
  return props.value
}

const fixture = {
  value: "literal undefined",
}

InvalidEmail.PreviewProps = fixture

const registry = [
  definePublicEmailTemplate({
    component: InvalidEmail,
    exportName: "InvalidEmail",
    fixture,
    id: "invalid",
    requiredValues: (fixture) => [fixture.value],
  }),
]

process.exitCode = await runEmailTemplateVerificationCommand({
  args: [],
  publicExports: {
    InvalidEmail,
  },
  registry,
})
`.trimStart()
      )

      const result = spawnSync("pnpm", ["exec", "node", "--import", "tsx", runnerPath], {
        cwd: emailPackageDirectory,
        encoding: "utf8",
      })

      expect(result.error).toBeUndefined()
      expect(result.status).toBe(1)
      expect(result.stdout).toBe("")
      expect(result.stderr).toContain('"reason": "undefined-output"')
      expect(result.stderr).not.toContain("<p")
    } finally {
      await rm(runnerDirectory, {
        force: true,
        recursive: true,
      })
    }
  })

  it("writes inspectable HTML and text only after successful verification", async () => {
    const outputDirectory = await mkdtemp(join(tmpdir(), "email-template-fixtures-"))

    try {
      await Promise.all([
        writeFile(join(outputDirectory, "removed-template.html"), "stale"),
        writeFile(join(outputDirectory, "removed-template.txt"), "stale"),
        writeFile(join(outputDirectory, "unrelated-notes.txt"), "preserve"),
        writeFile(
          join(outputDirectory, ".email-template-verification.json"),
          `${JSON.stringify({
            files: ["removed-template.html", "removed-template.txt"],
            schemaVersion: 1,
          })}\n`
        ),
      ])

      const stderr: string[] = []
      const stdout: string[] = []
      const exitCode = await runEmailTemplateVerificationCommand({
        args: ["--output-dir", outputDirectory],
        writeStderr: (value) => stderr.push(value),
        writeStdout: (value) => stdout.push(value),
      })
      const invitationHtml = await readFile(
        join(outputDirectory, "organization-invitation.html"),
        "utf8"
      )
      const invitationText = await readFile(
        join(outputDirectory, "organization-invitation.txt"),
        "utf8"
      )

      expect(exitCode).toBe(0)
      expect(stderr).toEqual([])
      expect(JSON.parse(stdout.join(""))).toMatchObject({
        command: "email:templates:verify",
        ok: true,
        templates: [
          {
            id: "organization-invitation",
          },
          {
            id: "welcome",
          },
        ],
      })
      expect(invitationHtml).toContain(organizationInvitationEmailFixture.acceptUrl)
      expect(invitationText).toContain(organizationInvitationEmailFixture.acceptUrl)
      expect(await fileExists(join(outputDirectory, "removed-template.html"))).toBe(false)
      expect(await fileExists(join(outputDirectory, "removed-template.txt"))).toBe(false)
      expect(await fileExists(join(outputDirectory, "unrelated-notes.txt"))).toBe(true)
    } finally {
      await rm(outputDirectory, {
        force: true,
        recursive: true,
      })
    }
  })

  it("refuses a symbolic-link output directory", async () => {
    const testDirectory = await mkdtemp(join(tmpdir(), "email-template-symlink-output-"))
    const actualOutputDirectory = join(testDirectory, "actual-output")
    const symbolicOutputDirectory = join(testDirectory, "symbolic-output")

    try {
      await mkdir(actualOutputDirectory)
      await symlink(actualOutputDirectory, symbolicOutputDirectory, "dir")

      const stderr: string[] = []
      const exitCode = await runEmailTemplateVerificationCommand({
        args: ["--output-dir", symbolicOutputDirectory],
        writeStderr: (value) => stderr.push(value),
        writeStdout: () => undefined,
      })

      expect(exitCode).toBe(1)
      expect(stderr.join("")).toContain(
        "Email template output directory must not be a symbolic link."
      )
      expect(await fileExists(join(actualOutputDirectory, "welcome.html"))).toBe(false)
    } finally {
      await rm(testDirectory, {
        force: true,
        recursive: true,
      })
    }
  })

  it("refuses symbolic-link artifact and manifest entries without changing their targets", async () => {
    const testDirectory = await mkdtemp(join(tmpdir(), "email-template-symlink-artifact-"))
    const outputDirectory = join(testDirectory, "output")
    const externalArtifactPath = join(testDirectory, "external.html")
    const externalManifestPath = join(testDirectory, "external-manifest.json")
    const externalManifestContents = `${JSON.stringify({
      files: [],
      schemaVersion: 1,
    })}\n`

    try {
      await mkdir(outputDirectory)
      await writeFile(externalArtifactPath, "external artifact")
      await symlink(
        externalArtifactPath,
        join(outputDirectory, "organization-invitation.html"),
        "file"
      )

      const artifactExitCode = await runEmailTemplateVerificationCommand({
        args: ["--output-dir", outputDirectory],
        writeStderr: () => undefined,
        writeStdout: () => undefined,
      })

      expect(artifactExitCode).toBe(1)
      expect(await readFile(externalArtifactPath, "utf8")).toBe("external artifact")
      expect(await fileExists(join(outputDirectory, "welcome.html"))).toBe(false)

      await rm(join(outputDirectory, "organization-invitation.html"))
      await writeFile(externalManifestPath, externalManifestContents)
      await symlink(
        externalManifestPath,
        join(outputDirectory, ".email-template-verification.json"),
        "file"
      )

      const manifestExitCode = await runEmailTemplateVerificationCommand({
        args: ["--output-dir", outputDirectory],
        writeStderr: () => undefined,
        writeStdout: () => undefined,
      })

      expect(manifestExitCode).toBe(1)
      expect(await readFile(externalManifestPath, "utf8")).toBe(externalManifestContents)
      expect(await fileExists(join(outputDirectory, "welcome.html"))).toBe(false)
    } finally {
      await rm(testDirectory, {
        force: true,
        recursive: true,
      })
    }
  })
})

function getFailureError<A, E>(exit: Exit.Exit<A, E>): E | undefined {
  if (Exit.isSuccess(exit)) {
    throw new Error("Expected email template verification to fail.")
  }

  return exit.cause.reasons.find(Cause.isFailReason)?.error
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await readFile(filePath)
    return true
  } catch {
    return false
  }
}

function assertRegistryFixtureTypeContract() {
  definePublicEmailTemplate({
    component: OrganizationInvitationEmail,
    exportName: "OrganizationInvitationEmail",
    // @ts-expect-error OrganizationInvitationEmail requires a role fixture value.
    fixture: {
      acceptUrl: "https://app.example.test/accept-invitation?id=typed_fixture",
      expiresAt: "2030-01-02T12:00:00.000Z",
      inviterName: "Typed Fixture",
      organizationName: "Harness",
    },
    id: "organization-invitation",
    requiredValues: () => [],
  })
}

void assertRegistryFixtureTypeContract
