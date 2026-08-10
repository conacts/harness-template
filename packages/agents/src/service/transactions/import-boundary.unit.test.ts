import { readFileSync, readdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import ts from "typescript"
import { describe, expect, it } from "vitest"

const transactionDirectory = dirname(fileURLToPath(import.meta.url))
const serviceDirectory = dirname(transactionDirectory)
const agentsSourceDirectory = dirname(serviceDirectory)
const lifecycleAccessor = "runLifecycleTransactionEffect"

type LifecycleHostContract = {
  readonly allowedAdditionalLifecycleBindings?: readonly string[]
  readonly allowedImportSignatures: readonly string[]
  readonly expectedFactoryName: string
  readonly expectedLifecycleCalls: number
  readonly relativePath: string
}

const lifecycleHostContracts: readonly LifecycleHostContract[] = [
  {
    allowedImportSignatures: [
      allowedImport("effect", { values: ["Effect"] }),
      allowedImport("../access.js", {
        values: ["agentProfileAccessResource", "requireAgentActionAccessEffect"],
      }),
      allowedImport("../agents.js", { types: ["AgentOrganizationContext"] }),
      allowedImport("../audit/index.js", {
        values: ["recordAgentProfileCreatedAuditEffect"],
      }),
      allowedImport("./dependencies.js", {
        types: ["AgentsServiceDependencies"],
        values: ["createContextAuditContext"],
      }),
      allowedImport("./json.js", { values: ["snapshotAgentJsonObject"] }),
      allowedImport("./scope.js", {
        values: [
          "assertContextEffect",
          "assertNonEmptyStringEffect",
          "snapshotAgentOrganizationContext",
        ],
      }),
      allowedImport("./types.js", {
        types: ["AgentsService", "CreateAgentProfileInput"],
      }),
    ],
    expectedFactoryName: "createAgentProfileOperations",
    expectedLifecycleCalls: 1,
    relativePath: "profiles.ts",
  },
  {
    allowedImportSignatures: [
      allowedImport("effect", { values: ["Effect"] }),
      allowedImport("../access.js", {
        values: [
          "agentRunAccessResource",
          "permissionKeysToAccessRequirementsEffect",
          "requireAgentActionAccessEffect",
          "requireAgentPermissionDelegationEffect",
        ],
      }),
      allowedImport("../agents.js", {
        types: ["AgentOrganizationContext"],
        values: ["agentProfileResourceType", "agentRunResourceType"],
      }),
      allowedImport("../audit/index.js", {
        values: [
          "recordAgentRunCanceledAuditEffect",
          "recordAgentRunCompletedAuditEffect",
          "recordAgentRunFailedAuditEffect",
          "recordAgentRunStartedAuditEffect",
        ],
      }),
      allowedImport("../errors.js", {
        values: ["AgentsInputError", "AgentsStateError"],
      }),
      allowedImport("./dependencies.js", { types: ["AgentsServiceDependencies"] }),
      allowedImport("./json.js", { values: ["snapshotAgentJsonObject"] }),
      allowedImport("./links.js", { values: ["resolveChatLinkScopeEffect"] }),
      allowedImport("./records.js", {
        values: ["getNonTerminalRunRecordEffect", "getOptionalProfileEffect", "getRunRecordEffect"],
      }),
      allowedImport("./run-page-cursor.js", {
        values: ["decodeAgentRunCursorEffect", "encodeAgentRunCursor"],
      }),
      allowedImport("./scope.js", {
        values: [
          "assertContextEffect",
          "assertNonEmptyStringEffect",
          "assertRecordWorkspaceScopeEffect",
          "assertWorkspaceInputMatchesContextEffect",
          "snapshotAgentOrganizationContext",
        ],
      }),
      allowedImport("./status.js", {
        values: ["normalizeLimit", "updateRunStatusOrNotFoundEffect"],
      }),
      allowedImport("./tool-policy.js", { values: ["getToolDescriptorEffect"] }),
      allowedImport("./types.js", {
        types: [
          "AgentsService",
          "CancelAgentRunInput",
          "CompleteAgentRunInput",
          "FailAgentRunInput",
          "ListAgentRunsInput",
          "StartAgentRunInput",
          "StartAgentRunResult",
        ],
      }),
    ],
    expectedFactoryName: "createAgentRunOperations",
    expectedLifecycleCalls: 4,
    relativePath: "runs.ts",
  },
  {
    allowedImportSignatures: [
      allowedImport("effect", { values: ["Effect"] }),
      allowedImport("../access.js", {
        values: ["agentRunStepAccessResource", "requireAgentActionAccessEffect"],
      }),
      allowedImport("../agents.js", { types: ["AgentOrganizationContext"] }),
      allowedImport("../audit/index.js", {
        values: ["recordAgentRunStepRecordedAuditEffect"],
      }),
      allowedImport("../errors.js", { values: ["AgentsInputError"] }),
      allowedImport("./dependencies.js", { types: ["AgentsServiceDependencies"] }),
      allowedImport("./json.js", { values: ["snapshotAgentJsonObject"] }),
      allowedImport("./records.js", {
        values: [
          "assertApprovalBelongsToRunEffect",
          "assertToolInvocationBelongsToRunEffect",
          "getNonTerminalRunRecordEffect",
        ],
      }),
      allowedImport("./scope.js", {
        values: [
          "assertContextEffect",
          "assertNonEmptyStringEffect",
          "snapshotAgentOrganizationContext",
        ],
      }),
      allowedImport("./status.js", { values: ["normalizeStepTimestampsEffect"] }),
      allowedImport("./types.js", {
        types: ["AgentsService", "RecordAgentStepInput"],
      }),
    ],
    expectedFactoryName: "createAgentStepOperations",
    expectedLifecycleCalls: 1,
    relativePath: "steps.ts",
  },
  {
    allowedImportSignatures: [
      allowedImport("effect", { values: ["Effect"] }),
      allowedImport("@repo/audit", { types: ["AuditService"] }),
      allowedImport("@repo/tools", { types: ["RegisteredTool", "ToolDescriptor"] }),
      allowedImport("../access.js", {
        values: ["agentToolAccessResource", "requireAgentActionAccessEffect"],
      }),
      allowedImport("../agents.js", {
        types: ["AgentJsonObject", "AgentOrganizationContext", "AgentToolInvocationStatus"],
        values: ["agentToolInvocationResourceType"],
      }),
      allowedImport("../audit/index.js", {
        values: ["recordAgentToolInvokedAuditEffect"],
      }),
      allowedImport("../errors.js", {
        values: ["AgentsInputError", "AgentsNotFoundError", "AgentsStateError"],
      }),
      allowedImport("../repository/index.js", {
        types: ["AgentRunRecord", "AgentToolInvocationRecord"],
      }),
      allowedImport("./dependencies.js", { types: ["AgentsServiceDependencies"] }),
      allowedImport("./json.js", { values: ["snapshotAgentJsonObject"] }),
      allowedImport("./records.js", {
        values: ["getNonTerminalRunRecordEffect", "getRunRecordEffect"],
      }),
      allowedImport("./scope.js", {
        values: [
          "assertContextEffect",
          "assertNonEmptyStringEffect",
          "snapshotAgentOrganizationContext",
        ],
      }),
      allowedImport("./status.js", {
        values: [
          "isTerminalRunStatus",
          "isTerminalToolInvocationStatus",
          "normalizeToolInvocationTimestampsEffect",
        ],
      }),
      allowedImport("./tool-policy.js", {
        values: [
          "assertToolAllowedEffect",
          "assertToolNameMatchesDescriptorEffect",
          "assertToolPermissionsEffect",
          "createInvocationHash",
          "createSanitizedToolErrorSummary",
          "getRegisteredToolEffect",
          "getRunPermissionSnapshotEffect",
          "getToolDescriptorEffect",
          "isPreparedToolInputHash",
          "registeredToolApprovalPolicyDecision",
          "resolveToolApprovalRequiredEffect",
          "resolveToolInvocationStatusEffect",
        ],
      }),
      allowedImport("./transactions/types.js", {
        types: ["AgentsLifecycleRepository"],
      }),
      allowedImport("./types.js", {
        types: [
          "AgentsService",
          "ClaimAgentToolInvocationInput",
          "PreflightAgentToolInvocationInput",
          "RecordAgentToolInvocationInput",
        ],
      }),
    ],
    allowedAdditionalLifecycleBindings: ["createToolInvocationId"],
    expectedFactoryName: "createAgentToolInvocationOperations",
    expectedLifecycleCalls: 2,
    relativePath: "tool-invocations.ts",
  },
  {
    allowedImportSignatures: [
      allowedImport("effect", { values: ["Effect"] }),
      allowedImport("@repo/audit", { types: ["AuditService"] }),
      allowedImport("../access.js", {
        types: ["AgentActionId"],
        values: ["agentApprovalAccessResource", "requireAgentActionAccessEffect"],
      }),
      allowedImport("../agents.js", {
        types: ["AgentJsonObject", "AgentOrganizationContext"],
        values: [
          "agentApprovalRequestResourceType",
          "agentRunResourceType",
          "agentToolInvocationResourceType",
        ],
      }),
      allowedImport("../audit/index.js", {
        values: [
          "recordAgentApprovalRequestedAuditEffect",
          "recordAgentApprovalResolvedAuditEffect",
        ],
      }),
      allowedImport("../errors.js", {
        values: ["AgentsLinkMismatchError", "AgentsNotFoundError", "AgentsStateError"],
      }),
      allowedImport("./dependencies.js", { types: ["AgentsServiceDependencies"] }),
      allowedImport("./json.js", { values: ["snapshotAgentJsonObject"] }),
      allowedImport("./records.js", {
        values: [
          "assertToolInvocationCanRequestApprovalEffect",
          "getApprovalRecordEffect",
          "getNonTerminalRunRecordEffect",
          "getOptionalToolInvocationEffect",
        ],
      }),
      allowedImport("./scope.js", {
        values: [
          "assertContextEffect",
          "assertNonEmptyStringEffect",
          "snapshotAgentOrganizationContext",
        ],
      }),
      allowedImport("./status.js", {
        values: ["approvalResolutionToolStatusValues", "updateRunStatusOrNotFoundEffect"],
      }),
      allowedImport("./tool-invocations.js", {
        values: [
          "preflightAgentToolInvocationAccessEffect",
          "prepareAgentToolInvocationInput",
          "recordAgentToolInvocationWithRepositoriesEffect",
          "validateToolInvocationExecutionLinkEffect",
        ],
      }),
      allowedImport("./tool-policy.js", {
        values: ["getToolDescriptorEffect", "isPreparedToolInputHash"],
      }),
      allowedImport("./transactions/types.js", {
        types: ["AgentsLifecycleRepository"],
      }),
      allowedImport("./types.js", {
        types: [
          "AgentsService",
          "RequestAgentApprovalInput",
          "RequestAgentToolApprovalInput",
          "ResolveAgentApprovalInput",
        ],
      }),
    ],
    allowedAdditionalLifecycleBindings: ["createApprovalRequestIdentity", "createToolInvocationId"],
    expectedFactoryName: "createAgentApprovalOperations",
    expectedLifecycleCalls: 3,
    relativePath: "approvals.ts",
  },
  {
    allowedImportSignatures: [
      allowedImport("effect", { values: ["Effect"] }),
      allowedImport("../access.js", {
        values: ["agentArtifactAccessResource", "requireAgentActionAccessEffect"],
      }),
      allowedImport("../agents.js", { types: ["AgentOrganizationContext"] }),
      allowedImport("../audit/index.js", {
        values: ["recordAgentArtifactRecordedAuditEffect"],
      }),
      allowedImport("./dependencies.js", { types: ["AgentsServiceDependencies"] }),
      allowedImport("./json.js", { values: ["snapshotAgentJsonObject"] }),
      allowedImport("./links.js", { values: ["assertChatMessageLinkEffect"] }),
      allowedImport("./records.js", { values: ["getNonTerminalRunRecordEffect"] }),
      allowedImport("./scope.js", {
        values: [
          "assertContextEffect",
          "assertNonEmptyStringEffect",
          "snapshotAgentOrganizationContext",
        ],
      }),
      allowedImport("./types.js", {
        types: ["AgentsService", "RecordAgentArtifactInput"],
      }),
    ],
    expectedFactoryName: "createAgentArtifactOperations",
    expectedLifecycleCalls: 1,
    relativePath: "artifacts.ts",
  },
]

const lifecycleInfrastructurePaths = new Set([
  "service/dependencies.ts",
  "service/transactions/factory.ts",
  "service/transactions/types.ts",
  "service/types.ts",
])

const approvedCallbackConstructors = new Set([
  "AgentsInputError",
  "AgentsLinkMismatchError",
  "AgentsNotFoundError",
  "AgentsStateError",
])
const forbiddenCapabilityNames = new Set([
  "aiClient",
  "aiService",
  "artifactLinks",
  "artifactReader",
  "chatClient",
  "chatReader",
  "documentReader",
  "emailService",
  "executionLinks",
  "generationReader",
  "modelProvider",
  "paymentsService",
  "providerClient",
  "providerService",
  "queueService",
  "storageService",
  "stripeClient",
  "toolRegistry",
  "toolsService",
  "webhookClient",
  "workflowService",
])
const forbiddenExternalHelperNames = new Set([
  "assertChatMessageLinkEffect",
  "getToolDescriptorEffect",
  "resolveChatLinkScopeEffect",
  "validateAiGenerationEffect",
  "validateToolInvocationExecutionLinkEffect",
])
const forbiddenRuntimeLoaderNames = new Set(["Function", "eval", "require"])
const forbiddenRuntimeGlobalNames = new Set([
  "Bun",
  "Date",
  "Deno",
  "EventSource",
  "Function",
  "SharedWorker",
  "WebSocket",
  "Worker",
  "XMLHttpRequest",
  "clearInterval",
  "clearTimeout",
  "console",
  "crypto",
  "eval",
  "fetch",
  "global",
  "globalThis",
  "navigator",
  "performance",
  "process",
  "queueMicrotask",
  "require",
  "self",
  "setImmediate",
  "setInterval",
  "setTimeout",
  "window",
])

type FunctionWithBody =
  | ts.ArrowFunction
  | ts.FunctionDeclaration
  | ts.FunctionExpression
  | ts.GetAccessorDeclaration
  | ts.MethodDeclaration
  | ts.SetAccessorDeclaration

describe("agents service transaction import boundary", () => {
  it("keeps runtime, AI, tools, chat, and provider work outside transaction runners", () => {
    const sources = readdirSync(transactionDirectory)
      .filter((fileName) => fileName.endsWith(".ts") && !fileName.endsWith(".test.ts"))
      .map((fileName) => readFileSync(join(transactionDirectory, fileName), "utf8"))
      .join("\n")

    expect(sources).not.toMatch(/@repo\/ai/)
    expect(sources).not.toMatch(/@repo\/chat/)
    expect(sources).not.toMatch(/@repo\/tools/)
    expect(sources).not.toMatch(/(?:\.\.\/)+sdk\//)
    expect(sources).not.toMatch(/from\s+["']ai["']/)
    expect(sources).not.toMatch(/from\s+["']@ai-sdk\//)
    expect(sources).not.toMatch(/from\s+["']chat["']/)
    expect(sources).not.toMatch(/from\s+["']chat\/ai["']/)
  })

  it("keeps every registered lifecycle host on the narrow callback boundary", () => {
    expect(collectLifecycleHostViolations(serviceDirectory)).toEqual([])
  })

  it("rejects a direct Tools capability call from a lifecycle callback", () => {
    const violations = inspectFixture(`
      yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
        Effect.gen(function* () {
          return yield* toolsService.getToolDescriptorEffect("documents.parse")
        })
      )
    `)

    expect(violations.some((violation) => violation.includes("toolsService"))).toBe(true)
  })

  it("rejects full-dependencies helper laundering", () => {
    const violations = inspectFixture(
      `
        yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
          callExternalCapability(dependencies)
        )
      `,
      `
        function callExternalCapability(dependencies: AgentsServiceDependencies) {
          return dependencies.toolsService.getToolDescriptorEffect("documents.parse")
        }
      `
    )

    expect(
      violations.some(
        (violation) =>
          violation.includes("AgentsServiceDependencies") ||
          violation.includes('reference "dependencies"')
      )
    ).toBe(true)
  })

  it("rejects root repository access from a lifecycle callback", () => {
    const violations = inspectFixture(`
      const rootRepository = yield* dependencies.resolveRepositoryEffect()
      const genericStore = rootRepository
      const propagatedStore = { current: genericStore }
      yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
        propagatedStore.current.createAgentRunEffect({ id: "run_1" })
      )
    `)

    expect(violations.some((violation) => violation.includes("propagatedStore"))).toBe(true)
  })

  it("rejects a root repository returned through a local helper", () => {
    const violations = inspectFixture(
      `
        const genericStore = yield* resolveOwnerRepository(dependencies)
        yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
          genericStore.createAgentRunEffect({ id: "run_1" })
        )
      `,
      `
        function resolveOwnerRepository(dependencies: AgentsServiceDependencies) {
          return dependencies.resolveRepositoryEffect()
        }
      `
    )

    expect(
      violations.some(
        (violation) => violation.includes("root repository") && violation.includes("genericStore")
      )
    ).toBe(true)
  })

  it("rejects a root repository captured by a zero-argument closure", () => {
    const violations = inspectFixture(`
      const rootRepository = yield* dependencies.resolveRepositoryEffect()
      const exposeStore = () => rootRepository
      const genericStore = exposeStore()
      yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
        genericStore.createAgentRunEffect({ id: "run_1" })
      )
    `)

    expect(
      violations.some(
        (violation) => violation.includes("root repository") && violation.includes("genericStore")
      )
    ).toBe(true)
  })

  it("rejects a root repository propagated through property assignment", () => {
    const violations = inspectFixture(`
      const rootRepository = yield* dependencies.resolveRepositoryEffect()
      const holder = { current: null }
      holder.current = rootRepository
      yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
        holder.current.createAgentRunEffect({ id: "run_1" })
      )
    `)

    expect(
      violations.some(
        (violation) => violation.includes("root repository") && violation.includes("holder")
      )
    ).toBe(true)
  })

  it("rejects capability aliases from a lifecycle callback", () => {
    const violations = inspectFixture(`
      const descriptorSource = dependencies.toolsService
      const genericClient = descriptorSource
      yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
        genericClient.getToolDescriptorEffect("documents.parse")
      )
    `)

    expect(
      violations.some(
        (violation) =>
          violation.includes("external capability alias") && violation.includes("genericClient")
      )
    ).toBe(true)
  })

  it("rejects aliased and runtime external imports from lifecycle hosts", () => {
    const violations = inspectFixture(
      `
        yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
          harmlessFactory()
        )
      `,
      `
        import { createToolsService as harmlessFactory } from "@repo/tools"
      `
    )

    expect(violations.some((violation) => violation.includes("must not alias imports"))).toBe(true)
    expect(
      violations.some(
        (violation) => violation.includes("@repo/tools") && violation.includes("must be type-only")
      )
    ).toBe(true)
  })

  it("rejects raw runtime globals through recursively referenced local helpers", () => {
    const violations = inspectFixture(
      `
        yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
          firstLayer()
        )
      `,
      `
        function firstLayer() {
          return secondLayer()
        }

        function secondLayer() {
          return fetch("https://example.com/provider")
        }
      `
    )

    expect(
      violations.some(
        (violation) => violation.includes('runtime global "fetch"') && violation.includes("fixture")
      )
    ).toBe(true)
  })

  it("rejects runtime and provider work through object and class methods", () => {
    const violations = inspectFixture(
      `
        const objectOwner = {
          lookup() {
            return providerService.lookup()
          },
        }
        const classOwner = new OwnerLookup()

        yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
          Effect.all([objectOwner.lookup(), classOwner.lookup()])
        )
      `,
      `
        class OwnerLookup {
          lookup() {
            return fetch("https://example.com/owner")
          }
        }
      `
    )

    expect(
      violations.some((violation) => violation.includes('external capability "providerService"'))
    ).toBe(true)
    expect(violations.some((violation) => violation.includes('runtime global "fetch"'))).toBe(true)
  })

  it("rejects forbidden imported helpers assigned to local aliases", () => {
    const violations = inspectFixture(
      `
        const ownerLookup = resolveChatLinkScopeEffect
        yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
          ownerLookup(repository, context, input)
        )
      `,
      `
        import { resolveChatLinkScopeEffect } from "./links.js"
      `,
      [allowedImport("./links.js", { values: ["resolveChatLinkScopeEffect"] })]
    )

    expect(
      violations.some(
        (violation) =>
          violation.includes("forbidden external helper alias") && violation.includes("ownerLookup")
      )
    ).toBe(true)
  })

  it("rejects aliases of the callback transaction repository", () => {
    const violations = inspectFixture(`
      yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) => {
        const genericStore = repository
        const propagatedStore = genericStore
        return propagatedStore.createAgentRunEffect({ id: "run_1" })
      })
    `)

    expect(
      violations.some(
        (violation) =>
          violation.includes("transaction repository alias") &&
          violation.includes("propagatedStore")
      )
    ).toBe(true)
  })

  it("rejects raw operation input and context reads from lifecycle callbacks", () => {
    const violations = inspectFixture(`
      const exposeInput = () => input
      const rawInputAlias = exposeInput()
      const rawContextAlias = context
      yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
        repository.createAgentRunEffect({
          actor: rawContextAlias,
          objective: rawInputAlias.objective,
        })
      )
    `)

    expect(
      violations.some(
        (violation) =>
          violation.includes('raw operation binding "input"') &&
          violation.includes("rawInputAlias") &&
          violation.includes("snapshot before")
      )
    ).toBe(true)
    expect(
      violations.some(
        (violation) =>
          violation.includes('raw operation binding "context"') &&
          violation.includes("rawContextAlias")
      )
    ).toBe(true)
  })

  it("rejects lifecycle callback bindings that are not explicitly allowed", () => {
    const violations = inspectFixture(`
      yield* dependencies.runLifecycleTransactionEffect(
        ({ auditService, createUnexpectedId, repository }) =>
          repository.createAgentRunEffect({
            id: createUnexpectedId(),
          })
      )
    `)

    expect(
      violations.some((violation) =>
        violation.includes("only explicitly allowed local lifecycle factories")
      )
    ).toBe(true)
  })

  it("rejects dynamic imports from a lifecycle callback", () => {
    const violations = inspectFixture(`
      yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
        Effect.gen(function* () {
          return yield* Effect.promise(() => import("@repo/tools"))
        })
      )
    `)

    expect(violations.some((violation) => violation.includes("dynamic import"))).toBe(true)
  })

  it("rejects computed and Reflect lifecycle runner access alongside registered calls", () => {
    const violations = inspectFixture(`
      const runnerName = "runLifecycle" + "TransactionEffect"
      const reflectedRunnerName = ["run", "LifecycleTransactionEffect"].join("")
      const computedRunner = dependencies[runnerName]
      const reflectedRunner = Reflect.get(dependencies, reflectedRunnerName)
      void computedRunner
      void reflectedRunner

      yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
        repository.createAgentRunEffect({ id: "run_1" })
      )
    `)

    expect(
      violations.some(
        (violation) =>
          violation.includes("computed lifecycle runner access") &&
          violation.includes("dependencies[runnerName]")
      )
    ).toBe(true)
    expect(
      violations.some(
        (violation) =>
          violation.includes("Reflect lifecycle runner access") && violation.includes("Reflect.get")
      )
    ).toBe(true)
  })

  it("rejects unregistered production lifecycle hosts", () => {
    const violations = collectUnregisteredLifecycleHostViolations([
      {
        relativePath: "service/hidden-host.ts",
        source: `
          export function createHiddenHost(dependencies: AgentsServiceDependencies) {
            return dependencies.runLifecycleTransactionEffect(
              ({ auditService, repository }) => repository.createAgentRunEffect({})
            )
          }
        `,
      },
    ])

    expect(
      violations.some(
        (violation) =>
          violation.includes("service/hidden-host.ts") &&
          violation.includes("unregistered lifecycle host")
      )
    ).toBe(true)
  })
})

function collectLifecycleHostViolations(rootDirectory: string): string[] {
  return [
    ...lifecycleHostContracts.flatMap((contract) => {
      const filePath = join(rootDirectory, contract.relativePath)

      return inspectLifecycleHostSource(readFileSync(filePath, "utf8"), contract)
    }),
    ...collectUnregisteredLifecycleHostViolations(
      collectProductionSourceEntries(agentsSourceDirectory)
    ),
  ].sort()
}

function inspectFixture(
  body: string,
  helper = "",
  additionalAllowedImports: readonly string[] = []
): string[] {
  return inspectLifecycleHostSource(
    `
      import { Effect } from "effect"
      import type { AgentsServiceDependencies } from "./dependencies.js"

      ${helper}

      export function createFixtureOperations(dependencies: AgentsServiceDependencies) {
        const operation = Effect.fn("fixture.operation")(function* (
          context: unknown,
          input: { readonly objective: string }
        ) {
          ${body}
        })

        return { operation }
      }
    `,
    {
      allowedImportSignatures: [
        allowedImport("effect", { values: ["Effect"] }),
        allowedImport("./dependencies.js", { types: ["AgentsServiceDependencies"] }),
        ...additionalAllowedImports,
      ],
      expectedFactoryName: "createFixtureOperations",
      expectedLifecycleCalls: 1,
      relativePath: "fixture.ts",
    }
  )
}

function inspectLifecycleHostSource(source: string, contract: LifecycleHostContract): string[] {
  const { checker, sourceFile } = createSourceAnalysis(contract.relativePath, source)
  const violations = new Set<string>()
  const addViolation = (message: string) => {
    violations.add(`${contract.relativePath}: ${message}`)
  }

  inspectLifecycleHostImports(sourceFile, contract, addViolation)

  const factory = sourceFile.statements.find(
    (statement): statement is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(statement) && statement.name?.text === contract.expectedFactoryName
  )

  if (!factory || !hasExpectedDependenciesParameter(factory)) {
    addViolation(
      `${contract.expectedFactoryName} must declare dependencies: AgentsServiceDependencies`
    )
    return [...violations]
  }

  const dependenciesParameter = factory.parameters[0]
  const dependenciesSymbol =
    dependenciesParameter && ts.isIdentifier(dependenciesParameter.name)
      ? checker.getSymbolAtLocation(dependenciesParameter.name)
      : undefined

  if (!dependenciesSymbol) {
    addViolation(`${contract.expectedFactoryName} dependencies binding must resolve to a symbol`)
    return [...violations]
  }

  const localHelpers = collectLocalHelpers(sourceFile, checker)
  const rootRepositoryBindings = collectRootRepositoryBindings(sourceFile, checker, localHelpers)
  const capabilityAliasBindings = collectPropagatedBindings(
    sourceFile,
    checker,
    new Set([dependenciesSymbol]),
    undefined,
    localHelpers
  )
  const runtimeAliasBindings = collectRuntimeAliasBindings(sourceFile, checker, localHelpers)
  const forbiddenExternalHelperBindings = collectForbiddenExternalHelperBindings(
    sourceFile,
    checker,
    localHelpers
  )
  const recognizedAccessorOccurrences = new Set<ts.Node>()
  const lifecycleCalls = new Set<ts.CallExpression>()

  const visit = (node: ts.Node): void => {
    const bypassKind = getLifecycleRunnerBypassKind(node, dependenciesSymbol, checker)

    if (bypassKind) {
      addViolation(
        `${bypassKind} lifecycle runner access is forbidden: ${node.getText(sourceFile)}`
      )
    }

    if (ts.isCallExpression(node) && getStaticMemberName(node.expression) === lifecycleAccessor) {
      if (
        ts.isPropertyAccessExpression(node.expression) &&
        !node.expression.questionDotToken &&
        ts.isIdentifier(node.expression.expression) &&
        checker.getSymbolAtLocation(node.expression.expression) === dependenciesSymbol &&
        isInside(node, factory)
      ) {
        lifecycleCalls.add(node)
        recognizedAccessorOccurrences.add(node.expression.name)
      } else {
        addViolation(
          "runLifecycleTransactionEffect must be called directly on the declared dependencies object"
        )
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  for (const occurrence of collectNamedOccurrences(sourceFile, lifecycleAccessor)) {
    if (!recognizedAccessorOccurrences.has(occurrence)) {
      addViolation(
        "runLifecycleTransactionEffect may only occur as a direct dependencies method call"
      )
    }
  }

  for (const call of lifecycleCalls) {
    inspectLifecycleCallback({
      addViolation,
      allowedAdditionalLifecycleBindings: contract.allowedAdditionalLifecycleBindings ?? [],
      capabilityAliasBindings,
      call,
      checker,
      dependenciesSymbol,
      forbiddenExternalHelperBindings,
      localHelpers,
      rootRepositoryBindings,
      runtimeAliasBindings,
      sourceFile,
    })
  }

  if (lifecycleCalls.size !== contract.expectedLifecycleCalls) {
    addViolation(
      `expected ${String(contract.expectedLifecycleCalls)} lifecycle call(s), found ${String(lifecycleCalls.size)}`
    )
  }

  return [...violations].sort()
}

function createSourceAnalysis(
  relativePath: string,
  source: string
): {
  readonly checker: ts.TypeChecker
  readonly sourceFile: ts.SourceFile
} {
  const fileName = `/agents-boundary/${relativePath}`
  const sourceFile = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS
  )
  const compilerHost: ts.CompilerHost = {
    fileExists: (requestedFileName) => requestedFileName === fileName,
    getCanonicalFileName: (requestedFileName) => requestedFileName,
    getCurrentDirectory: () => "/agents-boundary",
    getDefaultLibFileName: () => "",
    getDirectories: () => [],
    getNewLine: () => "\n",
    getSourceFile: (requestedFileName) => (requestedFileName === fileName ? sourceFile : undefined),
    readFile: (requestedFileName) => (requestedFileName === fileName ? source : undefined),
    useCaseSensitiveFileNames: () => true,
    writeFile: () => undefined,
  }
  const program = ts.createProgram({
    host: compilerHost,
    options: {
      noLib: true,
      noResolve: true,
      target: ts.ScriptTarget.Latest,
    },
    rootNames: [fileName],
  })
  const programSourceFile = program.getSourceFile(fileName)

  if (!programSourceFile) {
    throw new Error(`Unable to analyze lifecycle host ${relativePath}.`)
  }

  return {
    checker: program.getTypeChecker(),
    sourceFile: programSourceFile,
  }
}

function inspectLifecycleHostImports(
  sourceFile: ts.SourceFile,
  contract: LifecycleHostContract,
  addViolation: (message: string) => void
): void {
  const actualSignatures: string[] = []

  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) {
      continue
    }

    const moduleSpecifier = statement.moduleSpecifier.text
    actualSignatures.push(getImportSignature(statement))

    if (!statement.importClause) {
      if (moduleSpecifier.startsWith("@repo/")) {
        addViolation(`external import "${moduleSpecifier}" must be type-only`)
      }
      continue
    }

    const namedBindings = statement.importClause.namedBindings
    const importIsTypeOnly = statement.importClause.phaseModifier === ts.SyntaxKind.TypeKeyword

    if (namedBindings && ts.isNamespaceImport(namedBindings)) {
      addViolation(`lifecycle hosts must not use namespace import "${namedBindings.name.text}"`)
    }

    if (namedBindings && ts.isNamedImports(namedBindings)) {
      for (const element of namedBindings.elements) {
        if (element.propertyName) {
          addViolation(
            `lifecycle hosts must not alias imports (${element.propertyName.text} as ${element.name.text})`
          )
        }

        if (moduleSpecifier.startsWith("@repo/") && !importIsTypeOnly && !element.isTypeOnly) {
          addViolation(
            `external import "${moduleSpecifier}" binding "${element.name.text}" must be type-only`
          )
        }
      }
    }

    if (moduleSpecifier.startsWith("@repo/") && statement.importClause.name && !importIsTypeOnly) {
      addViolation(`external import "${moduleSpecifier}" default binding must be type-only`)
    }
  }

  const actual = [...actualSignatures].sort()
  const allowed = [...contract.allowedImportSignatures].sort()
  const actualSet = new Set(actual)
  const allowedSet = new Set(allowed)
  const unexpected = actual.filter((signature) => !allowedSet.has(signature))
  const missing = allowed.filter((signature) => !actualSet.has(signature))

  if (unexpected.length > 0 || missing.length > 0 || actual.length !== allowed.length) {
    addViolation(
      [
        "imports must match the lifecycle-host allowlist",
        unexpected.length > 0 ? `unexpected: ${unexpected.join("; ")}` : undefined,
        missing.length > 0 ? `missing: ${missing.join("; ")}` : undefined,
      ]
        .filter((part) => part !== undefined)
        .join(" — ")
    )
  }
}

function allowedImport(
  moduleSpecifier: string,
  names: {
    readonly types?: readonly string[]
    readonly values?: readonly string[]
  }
): string {
  return formatImportSignature(moduleSpecifier, [
    ...(names.types ?? []).map((name) => `type:${name}`),
    ...(names.values ?? []).map((name) => `value:${name}`),
  ])
}

function getImportSignature(declaration: ts.ImportDeclaration): string {
  const moduleSpecifier = ts.isStringLiteral(declaration.moduleSpecifier)
    ? declaration.moduleSpecifier.text
    : declaration.moduleSpecifier.getText()
  const importClause = declaration.importClause

  if (!importClause) {
    return formatImportSignature(moduleSpecifier, ["side-effect"])
  }

  const bindings: string[] = []
  const importIsTypeOnly = importClause.phaseModifier === ts.SyntaxKind.TypeKeyword

  if (importClause.name) {
    bindings.push(`${importIsTypeOnly ? "type" : "value"}:default=${importClause.name.text}`)
  }

  if (importClause.namedBindings && ts.isNamespaceImport(importClause.namedBindings)) {
    bindings.push(
      `${importIsTypeOnly ? "type" : "value"}:namespace=${importClause.namedBindings.name.text}`
    )
  }

  if (importClause.namedBindings && ts.isNamedImports(importClause.namedBindings)) {
    for (const element of importClause.namedBindings.elements) {
      const importedName = element.propertyName?.text ?? element.name.text
      const localSuffix = element.propertyName ? `->${element.name.text}` : ""
      bindings.push(
        `${importIsTypeOnly || element.isTypeOnly ? "type" : "value"}:${importedName}${localSuffix}`
      )
    }
  }

  return formatImportSignature(moduleSpecifier, bindings)
}

function formatImportSignature(moduleSpecifier: string, bindings: readonly string[]): string {
  return `${moduleSpecifier}|${[...bindings].sort().join(",")}`
}

function hasExpectedDependenciesParameter(factory: ts.FunctionDeclaration): boolean {
  const parameter = factory.parameters[0]

  return Boolean(
    parameter &&
    factory.parameters.length === 1 &&
    ts.isIdentifier(parameter.name) &&
    parameter.name.text === "dependencies" &&
    parameter.type?.getText().includes("AgentsServiceDependencies")
  )
}

function collectNamedOccurrences(sourceFile: ts.SourceFile, name: string): ts.Node[] {
  const occurrences: ts.Node[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && node.text === name) {
      occurrences.push(node)
    } else if (
      ts.isElementAccessExpression(node) &&
      (ts.isStringLiteral(node.argumentExpression) ||
        ts.isNoSubstitutionTemplateLiteral(node.argumentExpression)) &&
      node.argumentExpression.text === name
    ) {
      occurrences.push(node.argumentExpression)
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return occurrences
}

function getStaticMemberName(expression: ts.Expression): string | undefined {
  if (ts.isPropertyAccessExpression(expression)) {
    return expression.name.text
  }

  if (
    ts.isElementAccessExpression(expression) &&
    (ts.isStringLiteral(expression.argumentExpression) ||
      ts.isNoSubstitutionTemplateLiteral(expression.argumentExpression))
  ) {
    return expression.argumentExpression.text
  }

  return ts.isIdentifier(expression) ? expression.text : undefined
}

function getLifecycleRunnerBypassKind(
  node: ts.Node,
  dependenciesSymbol: ts.Symbol,
  checker: ts.TypeChecker
): "computed" | "Reflect" | undefined {
  if (
    ts.isElementAccessExpression(node) &&
    isDependenciesExpression(node.expression, dependenciesSymbol, checker) &&
    evaluateStaticString(node.argumentExpression, checker) === lifecycleAccessor
  ) {
    return "computed"
  }

  if (
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    ts.isIdentifier(node.expression.expression) &&
    node.expression.expression.text === "Reflect" &&
    node.expression.name.text === "get" &&
    node.arguments[0] &&
    node.arguments[1] &&
    isDependenciesExpression(node.arguments[0], dependenciesSymbol, checker) &&
    evaluateStaticString(node.arguments[1], checker) === lifecycleAccessor
  ) {
    return "Reflect"
  }

  return undefined
}

function isDependenciesExpression(
  expression: ts.Expression,
  dependenciesSymbol: ts.Symbol,
  checker: ts.TypeChecker
): boolean {
  const unwrapped = unwrapExpression(expression)

  return ts.isIdentifier(unwrapped) && checker.getSymbolAtLocation(unwrapped) === dependenciesSymbol
}

function evaluateStaticString(
  expression: ts.Expression,
  checker: ts.TypeChecker,
  visitedSymbols: ReadonlySet<ts.Symbol> = new Set()
): string | undefined {
  const unwrapped = unwrapExpression(expression)

  if (ts.isStringLiteral(unwrapped) || ts.isNoSubstitutionTemplateLiteral(unwrapped)) {
    return unwrapped.text
  }

  if (ts.isIdentifier(unwrapped)) {
    const symbol = checker.getSymbolAtLocation(unwrapped)

    if (!symbol || visitedSymbols.has(symbol)) {
      return undefined
    }

    const declaration = symbol.valueDeclaration

    if (!declaration || !ts.isVariableDeclaration(declaration) || !declaration.initializer) {
      return undefined
    }

    const nextVisited = new Set(visitedSymbols)
    nextVisited.add(symbol)
    return evaluateStaticString(declaration.initializer, checker, nextVisited)
  }

  if (
    ts.isCallExpression(unwrapped) &&
    ts.isPropertyAccessExpression(unwrapped.expression) &&
    unwrapped.expression.name.text === "join" &&
    ts.isArrayLiteralExpression(unwrapped.expression.expression) &&
    unwrapped.arguments.length <= 1
  ) {
    const separatorExpression = unwrapped.arguments[0]
    const separator = separatorExpression
      ? evaluateStaticString(separatorExpression, checker, visitedSymbols)
      : ","

    if (separator === undefined) {
      return undefined
    }

    const parts: string[] = []

    for (const element of unwrapped.expression.expression.elements) {
      const value = evaluateStaticString(element, checker, visitedSymbols)

      if (value === undefined) {
        return undefined
      }

      parts.push(value)
    }

    return parts.join(separator)
  }

  if (
    ts.isBinaryExpression(unwrapped) &&
    unwrapped.operatorToken.kind === ts.SyntaxKind.PlusToken
  ) {
    const left = evaluateStaticString(unwrapped.left, checker, visitedSymbols)
    const right = evaluateStaticString(unwrapped.right, checker, visitedSymbols)

    return left === undefined || right === undefined ? undefined : `${left}${right}`
  }

  if (ts.isTemplateExpression(unwrapped)) {
    let value = unwrapped.head.text

    for (const span of unwrapped.templateSpans) {
      const expressionValue = evaluateStaticString(span.expression, checker, visitedSymbols)

      if (expressionValue === undefined) {
        return undefined
      }

      value += expressionValue + span.literal.text
    }

    return value
  }

  return undefined
}

function isInside(node: ts.Node, ancestor: ts.Node): boolean {
  let current = node.parent

  while (!ts.isSourceFile(current)) {
    if (current === ancestor) {
      return true
    }

    current = current.parent
  }

  return current === ancestor
}

function inspectLifecycleCallback(input: {
  readonly addViolation: (message: string) => void
  readonly allowedAdditionalLifecycleBindings: readonly string[]
  readonly capabilityAliasBindings: ReadonlySet<ts.Symbol>
  readonly call: ts.CallExpression
  readonly checker: ts.TypeChecker
  readonly dependenciesSymbol: ts.Symbol
  readonly forbiddenExternalHelperBindings: ReadonlySet<ts.Symbol>
  readonly localHelpers: ReadonlyMap<ts.Symbol, FunctionWithBody>
  readonly rootRepositoryBindings: ReadonlySet<ts.Symbol>
  readonly runtimeAliasBindings: ReadonlySet<ts.Symbol>
  readonly sourceFile: ts.SourceFile
}): void {
  const callback = input.call.arguments[0]

  if (
    input.call.arguments.length !== 1 ||
    !callback ||
    !ts.isArrowFunction(callback) ||
    !hasAllowedLifecycleBindings(callback, input.allowedAdditionalLifecycleBindings)
  ) {
    input.addViolation(
      "lifecycle callback must receive auditService and repository plus only explicitly allowed local lifecycle factories"
    )
    return
  }

  const repositoryBinding = callback.parameters[0]?.name
  const repositoryElement =
    repositoryBinding && ts.isObjectBindingPattern(repositoryBinding)
      ? repositoryBinding.elements.find(
          (element) => ts.isIdentifier(element.name) && element.name.text === "repository"
        )
      : undefined
  const repositorySymbol =
    repositoryElement && ts.isIdentifier(repositoryElement.name)
      ? input.checker.getSymbolAtLocation(repositoryElement.name)
      : undefined

  if (!repositorySymbol) {
    input.addViolation("lifecycle callback repository binding must resolve to a symbol")
    return
  }

  const transactionRepositoryAliases = collectPropagatedBindings(
    callback.body,
    input.checker,
    new Set([repositorySymbol]),
    undefined,
    input.localHelpers
  )
  transactionRepositoryAliases.delete(repositorySymbol)

  for (const alias of transactionRepositoryAliases) {
    input.addViolation(
      `lifecycle boundary must not propagate transaction repository alias "${alias.getName()}"`
    )
  }

  inspectBoundaryBody(callback.body, {
    addViolation: input.addViolation,
    capabilityAliasBindings: input.capabilityAliasBindings,
    checker: input.checker,
    dependenciesSymbol: input.dependenciesSymbol,
    forbiddenExternalHelperBindings: input.forbiddenExternalHelperBindings,
    localHelpers: input.localHelpers,
    rawOperationBindings: collectRawOperationBindings(
      input.call,
      input.checker,
      input.localHelpers
    ),
    rootRepositoryBindings: input.rootRepositoryBindings,
    runtimeAliasBindings: input.runtimeAliasBindings,
    sourceFile: input.sourceFile,
    transactionRepositoryAliases,
    visitedHelpers: new Set(),
  })
}

function hasAllowedLifecycleBindings(
  callback: ts.ArrowFunction,
  allowedAdditionalBindings: readonly string[]
): boolean {
  const parameter = callback.parameters[0]

  if (
    callback.parameters.length !== 1 ||
    !parameter ||
    parameter.dotDotDotToken ||
    parameter.initializer ||
    !ts.isObjectBindingPattern(parameter.name)
  ) {
    return false
  }

  const names = parameter.name.elements.map((element) => {
    if (
      element.dotDotDotToken ||
      element.initializer ||
      element.propertyName ||
      !ts.isIdentifier(element.name)
    ) {
      return undefined
    }

    return element.name.text
  })
  const allowedBindings = new Set(["auditService", "repository", ...allowedAdditionalBindings])

  return (
    names.every((name) => name !== undefined && allowedBindings.has(name)) &&
    new Set(names).size === names.length &&
    names.includes("auditService") &&
    names.includes("repository")
  )
}

function inspectBoundaryBody(body: ts.ConciseBody, context: BoundaryInspectionContext): void {
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node)) {
      const symbol = context.checker.getSymbolAtLocation(node)

      if (symbol === context.dependenciesSymbol) {
        context.addViolation('lifecycle boundary must not reference "dependencies"')
      }
      if (symbol && context.rootRepositoryBindings.has(symbol)) {
        context.addViolation(`lifecycle boundary must not reference root repository "${node.text}"`)
      }
      if (
        symbol &&
        symbol !== context.dependenciesSymbol &&
        context.capabilityAliasBindings.has(symbol)
      ) {
        context.addViolation(
          `lifecycle boundary must not reference external capability alias "${node.text}"`
        )
      }
      if (symbol && context.runtimeAliasBindings.has(symbol)) {
        context.addViolation(`lifecycle boundary must not reference runtime alias "${node.text}"`)
      }
      if (symbol && context.transactionRepositoryAliases.has(symbol)) {
        context.addViolation(
          `lifecycle boundary must not reference transaction repository alias "${node.text}"`
        )
      }
      if (symbol && context.forbiddenExternalHelperBindings.has(symbol)) {
        context.addViolation(
          `lifecycle boundary must not reference forbidden external helper alias "${node.text}"`
        )
      }
      if (symbol && context.rawOperationBindings.has(symbol)) {
        context.addViolation(
          `lifecycle boundary must not reference raw operation binding "${context.rawOperationBindings.get(symbol)}" through "${node.text}"; snapshot before entering the transaction`
        )
      }
      if (isForbiddenExternalCapabilityName(node.text)) {
        context.addViolation(
          `lifecycle boundary must not reference external capability "${node.text}"`
        )
      }
      if (
        forbiddenRuntimeGlobalNames.has(node.text) &&
        context.checker.getSymbolAtLocation(node) === undefined
      ) {
        context.addViolation(`lifecycle boundary must not reference runtime global "${node.text}"`)
      }

      if (symbol && context.localHelpers.has(symbol)) {
        inspectLocalHelper(symbol, context)
      }
    }

    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      context.addViolation("lifecycle boundary must not use dynamic import")
    } else if (ts.isCallExpression(node)) {
      const calledName = getStaticMemberName(node.expression)

      if (
        calledName !== undefined &&
        calledName.length > 0 &&
        forbiddenRuntimeLoaderNames.has(calledName)
      ) {
        context.addViolation(`lifecycle boundary must not invoke ${calledName}`)
      }
      if (
        calledName !== undefined &&
        calledName.length > 0 &&
        forbiddenExternalHelperNames.has(calledName)
      ) {
        context.addViolation(`lifecycle boundary must not invoke external helper "${calledName}"`)
      }

      const localMethodSymbol = resolveLocalMethodSymbol(node.expression, context.checker)

      if (localMethodSymbol && context.localHelpers.has(localMethodSymbol)) {
        inspectLocalHelper(localMethodSymbol, context)
      }
    }

    if (ts.isNewExpression(node)) {
      const constructorName = ts.isIdentifier(node.expression)
        ? node.expression.text
        : node.expression.getText(context.sourceFile)

      if (!approvedCallbackConstructors.has(constructorName)) {
        context.addViolation(`lifecycle boundary constructor "${constructorName}" is not approved`)
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(body)
}

function resolveLocalMethodSymbol(
  expression: ts.LeftHandSideExpression,
  checker: ts.TypeChecker
): ts.Symbol | undefined {
  if (!ts.isPropertyAccessExpression(expression) && !ts.isElementAccessExpression(expression)) {
    return undefined
  }

  const memberName = getStaticMemberName(expression)

  if (memberName === undefined || memberName.length === 0) {
    return undefined
  }

  return resolveMemberFromOwner(expression.expression, memberName, checker, new Set())
}

function resolveMemberFromOwner(
  ownerExpression: ts.Expression,
  memberName: string,
  checker: ts.TypeChecker,
  visitedOwners: ReadonlySet<ts.Symbol>
): ts.Symbol | undefined {
  const owner = unwrapExpression(ownerExpression)

  if (ts.isObjectLiteralExpression(owner)) {
    return findObjectMemberSymbol(owner, memberName, checker)
  }

  if (ts.isNewExpression(owner)) {
    return findClassMemberSymbol(owner.expression, memberName, checker)
  }

  if (!ts.isIdentifier(owner)) {
    return undefined
  }

  const ownerSymbol = checker.getSymbolAtLocation(owner)

  if (!ownerSymbol || visitedOwners.has(ownerSymbol)) {
    return undefined
  }

  const declaration = ownerSymbol.valueDeclaration

  if (!declaration || !ts.isVariableDeclaration(declaration) || !declaration.initializer) {
    return undefined
  }

  const nextVisited = new Set(visitedOwners)
  nextVisited.add(ownerSymbol)
  const initializer = unwrapExpression(declaration.initializer)

  if (ts.isObjectLiteralExpression(initializer)) {
    return findObjectMemberSymbol(initializer, memberName, checker)
  }

  if (ts.isNewExpression(initializer)) {
    return findClassMemberSymbol(initializer.expression, memberName, checker)
  }

  return resolveMemberFromOwner(initializer, memberName, checker, nextVisited)
}

function findObjectMemberSymbol(
  objectLiteral: ts.ObjectLiteralExpression,
  memberName: string,
  checker: ts.TypeChecker
): ts.Symbol | undefined {
  for (const property of objectLiteral.properties) {
    if (
      (ts.isMethodDeclaration(property) || ts.isPropertyAssignment(property)) &&
      getPropertyName(property.name) === memberName
    ) {
      return checker.getSymbolAtLocation(property.name)
    }
  }

  return undefined
}

function findClassMemberSymbol(
  classExpression: ts.Expression,
  memberName: string,
  checker: ts.TypeChecker
): ts.Symbol | undefined {
  const unwrapped = unwrapExpression(classExpression)

  if (!ts.isIdentifier(unwrapped)) {
    return undefined
  }

  const classSymbol = checker.getSymbolAtLocation(unwrapped)
  const declaration = classSymbol?.valueDeclaration

  if (!declaration || (!ts.isClassDeclaration(declaration) && !ts.isClassExpression(declaration))) {
    return undefined
  }

  for (const candidate of declaration.members) {
    if (
      (ts.isMethodDeclaration(candidate) ||
        ts.isGetAccessorDeclaration(candidate) ||
        ts.isSetAccessorDeclaration(candidate)) &&
      getPropertyName(candidate.name) === memberName
    ) {
      return checker.getSymbolAtLocation(candidate.name)
    }
  }

  return undefined
}

function getPropertyName(name: ts.PropertyName): string | undefined {
  if (
    ts.isIdentifier(name) ||
    ts.isPrivateIdentifier(name) ||
    ts.isStringLiteral(name) ||
    ts.isNumericLiteral(name)
  ) {
    return name.text
  }

  return undefined
}

function inspectLocalHelper(helperSymbol: ts.Symbol, context: BoundaryInspectionContext): void {
  if (context.visitedHelpers.has(helperSymbol)) {
    return
  }
  context.visitedHelpers.add(helperSymbol)

  const helper = context.localHelpers.get(helperSymbol)

  if (!helper?.body) {
    return
  }

  const helperName = helperSymbol.getName()

  for (const parameter of helper.parameters) {
    if (
      parameter.type?.getText(context.sourceFile).includes("AgentsServiceDependencies") === true
    ) {
      context.addViolation(
        `local lifecycle helper "${helperName}" must not accept AgentsServiceDependencies`
      )
    }
    if (ts.isIdentifier(parameter.name) && isForbiddenExternalCapabilityName(parameter.name.text)) {
      context.addViolation(
        `local lifecycle helper "${helperName}" must not accept external capability "${parameter.name.text}"`
      )
    }
  }

  inspectBoundaryBody(helper.body, context)
}

type BoundaryInspectionContext = {
  readonly addViolation: (message: string) => void
  readonly capabilityAliasBindings: ReadonlySet<ts.Symbol>
  readonly checker: ts.TypeChecker
  readonly dependenciesSymbol: ts.Symbol
  readonly forbiddenExternalHelperBindings: ReadonlySet<ts.Symbol>
  readonly localHelpers: ReadonlyMap<ts.Symbol, FunctionWithBody>
  readonly rawOperationBindings: ReadonlyMap<ts.Symbol, string>
  readonly rootRepositoryBindings: ReadonlySet<ts.Symbol>
  readonly runtimeAliasBindings: ReadonlySet<ts.Symbol>
  readonly sourceFile: ts.SourceFile
  readonly transactionRepositoryAliases: ReadonlySet<ts.Symbol>
  readonly visitedHelpers: Set<ts.Symbol>
}

function collectLocalHelpers(
  sourceFile: ts.SourceFile,
  checker: ts.TypeChecker
): Map<ts.Symbol, FunctionWithBody> {
  const helpers = new Map<ts.Symbol, FunctionWithBody>()
  const aliasDeclarations: ts.VariableDeclaration[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isFunctionDeclaration(node) && node.name && node.body) {
      const symbol = checker.getSymbolAtLocation(node.name)

      if (symbol) {
        helpers.set(symbol, node)
      }
    } else if (
      (ts.isMethodDeclaration(node) ||
        ts.isGetAccessorDeclaration(node) ||
        ts.isSetAccessorDeclaration(node)) &&
      node.body
    ) {
      const symbol = checker.getSymbolAtLocation(node.name)

      if (symbol) {
        helpers.set(symbol, node)
      }
    } else if (ts.isPropertyAssignment(node)) {
      const implementation = findFunctionImplementation(node.initializer)
      const symbol = implementation ? checker.getSymbolAtLocation(node.name) : undefined

      if (symbol && implementation) {
        helpers.set(symbol, implementation)
      }
    } else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const symbol = checker.getSymbolAtLocation(node.name)
      const implementation = findFunctionImplementation(node.initializer)

      if (symbol && implementation) {
        helpers.set(symbol, implementation)
      } else if (symbol) {
        aliasDeclarations.push(node)
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  let changed = true

  while (changed) {
    changed = false

    for (const declaration of aliasDeclarations) {
      if (!ts.isIdentifier(declaration.name) || !declaration.initializer) {
        continue
      }

      const aliasSymbol = checker.getSymbolAtLocation(declaration.name)
      const target = unwrapExpression(declaration.initializer)
      const targetSymbol = ts.isIdentifier(target) ? checker.getSymbolAtLocation(target) : undefined
      const implementation = targetSymbol ? helpers.get(targetSymbol) : undefined

      if (aliasSymbol && implementation && !helpers.has(aliasSymbol)) {
        helpers.set(aliasSymbol, implementation)
        changed = true
      }
    }
  }

  return helpers
}

function findFunctionImplementation(expression: ts.Expression): FunctionWithBody | undefined {
  if (ts.isArrowFunction(expression) || ts.isFunctionExpression(expression)) {
    return expression
  }

  if (!ts.isCallExpression(expression)) {
    return undefined
  }

  for (const argument of expression.arguments) {
    if (ts.isArrowFunction(argument) || ts.isFunctionExpression(argument)) {
      return argument
    }
  }

  return findFunctionImplementation(expression.expression)
}

function collectRootRepositoryBindings(
  sourceFile: ts.SourceFile,
  checker: ts.TypeChecker,
  localHelpers: ReadonlyMap<ts.Symbol, FunctionWithBody>
): Set<ts.Symbol> {
  const rootRepositoryHelpers = collectRootRepositoryReturningHelpers(localHelpers, checker)

  return collectPropagatedBindings(
    sourceFile,
    checker,
    new Set(),
    (declaration) => {
      return (
        collectBindingIdentifiers(declaration.name).some((identifier) =>
          isRootRepositoryName(identifier.text)
        ) ||
        Boolean(
          declaration.initializer &&
          (containsRepositoryResolution(declaration.initializer) ||
            expressionCallsAnyHelper(declaration.initializer, rootRepositoryHelpers, checker))
        )
      )
    },
    localHelpers
  )
}

function collectRootRepositoryReturningHelpers(
  localHelpers: ReadonlyMap<ts.Symbol, FunctionWithBody>,
  checker: ts.TypeChecker
): Set<ts.Symbol> {
  const rootRepositoryHelpers = new Set<ts.Symbol>()
  let changed = true

  while (changed) {
    changed = false

    for (const [symbol, helper] of localHelpers) {
      if (
        rootRepositoryHelpers.has(symbol) ||
        !collectOwnReturnExpressions(helper).some(
          (expression) =>
            containsRepositoryResolution(expression) ||
            expressionCallsAnyHelper(expression, rootRepositoryHelpers, checker)
        )
      ) {
        continue
      }

      rootRepositoryHelpers.add(symbol)
      changed = true
    }
  }

  return rootRepositoryHelpers
}

function containsRepositoryResolution(node: ts.Node): boolean {
  let found = false
  const visit = (candidate: ts.Node): void => {
    if (
      (ts.isPropertyAccessExpression(candidate) || ts.isElementAccessExpression(candidate)) &&
      getStaticMemberName(candidate) === "resolveRepositoryEffect"
    ) {
      found = true
      return
    }

    ts.forEachChild(candidate, visit)
  }

  visit(node)
  return found
}

function isRootRepositoryName(name: string): boolean {
  return (
    /^root.*repository$/i.test(name) ||
    /^outside.*repository$/i.test(name) ||
    /^repositoryOutside/i.test(name)
  )
}

function collectRuntimeAliasBindings(
  sourceFile: ts.SourceFile,
  checker: ts.TypeChecker,
  localHelpers: ReadonlyMap<ts.Symbol, FunctionWithBody>
): Set<ts.Symbol> {
  return collectPropagatedBindings(
    sourceFile,
    checker,
    new Set(),
    (declaration) =>
      Boolean(
        declaration.initializer && expressionCarriesRuntimeGlobal(declaration.initializer, checker)
      ),
    localHelpers
  )
}

function collectForbiddenExternalHelperBindings(
  sourceFile: ts.SourceFile,
  checker: ts.TypeChecker,
  localHelpers: ReadonlyMap<ts.Symbol, FunctionWithBody>
): Set<ts.Symbol> {
  const importedHelperBindings = new Set<ts.Symbol>()

  for (const statement of sourceFile.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !statement.importClause?.namedBindings ||
      !ts.isNamedImports(statement.importClause.namedBindings)
    ) {
      continue
    }

    for (const element of statement.importClause.namedBindings.elements) {
      const importedName = element.propertyName?.text ?? element.name.text

      if (!forbiddenExternalHelperNames.has(importedName)) {
        continue
      }

      const symbol = checker.getSymbolAtLocation(element.name)

      if (symbol) {
        importedHelperBindings.add(symbol)
      }
    }
  }

  return collectPropagatedBindings(
    sourceFile,
    checker,
    importedHelperBindings,
    undefined,
    localHelpers
  )
}

function collectPropagatedBindings(
  root: ts.Node,
  checker: ts.TypeChecker,
  initialBindings: ReadonlySet<ts.Symbol>,
  isSeedDeclaration: (declaration: ts.VariableDeclaration) => boolean = () => false,
  localHelpers: ReadonlyMap<ts.Symbol, FunctionWithBody> = new Map()
): Set<ts.Symbol> {
  const bindings = new Set(initialBindings)

  const addBindingName = (name: ts.BindingName): void => {
    for (const identifier of collectBindingIdentifiers(name)) {
      const symbol = checker.getSymbolAtLocation(identifier)

      if (symbol && !bindings.has(symbol)) {
        bindings.add(symbol)
      }
    }
  }

  const visit = (node: ts.Node): void => {
    if (
      ts.isVariableDeclaration(node) &&
      (isSeedDeclaration(node) ||
        Boolean(
          node.initializer &&
          expressionCarriesBinding(node.initializer, bindings, checker, localHelpers)
        ))
    ) {
      addBindingName(node.name)
    } else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      expressionCarriesBinding(node.right, bindings, checker, localHelpers)
    ) {
      if (ts.isIdentifier(node.left)) {
        addBindingName(node.left)
      } else if (
        ts.isPropertyAccessExpression(node.left) ||
        ts.isElementAccessExpression(node.left)
      ) {
        for (const identifier of collectAssignmentOwnerIdentifiers(node.left.expression)) {
          const symbol = checker.getSymbolAtLocation(identifier)

          if (symbol && !bindings.has(symbol)) {
            bindings.add(symbol)
          }
        }
      } else if (
        ts.isArrayLiteralExpression(node.left) ||
        ts.isObjectLiteralExpression(node.left)
      ) {
        for (const identifier of collectAssignmentTargetIdentifiers(node.left)) {
          const symbol = checker.getSymbolAtLocation(identifier)

          if (symbol && !bindings.has(symbol)) {
            bindings.add(symbol)
          }
        }
      }
    }

    ts.forEachChild(node, visit)
  }

  let previousBindingCount: number

  do {
    previousBindingCount = bindings.size
    visit(root)
  } while (bindings.size > previousBindingCount)

  return bindings
}

function collectAssignmentOwnerIdentifiers(expression: ts.Expression): ts.Identifier[] {
  const unwrapped = unwrapExpression(expression)

  if (ts.isIdentifier(unwrapped)) {
    return [unwrapped]
  }

  if (ts.isPropertyAccessExpression(unwrapped) || ts.isElementAccessExpression(unwrapped)) {
    return collectAssignmentOwnerIdentifiers(unwrapped.expression)
  }

  return []
}

function expressionCarriesBinding(
  expression: ts.Expression,
  bindings: ReadonlySet<ts.Symbol>,
  checker: ts.TypeChecker,
  localHelpers: ReadonlyMap<ts.Symbol, FunctionWithBody> = new Map(),
  visitedHelpers: ReadonlySet<ts.Symbol> = new Set()
): boolean {
  let carriesBinding = false

  const visit = (node: ts.Node): void => {
    if (carriesBinding) {
      return
    }

    if (ts.isIdentifier(node)) {
      const symbol = checker.getSymbolAtLocation(node)

      if (symbol && bindings.has(symbol)) {
        carriesBinding = true
      }
      return
    }

    if (ts.isCallExpression(node)) {
      if (
        getStaticMemberName(node.expression) === "bind" &&
        expressionCarriesBinding(node.expression, bindings, checker, localHelpers, visitedHelpers)
      ) {
        carriesBinding = true
      }

      const helperSymbol = getCallableSymbol(node.expression, checker)
      const helper = helperSymbol ? localHelpers.get(helperSymbol) : undefined

      if (
        helperSymbol &&
        helper &&
        !visitedHelpers.has(helperSymbol) &&
        helperReturnsBinding({
          arguments: node.arguments,
          bindings,
          checker,
          helper,
          helperSymbol,
          localHelpers,
          visitedHelpers,
        })
      ) {
        carriesBinding = true
      }
      return
    }

    if (ts.isNewExpression(node)) {
      if (
        node.arguments?.some((argument) =>
          expressionCarriesBinding(argument, bindings, checker, localHelpers, visitedHelpers)
        ) === true
      ) {
        carriesBinding = true
      }
      return
    }

    ts.forEachChild(node, visit)
  }

  visit(expression)
  return carriesBinding
}

function helperReturnsBinding(input: {
  readonly arguments: readonly ts.Expression[]
  readonly bindings: ReadonlySet<ts.Symbol>
  readonly checker: ts.TypeChecker
  readonly helper: FunctionWithBody
  readonly helperSymbol: ts.Symbol
  readonly localHelpers: ReadonlyMap<ts.Symbol, FunctionWithBody>
  readonly visitedHelpers: ReadonlySet<ts.Symbol>
}): boolean {
  const parameterBindings = new Set<ts.Symbol>()

  for (const [index, parameter] of input.helper.parameters.entries()) {
    const argument = input.arguments[index]

    if (
      !argument ||
      !expressionCarriesBinding(
        argument,
        input.bindings,
        input.checker,
        input.localHelpers,
        input.visitedHelpers
      )
    ) {
      continue
    }

    for (const identifier of collectBindingIdentifiers(parameter.name)) {
      const symbol = input.checker.getSymbolAtLocation(identifier)

      if (symbol) {
        parameterBindings.add(symbol)
      }
    }
  }

  const nextVisited = new Set(input.visitedHelpers)
  nextVisited.add(input.helperSymbol)
  const returnBindings = new Set(input.bindings)

  for (const parameterBinding of parameterBindings) {
    returnBindings.add(parameterBinding)
  }

  return collectOwnReturnExpressions(input.helper).some((expression) =>
    expressionCarriesBinding(
      expression,
      returnBindings,
      input.checker,
      input.localHelpers,
      nextVisited
    )
  )
}

function getCallableSymbol(
  expression: ts.LeftHandSideExpression,
  checker: ts.TypeChecker
): ts.Symbol | undefined {
  const unwrapped = unwrapExpression(expression)

  if (ts.isIdentifier(unwrapped)) {
    return checker.getSymbolAtLocation(unwrapped)
  }

  if (ts.isPropertyAccessExpression(unwrapped)) {
    return checker.getSymbolAtLocation(unwrapped.name)
  }

  if (ts.isElementAccessExpression(unwrapped)) {
    return checker.getSymbolAtLocation(unwrapped.argumentExpression)
  }

  return undefined
}

function collectOwnReturnExpressions(helper: FunctionWithBody): ts.Expression[] {
  if (!helper.body) {
    return []
  }

  if (!ts.isBlock(helper.body)) {
    return [helper.body]
  }

  const expressions: ts.Expression[] = []
  const visit = (node: ts.Node): void => {
    if (node !== helper.body && isFunctionWithParameters(node)) {
      return
    }

    if (ts.isReturnStatement(node) && node.expression) {
      expressions.push(node.expression)
      return
    }

    ts.forEachChild(node, visit)
  }

  visit(helper.body)
  return expressions
}

function expressionCallsAnyHelper(
  expression: ts.Expression,
  helperSymbols: ReadonlySet<ts.Symbol>,
  checker: ts.TypeChecker
): boolean {
  let callsHelper = false
  const visit = (node: ts.Node): void => {
    if (callsHelper) {
      return
    }

    if (ts.isCallExpression(node)) {
      const symbol = getCallableSymbol(node.expression, checker)

      if (symbol && helperSymbols.has(symbol)) {
        callsHelper = true
        return
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(expression)
  return callsHelper
}

function expressionCarriesRuntimeGlobal(
  expression: ts.Expression,
  checker: ts.TypeChecker
): boolean {
  let carriesRuntimeGlobal = false

  const visit = (node: ts.Node): void => {
    if (carriesRuntimeGlobal) {
      return
    }

    if (
      ts.isIdentifier(node) &&
      forbiddenRuntimeGlobalNames.has(node.text) &&
      checker.getSymbolAtLocation(node) === undefined
    ) {
      carriesRuntimeGlobal = true
      return
    }

    if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
      if (
        ts.isCallExpression(node) &&
        getStaticMemberName(node.expression) === "bind" &&
        expressionCarriesRuntimeGlobal(node.expression, checker)
      ) {
        carriesRuntimeGlobal = true
      }
      return
    }

    ts.forEachChild(node, visit)
  }

  visit(expression)
  return carriesRuntimeGlobal
}

function collectRawOperationBindings(
  lifecycleCall: ts.CallExpression,
  checker: ts.TypeChecker,
  localHelpers: ReadonlyMap<ts.Symbol, FunctionWithBody>
): Map<ts.Symbol, string> {
  for (let current = lifecycleCall.parent; !ts.isSourceFile(current); current = current.parent) {
    if (!isFunctionWithParameters(current)) {
      continue
    }

    const bindings = new Map<ts.Symbol, string>()

    for (const parameter of current.parameters) {
      for (const identifier of collectBindingIdentifiers(parameter.name)) {
        if (identifier.text !== "context" && identifier.text !== "input") {
          continue
        }

        const symbol = checker.getSymbolAtLocation(identifier)

        if (symbol) {
          bindings.set(symbol, identifier.text)
        }
      }
    }

    if (bindings.size > 0) {
      return collectRawOperationAliasBindings(current, checker, bindings, localHelpers)
    }
  }

  return new Map()
}

function collectRawOperationAliasBindings(
  operation: ts.Node,
  checker: ts.TypeChecker,
  initialBindings: ReadonlyMap<ts.Symbol, string>,
  localHelpers: ReadonlyMap<ts.Symbol, FunctionWithBody>
): Map<ts.Symbol, string> {
  const bindings = new Map(initialBindings)

  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const rawBinding = getDirectRawBinding(node.initializer, bindings, checker, localHelpers)
      const symbol = checker.getSymbolAtLocation(node.name)

      if (rawBinding !== undefined && rawBinding.length > 0 && symbol && !bindings.has(symbol)) {
        bindings.set(symbol, rawBinding)
      }
    } else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isIdentifier(node.left)
    ) {
      const rawBinding = getDirectRawBinding(node.right, bindings, checker, localHelpers)
      const symbol = checker.getSymbolAtLocation(node.left)

      if (rawBinding !== undefined && rawBinding.length > 0 && symbol && !bindings.has(symbol)) {
        bindings.set(symbol, rawBinding)
      }
    }

    ts.forEachChild(node, visit)
  }

  let previousBindingCount: number

  do {
    previousBindingCount = bindings.size
    visit(operation)
  } while (bindings.size > previousBindingCount)

  return bindings
}

function getDirectRawBinding(
  expression: ts.Expression,
  bindings: ReadonlyMap<ts.Symbol, string>,
  checker: ts.TypeChecker,
  localHelpers: ReadonlyMap<ts.Symbol, FunctionWithBody>,
  visitedHelpers: ReadonlySet<ts.Symbol> = new Set()
): string | undefined {
  const unwrapped = unwrapExpression(expression)

  if (ts.isIdentifier(unwrapped)) {
    const symbol = checker.getSymbolAtLocation(unwrapped)
    return symbol ? bindings.get(symbol) : undefined
  }

  if (ts.isConditionalExpression(unwrapped)) {
    return (
      getDirectRawBinding(unwrapped.whenTrue, bindings, checker, localHelpers, visitedHelpers) ??
      getDirectRawBinding(unwrapped.whenFalse, bindings, checker, localHelpers, visitedHelpers)
    )
  }

  if (
    ts.isBinaryExpression(unwrapped) &&
    (unwrapped.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
      unwrapped.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
      unwrapped.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)
  ) {
    return (
      getDirectRawBinding(unwrapped.left, bindings, checker, localHelpers, visitedHelpers) ??
      getDirectRawBinding(unwrapped.right, bindings, checker, localHelpers, visitedHelpers)
    )
  }

  if (ts.isCallExpression(unwrapped)) {
    const helperSymbol = getCallableSymbol(unwrapped.expression, checker)
    const helper = helperSymbol ? localHelpers.get(helperSymbol) : undefined

    if (!helperSymbol || !helper || visitedHelpers.has(helperSymbol)) {
      return undefined
    }

    const helperBindings = new Map(bindings)

    for (const [index, parameter] of helper.parameters.entries()) {
      const argument = unwrapped.arguments[index]

      if (!argument) {
        continue
      }

      const argumentBinding = getDirectRawBinding(
        argument,
        bindings,
        checker,
        localHelpers,
        visitedHelpers
      )

      if (argumentBinding === undefined || argumentBinding.length === 0) {
        continue
      }

      for (const identifier of collectBindingIdentifiers(parameter.name)) {
        const symbol = checker.getSymbolAtLocation(identifier)

        if (symbol) {
          helperBindings.set(symbol, argumentBinding)
        }
      }
    }

    const nextVisited = new Set(visitedHelpers)
    nextVisited.add(helperSymbol)

    for (const returnExpression of collectOwnReturnExpressions(helper)) {
      const returnBinding = getDirectRawBinding(
        returnExpression,
        helperBindings,
        checker,
        localHelpers,
        nextVisited
      )

      if (returnBinding !== undefined && returnBinding.length > 0) {
        return returnBinding
      }
    }
  }

  return undefined
}

function isFunctionWithParameters(
  node: ts.Node
): node is
  | ts.ArrowFunction
  | ts.ConstructorDeclaration
  | ts.FunctionDeclaration
  | ts.FunctionExpression
  | ts.GetAccessorDeclaration
  | ts.MethodDeclaration
  | ts.SetAccessorDeclaration {
  return (
    ts.isArrowFunction(node) ||
    ts.isConstructorDeclaration(node) ||
    ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) ||
    ts.isGetAccessorDeclaration(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isSetAccessorDeclaration(node)
  )
}

function collectBindingIdentifiers(name: ts.BindingName): ts.Identifier[] {
  if (ts.isIdentifier(name)) {
    return [name]
  }

  return name.elements.flatMap((element) =>
    ts.isOmittedExpression(element) ? [] : collectBindingIdentifiers(element.name)
  )
}

function collectAssignmentTargetIdentifiers(
  target: ts.ArrayLiteralExpression | ts.ObjectLiteralExpression
): ts.Identifier[] {
  const identifiers: ts.Identifier[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node)) {
      identifiers.push(node)
      return
    }

    ts.forEachChild(node, visit)
  }

  visit(target)
  return identifiers
}

function unwrapExpression(expression: ts.Expression): ts.Expression {
  if (
    ts.isAsExpression(expression) ||
    ts.isNonNullExpression(expression) ||
    ts.isParenthesizedExpression(expression) ||
    ts.isSatisfiesExpression(expression) ||
    ts.isTypeAssertionExpression(expression)
  ) {
    return unwrapExpression(expression.expression)
  }

  return expression
}

type ProductionSourceEntry = {
  readonly relativePath: string
  readonly source: string
}

function collectProductionSourceEntries(
  rootDirectory: string,
  relativeDirectory = ""
): ProductionSourceEntry[] {
  const directory = relativeDirectory ? join(rootDirectory, relativeDirectory) : rootDirectory

  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const relativePath = relativeDirectory ? `${relativeDirectory}/${entry.name}` : entry.name

    if (entry.isDirectory()) {
      return collectProductionSourceEntries(rootDirectory, relativePath)
    }

    if (!entry.isFile() || !entry.name.endsWith(".ts") || entry.name.endsWith(".test.ts")) {
      return []
    }

    return [
      {
        relativePath,
        source: readFileSync(join(rootDirectory, relativePath), "utf8"),
      },
    ]
  })
}

function collectUnregisteredLifecycleHostViolations(
  sources: readonly ProductionSourceEntry[]
): string[] {
  const registeredPaths = new Set(
    lifecycleHostContracts.map((contract) => `service/${contract.relativePath}`)
  )
  const violations: string[] = []

  for (const entry of sources) {
    if (
      registeredPaths.has(entry.relativePath) ||
      lifecycleInfrastructurePaths.has(entry.relativePath)
    ) {
      continue
    }

    if (containsLifecycleAccessorReference(entry.relativePath, entry.source)) {
      violations.push(
        `${entry.relativePath}: unregistered lifecycle host references ${lifecycleAccessor}`
      )
    }
  }

  return violations.sort()
}

function containsLifecycleAccessorReference(relativePath: string, source: string): boolean {
  const { checker, sourceFile } = createSourceAnalysis(relativePath, source)
  let found = false
  const visit = (node: ts.Node): void => {
    if (found) {
      return
    }

    if (ts.isIdentifier(node) && node.text === lifecycleAccessor) {
      found = true
      return
    }

    if (
      ts.isElementAccessExpression(node) &&
      evaluateStaticString(node.argumentExpression, checker) === lifecycleAccessor
    ) {
      found = true
      return
    }

    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === "Reflect" &&
      node.expression.name.text === "get" &&
      node.arguments[1] &&
      evaluateStaticString(node.arguments[1], checker) === lifecycleAccessor
    ) {
      found = true
      return
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return found
}

function isForbiddenExternalCapabilityName(name: string): boolean {
  return (
    forbiddenCapabilityNames.has(name) ||
    /^(?:ai|artifact|chat|document|email|evidence|model|payment|provider|queue|storage|stripe|tool|webhook|workflow)(?:Adapter|Client|Gateway|Port|Provider|Reader|Registry|Runtime|Service|Validator)$/i.test(
      name
    )
  )
}
