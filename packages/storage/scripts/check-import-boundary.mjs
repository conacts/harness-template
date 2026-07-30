import { execFileSync, spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

/**
 * @typedef {{
 *   directory: string
 *   exportName: string
 *   specifier: string
 * }} ConsumerProbe
 */

/** @typedef {"production" | "source"} ProbeMode */

const packageDirectory = fileURLToPath(new URL("..", import.meta.url))
const repositoryRoot = fileURLToPath(new URL("../../..", import.meta.url))
const apiPackageDirectory = fileURLToPath(new URL("../../api", import.meta.url))
const tsxCliPath = fileURLToPath(import.meta.resolve("tsx/cli"))
/** @type {ConsumerProbe[]} */
const consumerProbes = [
  {
    directory: fileURLToPath(new URL("../../connectors", import.meta.url)),
    exportName: "createTestConnectorsService",
    specifier: "@repo/connectors/testing",
  },
  {
    directory: fileURLToPath(new URL("../../documents", import.meta.url)),
    exportName: "createDocumentsService",
    specifier: "@repo/documents",
  },
  {
    directory: fileURLToPath(new URL("../../exports", import.meta.url)),
    exportName: "createExportsService",
    specifier: "@repo/exports",
  },
  {
    directory: fileURLToPath(new URL("../../exports", import.meta.url)),
    exportName: "createFakeExportStorageService",
    specifier: "@repo/exports/testing",
  },
]

execFileSync(
  "pnpm",
  [
    "exec",
    "turbo",
    "build",
    "--filter=@repo/storage",
    "--filter=@repo/documents",
    "--filter=@repo/connectors",
    "--filter=@repo/exports",
  ],
  {
    cwd: repositoryRoot,
    stdio: "inherit",
  }
)

const downstreamProviderComposition = runDownstreamProviderCompositionProbe()

const providerFreeProbe = `
  const core = await import("@repo/storage/core")
  const memory = await import("@repo/storage/providers/memory")
  const { Effect } = await import("effect")

  const now = new Date("2026-01-01T00:00:00.000Z")
  const records = new Map()
  const repository = {
    createStorageObjectEffect: (input) =>
      Effect.sync(() => {
        const record = {
          availableAt: null,
          bucket: input.bucket ?? "default",
          byteSize: input.byteSize,
          checksumSha256: input.checksumSha256 ?? null,
          contentType: input.contentType,
          createdAt: now,
          createdByUserId: input.createdByUserId ?? null,
          deletedAt: null,
          id: input.id,
          objectKey: input.objectKey,
          organizationId: input.organizationId ?? null,
          originalFilename: input.originalFilename ?? null,
          ownerId: input.ownerId,
          ownerType: input.ownerType,
          provider: input.provider ?? "vercel_blob",
          purpose: input.purpose,
          status: input.status ?? "pending",
          uploadAttemptedAt: null,
          uploadSettledAt: null,
          updatedAt: now,
          visibility: input.visibility ?? "private",
        }

        records.set(record.id, record)
        return record
      }),
    findStorageObjectByIdEffect: (input) =>
      Effect.sync(() => {
        const record = records.get(input.storageObjectId)
        return record &&
          record.organizationId === input.organizationId &&
          record.ownerId === input.ownerId &&
          record.ownerType === input.ownerType
          ? record
          : null
      }),
    listStorageObjectsEffect: (input) =>
      Effect.sync(() =>
        [...records.values()].filter(
          (record) =>
            record.organizationId === input.organizationId &&
            record.ownerId === input.ownerId &&
            record.ownerType === input.ownerType
        )
      ),
    updateStorageObjectStatusEffect: (input) =>
      Effect.sync(() => {
        const record = records.get(input.storageObjectId)

        if (
          !record ||
          record.organizationId !== input.organizationId ||
          record.ownerId !== input.ownerId ||
          record.ownerType !== input.ownerType ||
          (input.expectedStatus !== undefined && record.status !== input.expectedStatus) ||
          (input.expectedUploadAttemptedAt !== undefined &&
            record.uploadAttemptedAt?.getTime() !==
              input.expectedUploadAttemptedAt?.getTime()) ||
          (input.expectedUploadSettledAt !== undefined &&
            record.uploadSettledAt?.getTime() !== input.expectedUploadSettledAt?.getTime())
        ) {
          return null
        }

        const updated = {
          ...record,
          ...(input.availableAt === undefined ? {} : { availableAt: input.availableAt }),
          ...(input.checksumSha256 === undefined
            ? {}
            : { checksumSha256: input.checksumSha256 }),
          ...(input.deletedAt === undefined ? {} : { deletedAt: input.deletedAt }),
          ...(input.uploadAttemptedAt === undefined
            ? {}
            : { uploadAttemptedAt: input.uploadAttemptedAt }),
          ...(input.uploadSettledAt === undefined
            ? {}
            : { uploadSettledAt: input.uploadSettledAt }),
          status: input.status,
          updatedAt: now,
        }

        records.set(record.id, updated)
        return updated
      }),
  }
  const owner = {
    organizationId: "org_import_boundary",
    type: "organization",
  }
  const blobService = memory.createInMemoryStorageBlobService()
  const service = core.createStorageService({
    createId: () => "obj_import_boundary",
    getBlobService: () => blobService,
    getRepository: () => repository,
    now: () => now,
  })

  const result = await Effect.runPromise(
    Effect.gen(function* () {
      yield* service.reserveStorageObjectEffect({
        byteSize: 5,
        contentType: "text/plain",
        originalFilename: "proof.txt",
        owner,
        purpose: "document",
      })
      const upload = yield* service.uploadReservedStorageObjectEffect({
        body: "hello",
        owner,
        storageObjectId: "obj_import_boundary",
      })
      const read = yield* service.readStorageObjectTextEffect({
        owner,
        storageObjectId: "obj_import_boundary",
      })

      return {
        contentText: read.contentText,
        status: upload.storageObject.status,
      }
    })
  )

  process.stdout.write(JSON.stringify({
    createStorageService: typeof core.createStorageService,
    lifecycle: result,
    memoryProvider: typeof memory.createInMemoryStorageBlobService,
  }))
`
const defaultProviderFailureProbe = `(async () => {
  const core = await import("@repo/storage/core")
  const { Effect } = await import("effect")

  const storageObject = {
    id: "obj_default_provider_failure",
    objectKey: "orgs/org_import_boundary/documents/obj_default_provider_failure/proof.txt",
    provider: "vercel_blob",
    status: "available",
  }
  const repository = {
    findStorageObjectByIdEffect: () => Effect.succeed(storageObject),
  }
  const service = core.createStorageService({
    getRepository: () => repository,
  })
  const result = await Effect.runPromise(
    service.readStorageObjectTextEffect({
      owner: {
        organizationId: "org_import_boundary",
        type: "organization",
      },
      storageObjectId: storageObject.id,
    }).pipe(
      Effect.catch((error) =>
        Effect.succeed({
          operation: error.operation,
          provider: error.provider,
          retryable: error.retryable,
          tag: error._tag,
        })
      )
    )
  )

  process.stdout.write(JSON.stringify(result))
})()`
const operationTokenPrecedenceProbe = `(async () => {
  let fetchCalls = 0
  globalThis.fetch = async () => {
    fetchCalls += 1
    throw new Error("Operation token precedence probe stopped before provider I/O.")
  }

  const core = await import("@repo/storage/core")
  const { Effect } = await import("effect")

  const storageObject = {
    id: "obj_operation_token_precedence",
    objectKey: "orgs/org_import_boundary/documents/obj_operation_token_precedence/proof.txt",
    provider: "vercel_blob",
    status: "available",
  }
  const repository = {
    findStorageObjectByIdEffect: () => Effect.succeed(storageObject),
  }
  const service = core.createStorageService({
    getRepository: () => repository,
  })
  const result = await Effect.runPromise(
    service.readStorageObjectTextEffect({
      owner: {
        organizationId: "org_import_boundary",
        type: "organization",
      },
      storageObjectId: storageObject.id,
      token: "vercel_blob_rw_operation",
    }).pipe(
      Effect.catch((error) =>
        Effect.succeed({
          operation: error.operation,
          tag: error._tag,
        })
      )
    )
  )

  process.stdout.write(JSON.stringify({
    ...result,
    fetchCalls,
  }))
})()`
const probeEnvironment = {
  BLOB_READ_WRITE_TOKEN: "malformed-unrelated-provider-token",
}
const providerFreeDenyHook = createDenyImportsUrl([
  "@repo/storage",
  "@repo/storage/env",
  "@repo/storage/providers/vercel",
  "@vercel/blob",
  "files-sdk",
  "files-sdk/vercel-blob",
])

const sourceProbe = runSuccessfulProbe(
  [tsxCliPath, "--import", providerFreeDenyHook, "--eval", providerFreeProbe],
  probeEnvironment
)
const productionProbe = runSuccessfulProbe(
  [
    "--conditions=production",
    "--import",
    providerFreeDenyHook,
    "--input-type=module",
    "--eval",
    providerFreeProbe,
  ],
  probeEnvironment
)
const defaultProviderFailureProbes = {
  production: runSuccessfulDefaultProviderFailureProbe(
    ["--conditions=production", "--input-type=module", "--eval", defaultProviderFailureProbe],
    probeEnvironment
  ),
  source: runSuccessfulDefaultProviderFailureProbe(
    [tsxCliPath, "--eval", defaultProviderFailureProbe],
    probeEnvironment
  ),
}
const missingDefaultProviderFailureProbes = {
  production: runSuccessfulDefaultProviderFailureProbe(
    ["--conditions=production", "--input-type=module", "--eval", defaultProviderFailureProbe],
    {}
  ),
  source: runSuccessfulDefaultProviderFailureProbe(
    [tsxCliPath, "--eval", defaultProviderFailureProbe],
    {}
  ),
}
const operationTokenPrecedenceProbes = {
  malformedEnvironment: {
    production: runSuccessfulOperationTokenPrecedenceProbe(
      ["--conditions=production", "--input-type=module", "--eval", operationTokenPrecedenceProbe],
      probeEnvironment
    ),
    source: runSuccessfulOperationTokenPrecedenceProbe(
      [tsxCliPath, "--eval", operationTokenPrecedenceProbe],
      probeEnvironment
    ),
  },
  missingEnvironment: {
    production: runSuccessfulOperationTokenPrecedenceProbe(
      ["--conditions=production", "--input-type=module", "--eval", operationTokenPrecedenceProbe],
      {}
    ),
    source: runSuccessfulOperationTokenPrecedenceProbe(
      [tsxCliPath, "--eval", operationTokenPrecedenceProbe],
      {}
    ),
  },
}
const downstreamProbes = consumerProbes.map((probe) => ({
  exportName: probe.exportName,
  production: runSuccessfulConsumerProbe(probe, "production"),
  source: runSuccessfulConsumerProbe(probe, "source"),
  specifier: probe.specifier,
}))

const sourceVercelProbe = runProbe(
  [tsxCliPath, "--eval", 'void import("@repo/storage/providers/vercel")'],
  probeEnvironment
)
const productionVercelProbe = runProbe(
  [
    "--conditions=production",
    "--input-type=module",
    "--eval",
    'await import("@repo/storage/providers/vercel")',
  ],
  probeEnvironment
)

/** @type {Array<[ProbeMode, ReturnType<typeof runProbe>]>} */
const vercelProbes = [
  ["source", sourceVercelProbe],
  ["production", productionVercelProbe],
]

for (const [mode, probe] of vercelProbes) {
  if (probe.status !== 0) {
    throw new Error(
      `Expected the ${mode} Vercel adapter entry point to load lazily.\n${probe.stderr}`
    )
  }
}

process.stdout.write(
  `${JSON.stringify({
    modes: ["source", "production"],
    ok: true,
    defaultProviderFailureProbes,
    downstreamProviderComposition,
    missingDefaultProviderFailureProbes,
    operationTokenPrecedenceProbes,
    downstreamProbes,
    probes: {
      production: productionProbe,
      source: sourceProbe,
    },
    providerBoundary: "explicit-vercel-adapter",
    providerEnvironment: "operation-token-before-environment-fallback",
  })}\n`
)

function runDownstreamProviderCompositionProbe() {
  const probeDirectory = mkdtempSync(join(apiPackageDirectory, ".storage-provider-types-"))
  const probePath = join(probeDirectory, "provider-composition.ts")

  try {
    writeFileSync(
      probePath,
      `
        import { createConnectorsService, type CreateConnectorsServiceOptions } from "@repo/connectors"
        import { createDocumentsService, type CreateDocumentsServiceOptions } from "@repo/documents"
        import { createExportsService, type CreateExportsServiceOptions } from "@repo/exports"
        import {
          createStorageService,
          type StorageLifecycleProviderService,
        } from "@repo/storage/core"
        import { Effect } from "effect"

        class CustomProviderError extends Error {
          readonly _tag = "CustomProviderError"
        }

        const providerError = new CustomProviderError("custom provider unavailable")
        const provider: StorageLifecycleProviderService<CustomProviderError> = {
          deleteStorageObjectEffect: () => Effect.fail(providerError),
          readStorageObjectTextEffect: () => Effect.fail(providerError),
          uploadStorageObjectEffect: () => Effect.fail(providerError),
        }
        const storage = createStorageService({
          getBlobService: () => provider,
        })

        const documentsOptions = {
          storage,
        } satisfies CreateDocumentsServiceOptions<CustomProviderError>
        const connectorsOptions = {
          storage,
        } satisfies CreateConnectorsServiceOptions<CustomProviderError>
        const exportsOptions = {
          storage,
        } satisfies CreateExportsServiceOptions<CustomProviderError>

        createDocumentsService(documentsOptions)
        createConnectorsService(connectorsOptions)
        createExportsService(exportsOptions)
      `
    )
    execFileSync(
      "pnpm",
      [
        "exec",
        "tsc",
        "--module",
        "NodeNext",
        "--moduleResolution",
        "NodeNext",
        "--noEmit",
        "--skipLibCheck",
        "--strict",
        "--target",
        "ES2022",
        probePath,
      ],
      {
        cwd: apiPackageDirectory,
        stdio: "inherit",
      }
    )

    return {
      consumers: ["@repo/documents", "@repo/connectors", "@repo/exports"],
      ok: true,
      providerError: "CustomProviderError",
    }
  } finally {
    rmSync(probeDirectory, { force: true, recursive: true })
  }
}

/**
 * @param {string[]} specifiers
 * @returns {string}
 */
function createDenyImportsUrl(specifiers) {
  const source = `
    import { registerHooks } from "node:module"

    const deniedSpecifiers = new Set(${JSON.stringify(specifiers)})

    registerHooks({
      resolve(specifier, context, nextResolve) {
        if (deniedSpecifiers.has(specifier)) {
          throw new Error(\`Denied storage import boundary: \${specifier}\`)
        }

        return nextResolve(specifier, context)
      },
    })
  `

  return `data:text/javascript,${encodeURIComponent(source)}`
}

/**
 * @param {string[]} args
 * @param {NodeJS.ProcessEnv} envOverrides
 * @returns {Record<string, unknown>}
 */
function runSuccessfulProbe(args, envOverrides) {
  const probe = runProbe(args, envOverrides)

  if (probe.status !== 0) {
    throw new Error(probe.stderr)
  }

  /** @type {unknown} */
  const parsed = JSON.parse(probe.stdout)

  if (
    !isUnknownRecord(parsed) ||
    parsed.createStorageService !== "function" ||
    parsed.memoryProvider !== "function" ||
    !isUnknownRecord(parsed.lifecycle) ||
    parsed.lifecycle.contentText !== "hello" ||
    parsed.lifecycle.status !== "available"
  ) {
    throw new Error("Expected the Storage import-boundary probe to return the validated result.")
  }

  return parsed
}

/**
 * @param {string[]} args
 * @param {NodeJS.ProcessEnv} envOverrides
 * @returns {Record<string, unknown>}
 */
function runSuccessfulDefaultProviderFailureProbe(args, envOverrides) {
  const probe = runProbe(args, envOverrides)

  if (probe.status !== 0) {
    throw new Error(probe.stderr)
  }

  /** @type {unknown} */
  const parsed = JSON.parse(probe.stdout)

  if (
    !isUnknownRecord(parsed) ||
    parsed.tag !== "StorageProviderConfigurationError" ||
    parsed.operation !== "resolveStorageBlobService" ||
    parsed.provider !== "vercel_blob" ||
    parsed.retryable !== false
  ) {
    throw new Error(
      "Expected the default Storage byte operation to report a non-retryable provider configuration error."
    )
  }

  return parsed
}

/**
 * @param {string[]} args
 * @param {NodeJS.ProcessEnv} envOverrides
 * @returns {Record<string, unknown>}
 */
function runSuccessfulOperationTokenPrecedenceProbe(args, envOverrides) {
  const probe = runProbe(args, envOverrides)

  if (probe.status !== 0) {
    throw new Error(probe.stderr)
  }

  /** @type {unknown} */
  const parsed = JSON.parse(probe.stdout)

  if (
    !isUnknownRecord(parsed) ||
    parsed.tag !== "StorageBlobProviderError" ||
    parsed.operation !== "readStorageObjectBlobText"
  ) {
    throw new Error(
      `Expected the explicit operation token to reach the default provider before environment fallback validation: ${JSON.stringify(parsed)}`
    )
  }

  return parsed
}

/**
 * @param {ConsumerProbe} probe
 * @param {ProbeMode} mode
 * @returns {Record<string, unknown>}
 */
function runSuccessfulConsumerProbe(probe, mode) {
  const expression = `
    const packageModule = await import(${JSON.stringify(probe.specifier)})
    process.stdout.write(JSON.stringify({
      exportedValue: typeof packageModule[${JSON.stringify(probe.exportName)}],
    }))
  `
  const args =
    mode === "source"
      ? [tsxCliPath, "--import", providerFreeDenyHook, "--eval", expression]
      : [
          "--conditions=production",
          "--import",
          providerFreeDenyHook,
          "--input-type=module",
          "--eval",
          expression,
        ]
  const result = runProbe(args, probeEnvironment, probe.directory)

  if (result.status !== 0) {
    throw new Error(result.stderr)
  }

  /** @type {unknown} */
  const parsed = JSON.parse(result.stdout)

  if (!isUnknownRecord(parsed) || parsed.exportedValue !== "function") {
    throw new Error(`Expected ${probe.specifier} to export ${probe.exportName} in ${mode} mode.`)
  }

  return parsed
}

/**
 * @param {string[]} args
 * @param {NodeJS.ProcessEnv} envOverrides
 * @param {string} [cwd]
 */
function runProbe(args, envOverrides, cwd = packageDirectory) {
  return spawnSync(process.execPath, args, {
    cwd,
    encoding: "utf8",
    env: envOverrides,
    stdio: ["ignore", "pipe", "pipe"],
  })
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isUnknownRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
