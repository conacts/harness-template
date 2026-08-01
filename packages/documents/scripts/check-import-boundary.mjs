import { execFileSync, spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const packageDirectory = fileURLToPath(new URL("..", import.meta.url))
const repositoryRoot = fileURLToPath(new URL("../../..", import.meta.url))
const tsxCliPath = fileURLToPath(import.meta.resolve("tsx/cli"))

/**
 * @typedef {import("node:child_process").SpawnSyncReturns<string>} ProbeResult
 * @typedef {{
 *   aiParserInRoot: "function"
 *   citationSource: "function"
 *   chunks: string[]
 *   createDocumentsService: "function"
 *   parserType: "markdown"
 *   rootCompatibility: true
 * }} ProviderFreeImportProbe
 * @typedef {{
 *   causeMessage: string
 *   parserType: "ai_extraction"
 *   tag: "DocumentsParserError"
 * }} AiAdapterProbe
 */

execFileSync("pnpm", ["exec", "turbo", "build", "--filter=@repo/documents"], {
  cwd: repositoryRoot,
  stdio: "inherit",
})

const providerFreeProbe = String.raw`
  void (async () => {
  const { Effect } = await import("effect")
  const auditTesting = await import("@repo/audit/testing")
  const root = await import("@repo/documents")
  const core = await import("@repo/documents/core")
  const citationSource = await import("@repo/documents/citation-source")
  const documentsTesting = await import("@repo/documents/testing")
  const storageCore = await import("@repo/storage/core")
  const storageMemory = await import("@repo/storage/providers/memory")
  const storageTesting = await import("@repo/storage/testing")

  const organizationId = "org_documents_import_boundary"
  const sourceText = "# Access Reviews\n\nOwners review access **quarterly**."
  const objectKey = "orgs/org_documents_import_boundary/documents/obj_documents_import_boundary/policy.md"
  const storageObject = storageTesting.buildStorageObjectRecord({
    availableAt: new Date("2026-01-01T00:00:00.000Z"),
    byteSize: new TextEncoder().encode(sourceText).byteLength,
    contentType: "text/markdown",
    id: "obj_documents_import_boundary",
    objectKey,
    organizationId,
    originalFilename: "policy.md",
    ownerId: organizationId,
    ownerType: "organization",
    provider: "local_fake",
    purpose: "document",
    status: "available",
  })
  const storageRepository = {
    createStorageObjectEffect: () => Effect.die("unexpected storage create"),
    findStorageObjectByIdEffect: (input) =>
      Effect.succeed(
        input.storageObjectId === storageObject.id &&
          input.organizationId === storageObject.organizationId &&
          input.ownerId === storageObject.ownerId &&
          input.ownerType === storageObject.ownerType
          ? storageObject
          : null
      ),
    listStorageObjectsEffect: () => Effect.succeed([storageObject]),
    updateStorageObjectStatusEffect: () => Effect.die("unexpected storage update"),
  }
  const blobService = storageMemory.createInMemoryStorageBlobService()

  await Effect.runPromise(
    blobService.uploadStorageObjectEffect({
      body: sourceText,
      contentType: storageObject.contentType,
      objectKey,
    })
  )

  const storage = storageCore.createStorageService({
    getBlobService: () => blobService,
    getRepository: () => storageRepository,
  })
  const documentsRepository = documentsTesting.createMemoryDocumentsRepository()
  const audit = auditTesting.createAuditTestHarness()
  const service = core.createDocumentsService({
    audit: audit.auditService,
    createChunkId: () => "docchunk_documents_import_boundary",
    createDocumentId: () => "doc_documents_import_boundary",
    createParseRunId: () => "docparse_documents_import_boundary",
    createSourceSpanId: () => "docspan_documents_import_boundary",
    createVersionId: () => "docver_documents_import_boundary",
    getRepository: () => documentsRepository,
    persistenceMode: "direct",
    storage,
  })
  const authorization = {
    actor: {
      apiKeyId: "key_documents_import_boundary",
      configId: organizationId,
      environment: "test",
      organizationId,
      type: "api_key",
    },
    permissionGrants: [
      { permissions: ["create"], resource: "document" },
      { permissions: ["read"], resource: "document_chunk" },
      { permissions: ["create", "parse"], resource: "document_version" },
    ],
  }
  const result = await Effect.runPromise(
    Effect.gen(function* () {
      const document = yield* service.createDocumentEffect({
        authorization,
        organizationId,
        sourceType: "upload",
        title: "Access Policy",
      })
      const version = yield* service.createStorageBackedDocumentVersionEffect({
        authorization,
        documentId: document.id,
        organizationId,
        sourceType: "upload",
        storageObjectId: storageObject.id,
      })

      return yield* service.parseStorageBackedTextDocumentVersionEffect({
        authorization,
        documentVersionId: version.id,
        organizationId,
      })
    })
  )

  process.stdout.write(JSON.stringify({
    aiParserInRoot: typeof root.createAiExtractionDocumentParser,
    citationSource: typeof citationSource.createDocumentsCitationSourceReader,
    chunks: result.chunks.map((chunk) => chunk.contentText),
    createDocumentsService: typeof core.createDocumentsService,
    parserType: result.parseRun.parserType,
    rootCompatibility: root.createDocumentsService === core.createDocumentsService,
  }))
  })()
`

const aiAdapterProbe = String.raw`
  void (async () => {
  const { Effect } = await import("effect")
  const adapter = await import("@repo/documents/parsers/ai-extraction")
  const parser = adapter.createAiExtractionDocumentParser({
    organizationId: "org_documents_ai_import_boundary",
  })

  try {
    await Effect.runPromise(parser.parseEffect({ contentText: "Access policy" }))
    throw new Error("Expected malformed AI configuration to fail when the adapter is invoked.")
  } catch (error) {
    process.stdout.write(JSON.stringify({
      causeMessage: error?.cause?.message ?? String(error?.cause ?? ""),
      parserType: parser.parserType,
      tag: error?._tag ?? error?.name,
    }))
  }
  })()
`

const probeEnvironment = {
  AI_MODE: "malformed-unrelated-mode",
  BLOB_READ_WRITE_TOKEN: "malformed-unrelated-provider-token",
}
const providerFreeDenyHook = createDenyImportsUrl([
  "@repo/ai",
  "@repo/ai/env",
  "@repo/storage",
  "@repo/storage/env",
  "@repo/storage/providers/vercel",
  "@vercel/blob",
])

const sourceProbe = runSuccessfulProviderFreeProbe([
  tsxCliPath,
  "--import",
  providerFreeDenyHook,
  "--eval",
  providerFreeProbe,
])
const productionProbe = runSuccessfulProviderFreeProbe([
  "--conditions=production",
  "--import",
  providerFreeDenyHook,
  "--input-type=module",
  "--eval",
  providerFreeProbe,
])
const aiAdapterProbes = {
  production: runSuccessfulAiAdapterProbe([
    "--conditions=production",
    "--input-type=module",
    "--eval",
    aiAdapterProbe,
  ]),
  source: runSuccessfulAiAdapterProbe([tsxCliPath, "--eval", aiAdapterProbe]),
}

process.stdout.write(
  `${JSON.stringify({
    aiAdapterProbes,
    modes: ["source", "production"],
    ok: true,
    probes: {
      production: productionProbe,
      source: sourceProbe,
    },
    providerBoundary: "documents-core-plus-explicit-ai-parser",
    providerEnvironment: "malformed-and-unrelated",
  })}\n`
)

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
          throw new Error(\`Denied Documents import boundary: \${specifier}\`)
        }

        return nextResolve(specifier, context)
      },
    })
  `

  return `data:text/javascript,${encodeURIComponent(source)}`
}

/**
 * @param {string[]} args
 * @returns {ProviderFreeImportProbe}
 */
function runSuccessfulProviderFreeProbe(args) {
  const probe = runProbe(args)

  if (probe.status !== 0) {
    throw new Error(probe.stderr)
  }

  /** @type {unknown} */
  const parsed = JSON.parse(probe.stdout)

  if (
    !isUnknownRecord(parsed) ||
    parsed.aiParserInRoot !== "function" ||
    parsed.citationSource !== "function" ||
    parsed.createDocumentsService !== "function" ||
    parsed.parserType !== "markdown" ||
    parsed.rootCompatibility !== true ||
    JSON.stringify(parsed.chunks) !==
      JSON.stringify(["Access Reviews", "Owners review access quarterly."])
  ) {
    throw new Error("Expected the Documents provider-free probe to return the validated result.")
  }

  return {
    aiParserInRoot: parsed.aiParserInRoot,
    citationSource: parsed.citationSource,
    chunks: ["Access Reviews", "Owners review access quarterly."],
    createDocumentsService: parsed.createDocumentsService,
    parserType: parsed.parserType,
    rootCompatibility: parsed.rootCompatibility,
  }
}

/**
 * @param {string[]} args
 * @returns {AiAdapterProbe}
 */
function runSuccessfulAiAdapterProbe(args) {
  const probe = runProbe(args)

  if (probe.status !== 0) {
    throw new Error(probe.stderr)
  }

  /** @type {unknown} */
  const parsed = JSON.parse(probe.stdout)

  if (
    !isUnknownRecord(parsed) ||
    parsed.parserType !== "ai_extraction" ||
    parsed.tag !== "DocumentsParserError" ||
    typeof parsed.causeMessage !== "string" ||
    !parsed.causeMessage.includes("Invalid AI environment")
  ) {
    throw new Error("Expected the explicit AI parser probe to fail on malformed AI configuration.")
  }

  return {
    causeMessage: parsed.causeMessage,
    parserType: parsed.parserType,
    tag: parsed.tag,
  }
}

/**
 * @param {string[]} args
 * @returns {ProbeResult}
 */
function runProbe(args) {
  return spawnSync(process.execPath, args, {
    cwd: packageDirectory,
    encoding: "utf8",
    env: probeEnvironment,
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
