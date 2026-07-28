import { readdirSync, readFileSync, statSync } from "node:fs"
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

import ts from "typescript"
import { describe, expect, it } from "vitest"

const transactionDirectory = dirname(fileURLToPath(import.meta.url))
const serviceDirectory = dirname(transactionDirectory)
const allowedExternalTransactionImports = new Set([
  resolve(transactionDirectory, "../../errors.js"),
  resolve(transactionDirectory, "../../repository/drizzle.js"),
  resolve(transactionDirectory, "../../repository/types.js"),
])
const allowedLocalTransactionImports = new Set([
  "database.js",
  "direct.js",
  "factory.js",
  "types.js",
])
const allowedRuntimeTransactionImports = new Set(["@repo/audit", "@repo/db/transaction", "effect"])
const lifecycleTransactionAccessor = "runLifecycleTransactionEffect"
const typescriptSourceExtension = /\.(?:cts|mts|ts|tsx)$/
const typescriptTestSource = /(?:^|\.)(?:spec|test)(?:\.d)?\.(?:cts|mts|ts|tsx)$/
const typescriptOrJavaScriptTestTarget =
  /(?:^|\.)(?:spec|test)(?:(?:\.d)?\.(?:cjs|cts|js|jsx|mjs|mts|ts|tsx))?$/
const commonLifecycleHostImports = [
  "effect",
  "../access.js",
  "../audit/index.js",
  "./context.js",
  "./dependencies.js",
  "./types.js",
] as const
const allowedDependencyCallPaths = new Set([
  "createAttachmentId",
  "createChatId",
  "createCitationId",
  "createMessageId",
  "createParticipantId",
  "createStreamId",
  "executionLinks.validateEffect",
  "linkedResources.validateAttachmentEffect",
  "linkedResources.validateCitationEffect",
  "now",
  "resolveRepositoryEffect",
  lifecycleTransactionAccessor,
])
const effectDependencyCallPaths = new Set([
  "executionLinks.validateEffect",
  "linkedResources.validateAttachmentEffect",
  "linkedResources.validateCitationEffect",
  "resolveRepositoryEffect",
  lifecycleTransactionAccessor,
])
const allowedLifecycleInfrastructurePaths = new Set([
  "dependencies.ts",
  "transactions/factory.ts",
  "transactions/types.ts",
  "types.ts",
])
const allowedCallbackAuditRecorders = new Set([
  "recordChatArchivedAuditEffect",
  "recordChatCreatedAuditEffect",
  "recordChatStreamAuditEffect",
  "recordMessageCitationRecordedAuditEffect",
  "recordMessagePostedAuditEffect",
  "recordParticipantAddedAuditEffect",
])
const allowedCallbackContextHelpers = new Set([
  "ensureChatActiveEffect",
  "ensureChatInContextEffect",
  "failInvalidStreamTransitionEffect",
  "getChatMessageRecordEffect",
  "getChatRecordEffect",
  "getChatStreamRecordEffect",
  "resolveWorkspaceIdEffect",
  "validateMessagePartIndexEffect",
  "validateStreamResponseMessageEffect",
])
const repositoryFirstCallbackHelpers = new Set([
  "failInvalidStreamTransitionEffect",
  "getChatMessageRecordEffect",
  "getChatRecordEffect",
  "getChatStreamRecordEffect",
])
const lifecycleRunnerSymbols = new Set([
  "createChatLifecycleTransactionRunner",
  "createDatabaseChatLifecycleTransactionRunner",
  "createDirectChatLifecycleTransactionRunner",
])
const callbackConstructorOwners = new Map([["ChatNotFoundError", "../errors.js"]])

type LifecycleHostContract = {
  readonly allowedCallbackConstructors: ReadonlySet<string>
  readonly allowedImports: ReadonlySet<string>
  readonly allowedRepositoryMethods: ReadonlySet<string>
  readonly citationOperationName?: string
  readonly expectedFactoryName: string
  readonly expectedLifecycleCalls: number
  readonly relativePath: string
}

const lifecycleHostContracts: readonly LifecycleHostContract[] = [
  {
    allowedCallbackConstructors: new Set(["ChatNotFoundError"]),
    allowedImports: new Set([...commonLifecycleHostImports, "../errors.js"]),
    allowedRepositoryMethods: new Set(["archiveChatEffect", "createChatEffect"]),
    expectedFactoryName: "createChatOperations",
    expectedLifecycleCalls: 2,
    relativePath: "chats.ts",
  },
  {
    allowedCallbackConstructors: new Set(),
    allowedImports: new Set(commonLifecycleHostImports),
    allowedRepositoryMethods: new Set(["postChatMessageEffect"]),
    expectedFactoryName: "createMessageOperations",
    expectedLifecycleCalls: 1,
    relativePath: "messages.ts",
  },
  {
    allowedCallbackConstructors: new Set(),
    allowedImports: new Set(commonLifecycleHostImports),
    allowedRepositoryMethods: new Set(["addChatParticipantEffect"]),
    expectedFactoryName: "createParticipantOperations",
    expectedLifecycleCalls: 1,
    relativePath: "participants.ts",
  },
  {
    allowedCallbackConstructors: new Set(),
    allowedImports: new Set(commonLifecycleHostImports),
    allowedRepositoryMethods: new Set(["recordChatMessageCitationEffect"]),
    citationOperationName: "recordChatMessageCitationEffect",
    expectedFactoryName: "createResourceOperations",
    expectedLifecycleCalls: 1,
    relativePath: "resources.ts",
  },
  {
    allowedCallbackConstructors: new Set(),
    allowedImports: new Set(commonLifecycleHostImports),
    allowedRepositoryMethods: new Set([
      "cancelChatStreamEffect",
      "completeChatStreamEffect",
      "failChatStreamEffect",
      "startChatStreamEffect",
    ]),
    expectedFactoryName: "createStreamOperations",
    expectedLifecycleCalls: 4,
    relativePath: "streams.ts",
  },
]
const exactFixtureLifecycleCall = `
  yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
    Effect.gen(function* () {
      return yield* repository.createChatEffect({ id: "chat_1" })
    })
  )
`
const exactFixtureCitationLifecycleCall = `
  yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
    Effect.gen(function* () {
      return yield* repository.recordChatMessageCitationEffect({ id: "citation_1" })
    })
  )
`

describe("chat service transaction import boundary", () => {
  it("keeps only transaction-owned persistence and runtime seams inside transaction runners", () => {
    const violations = collectTransactionBoundaryViolations(transactionDirectory)

    expect(violations.forbiddenImports).toEqual([])
    expect(violations.forbiddenCommonJsRequires).toEqual([])
  })

  it("keeps lifecycle hosts on the constrained transaction shape", () => {
    expect(collectLifecycleHostContractViolations(serviceDirectory)).toEqual([])
  })

  it("collects static, type, dynamic, re-export, and CommonJS module loads", () => {
    const source = `
      import storage = require("@repo/storage")
      export * from "@repo/queues"
      type Evidence = import("@repo/evidence").EvidenceService
      void import("@repo/documents")
      void require("@repo/email")
      void module.require("@repo/payments")
    `

    expect(collectImportSpecifiers(source)).toEqual([
      "@repo/storage",
      "@repo/queues",
      "@repo/evidence",
      "@repo/documents",
      "@repo/email",
      "@repo/payments",
    ])
    expect(collectForbiddenCommonJsRequireUses(source)).toEqual(["require"])
  })

  it("fails closed on unresolved runtime module loads", () => {
    expect(
      collectImportSpecifiers(
        "void import(target)\nvoid require(resolveTarget())\nvoid import(`./${target}.js`)"
      )
    ).toEqual([
      "<unresolved dynamic import: identifier expression>",
      "<unresolved require: call expression>",
      "<unresolved dynamic import: template expression>",
    ])
  })

  it("accepts plain clock and id results plus the exact lifecycle callback", () => {
    expect(
      inspectTestLifecycleHost(`
        const createdAt = dependencies.now()
        const chatId = dependencies.createChatId()
        void createdAt
        void chatId
        ${exactFixtureLifecycleCall}
      `)
    ).toEqual([])
  })

  it.each([
    [
      "aliased accessor",
      `const run = dependencies.runLifecycleTransactionEffect
       void run
       ${exactFixtureLifecycleCall}`,
    ],
    [
      "destructured accessor",
      `const { runLifecycleTransactionEffect: run } = dependencies
       void run
       ${exactFixtureLifecycleCall}`,
    ],
    [
      "parenthesized accessor",
      `void (dependencies.now)()
       ${exactFixtureLifecycleCall}`,
    ],
    [
      "computed accessor",
      `const method = "now"
       void dependencies[method]()
       ${exactFixtureLifecycleCall}`,
    ],
    [
      "asserted accessor",
      `void (dependencies.now as () => Date)()
       ${exactFixtureLifecycleCall}`,
    ],
    [
      "non-null accessor",
      `void dependencies.now!()
       ${exactFixtureLifecycleCall}`,
    ],
    [
      "satisfies-wrapped accessor",
      `void (dependencies.now satisfies () => Date)()
       ${exactFixtureLifecycleCall}`,
    ],
    [
      "optional accessor call",
      `void dependencies.now?.()
       ${exactFixtureLifecycleCall}`,
    ],
    [
      "object bag",
      `const bag = { now: dependencies.now }
       void bag
       ${exactFixtureLifecycleCall}`,
    ],
    [
      "array bag",
      `const bag = [dependencies.now]
       void bag
       ${exactFixtureLifecycleCall}`,
    ],
    [
      "dependency passed to a helper",
      `consume(dependencies.linkedResources.validateCitationEffect)
       ${exactFixtureLifecycleCall}`,
    ],
    [
      "bare dependencies value",
      `void dependencies
       ${exactFixtureLifecycleCall}`,
    ],
    [
      "non-call reference",
      `void dependencies.runLifecycleTransactionEffect
       ${exactFixtureLifecycleCall}`,
    ],
  ])("rejects the %s", (_name, body) => {
    expect(inspectTestLifecycleHost(body).join("\n")).toContain(
      "dependency values must be direct, unwrapped, non-optional calls to an approved path"
    )
  })

  it.each(["bind", "call", "apply"])("rejects lifecycle %s indirection", (method) => {
    expect(
      inspectTestLifecycleHost(`
        void dependencies.runLifecycleTransactionEffect.${method}(undefined, () => Effect.void)
        ${exactFixtureLifecycleCall}
      `).join("\n")
    ).toContain(
      "dependency values must be direct, unwrapped, non-optional calls to an approved path"
    )
  })

  it("rejects runtime dependency loading and an additional non-root lifecycle runner", () => {
    const violations = inspectTestLifecycleHost(
      `
        const other = createChatServiceDependencies({})
        yield* other.runLifecycleTransactionEffect(({ auditService, repository }) =>
          Effect.gen(function* () {
            return yield* repository.createChatEffect({})
          })
        )
        ${exactFixtureLifecycleCall}
      `,
      'import { createChatServiceDependencies } from "./dependencies.js"'
    ).join("\n")

    expect(violations).toContain(
      'expected exactly one type-only named ChatServiceDependencies import from "./dependencies.js" and no other load'
    )
    expect(violations).toContain(
      "lifecycle accessor may only occur in a recognized dependencies.runLifecycleTransactionEffect call"
    )
  })

  it("rejects cast-free arguments access to a hidden lifecycle runner", () => {
    const violations = inspectTestLifecycleHost(`
      void arguments[0].runLifecycleTransactionEffect
      ${exactFixtureLifecycleCall}
    `).join("\n")

    expect(violations).toContain("arguments value access is forbidden in lifecycle hosts")
    expect(violations).toContain(
      "lifecycle accessor may only occur in a recognized dependencies.runLifecycleTransactionEffect call"
    )
  })

  it("rejects a split computed lifecycle accessor beside the expected call", () => {
    expect(
      inspectTestLifecycleHost(`
        void other["runLifecycle" + "TransactionEffect"]
        ${exactFixtureLifecycleCall}
      `).join("\n")
    ).toContain(
      "lifecycle accessor may only occur in a recognized dependencies.runLifecycleTransactionEffect call"
    )
  })

  it.each([
    [
      "a retained validator Effect",
      `const pending = dependencies.linkedResources.validateCitationEffect({})
       yield* pending
       ${exactFixtureLifecycleCall}`,
      "linkedResources.validateCitationEffect must be yielded directly by a returned top-level Effect.fn operation",
    ],
    [
      "a nested Effect.fn wrapper",
      `const validate = Effect.fn("nested")(function* () {
         yield* dependencies.executionLinks.validateEffect({})
       })
       yield* validate()
       ${exactFixtureLifecycleCall}`,
      "executionLinks.validateEffect must be yielded directly by a returned top-level Effect.fn operation",
    ],
    [
      "an effect-producing dependency call passed to a helper",
      `yield* consume(dependencies.resolveRepositoryEffect())
       ${exactFixtureLifecycleCall}`,
      "resolveRepositoryEffect must be yielded directly by a returned top-level Effect.fn operation",
    ],
    [
      "an effect-producing dependency inside the callback",
      `yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
         Effect.gen(function* () {
           yield* dependencies.executionLinks.validateEffect({})
           return yield* repository.createChatEffect({})
         })
       )`,
      "executionLinks.validateEffect must be yielded directly by a returned top-level Effect.fn operation",
    ],
  ])("rejects %s", (_name, body, diagnostic) => {
    expect(inspectTestLifecycleHost(body).join("\n")).toContain(diagnostic)
  })

  it.each([
    [
      "non-inline callback",
      `const callback = ({ auditService, repository }: never) =>
         Effect.gen(function* () {
           return yield* repository.createChatEffect({})
         })
       yield* dependencies.runLifecycleTransactionEffect(callback)`,
    ],
    [
      "reordered bindings",
      `yield* dependencies.runLifecycleTransactionEffect(({ repository, auditService }) =>
         Effect.gen(function* () {
           return yield* repository.createChatEffect({})
         })
       )`,
    ],
    [
      "extra binding",
      `yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository, extra }) =>
         Effect.gen(function* () {
           void extra
           return yield* repository.createChatEffect({})
         })
       )`,
    ],
    [
      "block-bodied arrow",
      `yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) => {
         return Effect.gen(function* () {
           return yield* repository.createChatEffect({})
         })
       })`,
    ],
  ])("rejects the %s", (_name, body) => {
    expect(inspectTestLifecycleHost(body).join("\n")).toContain(
      "lifecycle callback must be exactly ({ auditService, repository }) => Effect.gen(function* () { ... })"
    )
  })

  it("rejects dependencies shadowed outside the registered factory parameter", () => {
    expect(
      inspectTestLifecycleHost(`
        const dependencies = { now: () => new Date() }
        void dependencies.now()
        ${exactFixtureLifecycleCall}
      `).join("\n")
    ).toContain("dependencies may only be bound by the createTestOperations host parameter")
  })

  it("rejects nested audit and repository shadow bindings", () => {
    expect(
      inspectTestLifecycleHost(`
        yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
          Effect.gen(function* () {
            const helper = (repository: unknown) => repository
            void helper
            return yield* repository.createChatEffect({})
          })
        )
      `).join("\n")
    ).toContain("lifecycle callback must not shadow auditService or repository")
  })

  it("rejects a pre-created lazy Effect inside the callback", () => {
    expect(
      inspectTestLifecycleHost(`
        yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
          Effect.gen(function* () {
            const pending = repository.createChatEffect({})
            return yield* pending
          })
        )
      `).join("\n")
    ).toContain("lifecycle callback calls must be yielded directly")
  })

  it("rejects a captured resolved root repository write", () => {
    expect(
      inspectTestLifecycleHost(`
        const rootRepository = yield* dependencies.resolveRepositoryEffect()
        yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
          Effect.gen(function* () {
            return yield* rootRepository.createChatEffect({})
          })
        )
      `).join("\n")
    ).toContain('lifecycle callback call "rootRepository.createChatEffect" is not approved')
  })

  it("requires lookup helpers to receive the callback repository", () => {
    expect(
      inspectTestLifecycleHost(
        `
          const rootRepository = yield* dependencies.resolveRepositoryEffect()
          yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
            Effect.gen(function* () {
              return yield* getChatRecordEffect(rootRepository, {})
            })
          )
        `,
        'import { getChatRecordEffect } from "./context.js"'
      ).join("\n")
    ).toContain("getChatRecordEffect must receive callback repository as its first argument")
  })

  it("requires audit recorders to receive the callback audit service", () => {
    expect(
      inspectTestLifecycleHost(
        `
          yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
            Effect.gen(function* () {
              return yield* recordChatCreatedAuditEffect(repository, {})
            })
          )
        `,
        'import { recordChatCreatedAuditEffect } from "../audit/index.js"'
      ).join("\n")
    ).toContain(
      "recordChatCreatedAuditEffect must receive callback auditService as its first argument"
    )
  })

  it.each([
    ["an object-bag validator", "validators.validate({})", "validators.validate"],
    ["a local helper", "localHelper()", "localHelper"],
    ["a provider helper", "provider.validate()", "provider.validate"],
    ["fetch", 'fetch("https://example.com")', "fetch"],
    [
      "flatten/pipe laundering",
      "repository.createChatEffect({}).pipe(Effect.flatten)",
      "repository.createChatEffect({}).pipe",
    ],
  ])("rejects %s inside the callback", (_name, call, diagnostic) => {
    expect(
      inspectTestLifecycleHost(`
        yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
          Effect.gen(function* () {
            return yield* ${call}
          })
        )
      `).join("\n")
    ).toContain(`lifecycle callback call "${diagnostic}" is not approved`)
  })

  it("rejects provider construction inside the lifecycle callback", () => {
    expect(
      inspectTestLifecycleHost(`
        yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
          Effect.gen(function* () {
            return yield* Effect.fail(new WebSocket("wss://example.com"))
          })
        )
      `).join("\n")
    ).toContain('lifecycle callback constructor "WebSocket" is not approved')
  })

  it("anchors citation validation before the direct lifecycle callback", () => {
    expect(
      inspectTestCitationHost(`
        yield* dependencies.linkedResources.validateCitationEffect({})
        ${exactFixtureCitationLifecycleCall}
      `)
    ).toEqual([])
  })

  it.each([
    [
      "local validation wrapper",
      `const validate = () => dependencies.linkedResources.validateCitationEffect({})
       yield* validate()
       ${exactFixtureCitationLifecycleCall}`,
      "citation validation must be called directly inside recordChatMessageCitationEffect",
    ],
    [
      "validation after the callback",
      `${exactFixtureCitationLifecycleCall}
       yield* dependencies.linkedResources.validateCitationEffect({})`,
      "citation validation must precede its lifecycle callback",
    ],
  ])("rejects citation %s", (_name, body, diagnostic) => {
    expect(inspectTestCitationHost(body).join("\n")).toContain(diagnostic)
  })

  it("rejects a relative helper that launders work into a lifecycle callback", () => {
    expect(
      inspectTestCitationHost(
        `
          yield* dependencies.linkedResources.validateCitationEffect({})
          yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
            Effect.gen(function* () {
              return yield* validateExternally()
            })
          )
        `,
        'import { validateExternally } from "./provider-helper.js"'
      )
    ).toContain('fixture.ts: unexpected lifecycle host import "./provider-helper.js"')
  })

  it("rejects unregistered non-test lifecycle hosts", () => {
    expect(
      inspectUnregisteredTestSource("void dependencies.runLifecycleTransactionEffect")
    ).toEqual(['unregistered lifecycle runner source "rogue.ts"'])
  })

  it.each([
    ["static import", 'import { runner } from "./transactions/factory.js"'],
    ["re-export", 'export { runner } from "./transactions/factory.js"'],
    ["dynamic import", 'void import("./transactions/factory.js")'],
    ["import equals", 'import runner = require("./transactions/factory.js")'],
    ["require", 'void require("./transactions/factory.js")'],
    ["module.require", 'void module.require("./transactions/factory.js")'],
  ])("rejects an unregistered transaction-module %s", (_name, source) => {
    expect(inspectUnregisteredTestSource(source)).toEqual([
      'unregistered lifecycle runner source "rogue.ts"',
    ])
  })

  it("rejects direct rogue runner construction and split computed access", () => {
    expect(
      inspectUnregisteredTestSource(`
        import { createChatLifecycleTransactionRunner } from "./transactions/factory.js"
        void createChatLifecycleTransactionRunner
        void other["runLifecycle" + "TransactionEffect"]
      `)
    ).toEqual(['unregistered lifecycle runner source "rogue.ts"'])
  })

  it("ignores comments and ordinary strings in unregistered service sources", () => {
    expect(
      inspectUnregisteredTestSource(
        `
          // runLifecycleTransactionEffect
          const description = "runLifecycleTransactionEffect"
          void description
        `,
        "ordinary.ts"
      )
    ).toEqual([])
  })
})

function createSourceFile(source: string, fileName = "transaction-source.ts"): ts.SourceFile {
  return ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  )
}

function isRequireLikeCallee(expression: ts.Expression): boolean {
  if (ts.isIdentifier(expression)) {
    return expression.text === "require"
  }
  if (
    ts.isPropertyAccessExpression(expression) &&
    ts.isIdentifier(expression.expression) &&
    expression.expression.text === "module"
  ) {
    return expression.name.text === "require"
  }

  return (
    ts.isElementAccessExpression(expression) &&
    ts.isIdentifier(expression.expression) &&
    expression.expression.text === "module" &&
    evaluateStaticString(expression.argumentExpression) === "require"
  )
}

function evaluateStaticString(expression: ts.Expression | undefined): string | undefined {
  if (
    expression &&
    (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression))
  ) {
    return expression.text
  }
  if (expression && ts.isParenthesizedExpression(expression)) {
    return evaluateStaticString(expression.expression)
  }
  if (
    expression &&
    ts.isBinaryExpression(expression) &&
    expression.operatorToken.kind === ts.SyntaxKind.PlusToken
  ) {
    const left = evaluateStaticString(expression.left)
    const right = evaluateStaticString(expression.right)

    return left !== undefined && right !== undefined ? left + right : undefined
  }

  return undefined
}

function collectImportSpecifiers(source: string, fileName = "transaction-source.ts"): string[] {
  const specifiers: string[] = []
  const sourceFile = createSourceFile(source, fileName)
  const addSpecifier = (node: ts.Node | undefined) => {
    if (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) {
      specifiers.push(node.text)
    }
  }
  const addRuntimeModuleSpecifier = (
    moduleLoad: "dynamic import" | "require",
    node: ts.Expression | undefined
  ) => {
    const specifier = evaluateStaticString(node)

    if (specifier !== undefined) {
      specifiers.push(specifier)
      return
    }

    specifiers.push(describeUnresolvedModuleLoad(moduleLoad, node))
  }
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      addSpecifier(node.moduleSpecifier)
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      addSpecifier(node.moduleReference.expression)
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      addRuntimeModuleSpecifier("dynamic import", node.arguments[0])
    } else if (ts.isCallExpression(node) && isRequireLikeCallee(node.expression)) {
      addRuntimeModuleSpecifier("require", node.arguments[0])
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      addSpecifier(node.argument.literal)
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return specifiers
}

function describeUnresolvedModuleLoad(
  moduleLoad: "dynamic import" | "require",
  node: ts.Expression | undefined
): string {
  const expression = !node
    ? "missing specifier"
    : ts.isIdentifier(node)
      ? "identifier expression"
      : ts.isTemplateExpression(node)
        ? "template expression"
        : ts.isCallExpression(node)
          ? "call expression"
          : "non-literal expression"

  return `<unresolved ${moduleLoad}: ${expression}>`
}

function collectForbiddenCommonJsRequireUses(
  source: string,
  fileName = "transaction-source.ts"
): string[] {
  const uses = new Set<string>()
  const sourceFile = createSourceFile(source, fileName)
  const visit = (node: ts.Node): void => {
    const elementName = ts.isElementAccessExpression(node) ? node.argumentExpression : undefined

    if (
      (ts.isIdentifier(node) && node.text === "require") ||
      (elementName &&
        (ts.isStringLiteral(elementName) || ts.isNoSubstitutionTemplateLiteral(elementName)) &&
        elementName.text === "require")
    ) {
      uses.add("require")
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return [...uses].sort()
}

function collectTransactionBoundaryViolations(rootDirectory: string): {
  readonly forbiddenCommonJsRequires: string[]
  readonly forbiddenImports: string[]
} {
  const transactionSources = collectTypeScriptSources(rootDirectory)
  const forbiddenImports = transactionSources
    .flatMap(({ filePath, relativePath, source }) =>
      collectImportSpecifiers(source, filePath)
        .filter((specifier) =>
          isForbiddenTransactionImport({
            filePath,
            rootDirectory,
            specifier,
          })
        )
        .map((specifier) => `${relativePath}: ${specifier}`)
    )
    .sort()
  const forbiddenCommonJsRequires = transactionSources
    .flatMap(({ filePath, relativePath, source }) =>
      collectForbiddenCommonJsRequireUses(source, filePath).map(
        (accessor) => `${relativePath}: ${accessor}`
      )
    )
    .sort()

  return {
    forbiddenCommonJsRequires,
    forbiddenImports,
  }
}

function collectLifecycleHostContractViolations(rootDirectory: string): string[] {
  const sources = collectTypeScriptSources(rootDirectory)
  const sourceByRelativePath = new Map(
    sources.map((source) => [source.relativePath, source.source])
  )
  const hostViolations = lifecycleHostContracts.flatMap((contract) => {
    const source = sourceByRelativePath.get(contract.relativePath)

    return source !== undefined && source.length > 0
      ? inspectLifecycleHostSource(source, contract)
      : [`${contract.relativePath}: missing lifecycle host source`]
  })

  return [...hostViolations, ...collectUnregisteredLifecycleHostViolations(sources)].sort()
}

function collectUnregisteredLifecycleHostViolations(
  sources: readonly TypeScriptSource[]
): string[] {
  const allowedPaths = new Set([
    ...allowedLifecycleInfrastructurePaths,
    ...lifecycleHostContracts.map((contract) => contract.relativePath),
  ])

  return sources
    .filter(({ filePath, relativePath, source }) => {
      if (allowedPaths.has(relativePath)) {
        return false
      }

      const sourceFile = createSourceFile(source, filePath)
      const hasLifecycleAccessor =
        collectSemanticNamedOccurrences(sourceFile, new Set([lifecycleTransactionAccessor]))
          .length > 0

      if (hasLifecycleAccessor || isTransactionImplementationSource(filePath)) {
        return hasLifecycleAccessor
      }

      return (
        collectImportSpecifiers(source, filePath).some((specifier) =>
          isTransactionModuleLoad(filePath, specifier)
        ) || collectSemanticNamedOccurrences(sourceFile, lifecycleRunnerSymbols).length > 0
      )
    })
    .map(({ relativePath }) => `unregistered lifecycle runner source "${relativePath}"`)
    .sort()
}

function collectSemanticNamedOccurrences(
  sourceFile: ts.SourceFile,
  names: ReadonlySet<string>
): ts.Node[] {
  const occurrences = new Set<ts.Node>()
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && names.has(node.text)) {
      occurrences.add(node)
    } else if (ts.isElementAccessExpression(node) || ts.isComputedPropertyName(node)) {
      const expression = ts.isElementAccessExpression(node)
        ? node.argumentExpression
        : node.expression
      const name = evaluateStaticString(expression)

      if (name !== undefined && name.length > 0 && names.has(name)) {
        occurrences.add(expression)
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return [...occurrences]
}

function isTransactionImplementationSource(filePath: string): boolean {
  const relativePath = relative(transactionDirectory, filePath)

  return relativePath !== ".." && !relativePath.startsWith(`..${sep}`) && !isAbsolute(relativePath)
}

function isTransactionModuleLoad(filePath: string, specifier: string): boolean {
  if (!specifier.startsWith(".")) {
    return false
  }

  const importedPath = resolve(dirname(filePath), specifier)
  const relativePath = relative(transactionDirectory, importedPath)

  return relativePath !== ".." && !relativePath.startsWith(`..${sep}`) && !isAbsolute(relativePath)
}

function inspectLifecycleHostSource(source: string, contract: LifecycleHostContract): string[] {
  const violations = new Set<string>()
  const sourceFile = createSourceFile(source, contract.relativePath)
  const addViolation = (message: string) => {
    violations.add(`${contract.relativePath}: ${message}`)
  }

  for (const specifier of collectImportSpecifiers(source, contract.relativePath)) {
    if (!contract.allowedImports.has(specifier)) {
      addViolation(`unexpected lifecycle host import "${specifier}"`)
    }
  }
  if (collectForbiddenCommonJsRequireUses(source, contract.relativePath).length > 0) {
    addViolation("CommonJS require is forbidden in lifecycle hosts")
  }
  inspectHostDependencyImport(sourceFile, addViolation)
  inspectForbiddenHostArguments(sourceFile, addViolation)

  const dependencyBindings = collectIdentifierBindings(sourceFile, "dependencies")
  const allowedBindings = dependencyBindings.filter((binding) =>
    isExpectedHostDependencyParameter(binding, contract, sourceFile)
  )

  if (allowedBindings.length !== 1) {
    addViolation(`expected one dependencies parameter on ${contract.expectedFactoryName}`)
  }
  for (const binding of dependencyBindings) {
    if (!allowedBindings.includes(binding)) {
      addViolation(
        `dependencies may only be bound by the ${contract.expectedFactoryName} host parameter`
      )
    }
  }

  const returnedOperations = collectReturnedEffectOperations(sourceFile, contract)
  const dependencyCalls = inspectDependencyExecutionShape(
    sourceFile,
    returnedOperations,
    addViolation
  )
  const lifecycleCalls = new Set(
    dependencyCalls
      .filter(({ path }) => path === lifecycleTransactionAccessor)
      .map(({ call }) => call)
  )
  const recognizedAccessorOccurrences = new Set(
    [...lifecycleCalls]
      .map(getLifecycleAccessorOccurrence)
      .filter((node): node is ts.Node => Boolean(node))
  )

  for (const occurrence of collectSemanticNamedOccurrences(
    sourceFile,
    new Set([lifecycleTransactionAccessor])
  )) {
    if (!recognizedAccessorOccurrences.has(occurrence)) {
      addViolation(
        "lifecycle accessor may only occur in a recognized dependencies.runLifecycleTransactionEffect call"
      )
    }
  }

  for (const call of lifecycleCalls) {
    inspectLifecycleCallback(sourceFile, call, contract, addViolation)
  }

  if (lifecycleCalls.size !== contract.expectedLifecycleCalls) {
    addViolation(
      `expected ${String(contract.expectedLifecycleCalls)} direct lifecycle call(s), found ${String(lifecycleCalls.size)}`
    )
  }

  if (contract.citationOperationName !== undefined && contract.citationOperationName.length > 0) {
    inspectCitationSequence(
      returnedOperations,
      contract.citationOperationName,
      dependencyCalls,
      lifecycleCalls,
      addViolation
    )
  }

  return [...violations].sort()
}

function inspectHostDependencyImport(
  sourceFile: ts.SourceFile,
  addViolation: (message: string) => void
): void {
  const dependencyLoads = collectImportSpecifiers(
    sourceFile.getFullText(),
    sourceFile.fileName
  ).filter((specifier) => specifier === "./dependencies.js")
  const exactImports = sourceFile.statements.filter(
    (node) =>
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier) &&
      node.moduleSpecifier.text === "./dependencies.js" &&
      isExactDependencyTypeImport(node)
  )

  if (dependencyLoads.length !== 1 || exactImports.length !== 1) {
    addViolation(
      'expected exactly one type-only named ChatServiceDependencies import from "./dependencies.js" and no other load'
    )
  }
}

function isExactDependencyTypeImport(node: ts.ImportDeclaration): boolean {
  const importClause = node.importClause
  const namedBindings = importClause?.namedBindings

  if (
    importClause?.phaseModifier !== ts.SyntaxKind.TypeKeyword ||
    importClause.name ||
    !namedBindings ||
    !ts.isNamedImports(namedBindings) ||
    namedBindings.elements.length !== 1
  ) {
    return false
  }

  const imported = namedBindings.elements[0]

  return Boolean(
    imported && !imported.propertyName && imported.name.text === "ChatServiceDependencies"
  )
}

function inspectForbiddenHostArguments(
  sourceFile: ts.SourceFile,
  addViolation: (message: string) => void
): void {
  const visit = (node: ts.Node): void => {
    if (
      ts.isIdentifier(node) &&
      node.text === "arguments" &&
      !isIdentifierBinding(node) &&
      isValueIdentifierReference(node)
    ) {
      addViolation("arguments value access is forbidden in lifecycle hosts")
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
}

function getLifecycleAccessorOccurrence(call: ts.CallExpression): ts.Node | undefined {
  return ts.isPropertyAccessExpression(call.expression) &&
    call.expression.name.text === lifecycleTransactionAccessor
    ? call.expression.name
    : undefined
}

type DependencyCallUse = {
  readonly call: ts.CallExpression
  readonly path: string
}

function inspectDependencyExecutionShape(
  sourceFile: ts.SourceFile,
  returnedOperations: ReadonlyMap<string, ts.FunctionExpression>,
  addViolation: (message: string) => void
): DependencyCallUse[] {
  const calls: DependencyCallUse[] = []
  const operationFunctions = new Set<ts.Node>(returnedOperations.values())
  const visit = (node: ts.Node): void => {
    if (
      ts.isIdentifier(node) &&
      node.text === "dependencies" &&
      !isIdentifierBinding(node) &&
      isDependencyRootReference(node)
    ) {
      const dependencyCall = getExactDependencyCall(node)

      if (!dependencyCall || !allowedDependencyCallPaths.has(dependencyCall.path)) {
        addViolation(
          "dependency values must be direct, unwrapped, non-optional calls to an approved path"
        )
      } else {
        calls.push(dependencyCall)
        const operation = findNearestFunction(dependencyCall.call)

        if (
          effectDependencyCallPaths.has(dependencyCall.path) &&
          (!isDirectYieldedCall(dependencyCall.call) ||
            !operation ||
            !operationFunctions.has(operation))
        ) {
          addViolation(
            `${dependencyCall.path} must be yielded directly by a returned top-level Effect.fn operation`
          )
        }
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return calls
}

function isDependencyRootReference(node: ts.Identifier): boolean {
  const parent = node.parent

  return !(
    (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
    ((ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent)) && parent.name === node)
  )
}

function getExactDependencyCall(root: ts.Identifier): DependencyCallUse | undefined {
  let expression: ts.Expression = root
  const path: string[] = []

  while (
    ts.isPropertyAccessExpression(expression.parent) &&
    expression.parent.expression === expression
  ) {
    if (expression.parent.questionDotToken) {
      return undefined
    }
    path.push(expression.parent.name.text)
    expression = expression.parent
  }

  const call = expression.parent

  return path.length > 0 &&
    ts.isCallExpression(call) &&
    call.expression === expression &&
    !call.questionDotToken
    ? { call, path: path.join(".") }
    : undefined
}

function collectIdentifierBindings(node: ts.Node, identifier: string): ts.Identifier[] {
  const bindings: ts.Identifier[] = []
  const visit = (current: ts.Node): void => {
    if (ts.isIdentifier(current) && current.text === identifier && isIdentifierBinding(current)) {
      bindings.push(current)
    }

    ts.forEachChild(current, visit)
  }

  visit(node)

  return bindings
}

function isIdentifierBinding(node: ts.Identifier): boolean {
  const parent = node.parent

  return (
    ((ts.isVariableDeclaration(parent) ||
      ts.isParameter(parent) ||
      ts.isFunctionDeclaration(parent) ||
      ts.isFunctionExpression(parent) ||
      ts.isClassDeclaration(parent) ||
      ts.isClassExpression(parent)) &&
      parent.name === node) ||
    (ts.isBindingElement(parent) && parent.name === node)
  )
}

function isExpectedHostDependencyParameter(
  binding: ts.Identifier,
  contract: LifecycleHostContract,
  sourceFile: ts.SourceFile
): boolean {
  const parameter = binding.parent

  return (
    ts.isParameter(parameter) &&
    parameter.name === binding &&
    ts.isFunctionDeclaration(parameter.parent) &&
    parameter.parent.name?.text === contract.expectedFactoryName &&
    parameter.parent.parent === sourceFile
  )
}

function findNearestFunction(node: ts.Node): ts.Node | undefined {
  let current = node.parent

  while (!ts.isSourceFile(current)) {
    if (
      ts.isArrowFunction(current) ||
      ts.isFunctionExpression(current) ||
      ts.isFunctionDeclaration(current) ||
      ts.isMethodDeclaration(current)
    ) {
      return current
    }
    current = current.parent
  }

  return undefined
}

function collectReturnedEffectOperations(
  sourceFile: ts.SourceFile,
  contract: LifecycleHostContract
): ReadonlyMap<string, ts.FunctionExpression> {
  const factory = sourceFile.statements.find(
    (statement): statement is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(statement) && statement.name?.text === contract.expectedFactoryName
  )

  if (!factory?.body) {
    return new Map()
  }

  const returnedNames = new Set<string>()

  for (const statement of factory.body.statements) {
    if (
      ts.isReturnStatement(statement) &&
      statement.expression &&
      ts.isObjectLiteralExpression(statement.expression)
    ) {
      for (const property of statement.expression.properties) {
        if (ts.isShorthandPropertyAssignment(property)) {
          returnedNames.add(property.name.text)
        }
      }
    }
  }

  const operations = new Map<string, ts.FunctionExpression>()

  for (const statement of factory.body.statements) {
    if (!ts.isVariableStatement(statement)) {
      continue
    }
    for (const declaration of statement.declarationList.declarations) {
      if (
        ts.isIdentifier(declaration.name) &&
        returnedNames.has(declaration.name.text) &&
        declaration.initializer
      ) {
        const operation = getExactEffectFnGenerator(declaration.initializer)

        if (operation) {
          operations.set(declaration.name.text, operation)
        }
      }
    }
  }

  return operations
}

function getExactEffectFnGenerator(initializer: ts.Expression): ts.FunctionExpression | undefined {
  if (
    !ts.isCallExpression(initializer) ||
    initializer.questionDotToken ||
    initializer.arguments.length !== 1
  ) {
    return undefined
  }

  const operation = initializer.arguments[0]
  const effectFnCall = initializer.expression

  return operation &&
    ts.isFunctionExpression(operation) &&
    Boolean(operation.asteriskToken) &&
    ts.isCallExpression(effectFnCall) &&
    !effectFnCall.questionDotToken &&
    isExactPropertyAccess(effectFnCall.expression, "Effect", "fn")
    ? operation
    : undefined
}

function isExactPropertyAccess(
  expression: ts.Expression,
  rootName: string,
  propertyName: string
): expression is ts.PropertyAccessExpression {
  return (
    ts.isPropertyAccessExpression(expression) &&
    !expression.questionDotToken &&
    ts.isIdentifier(expression.expression) &&
    expression.expression.text === rootName &&
    expression.name.text === propertyName
  )
}

function isDirectYieldedCall(call: ts.CallExpression): boolean {
  return (
    ts.isYieldExpression(call.parent) &&
    Boolean(call.parent.asteriskToken) &&
    call.parent.expression === call
  )
}

type LifecycleCallbackShape = {
  readonly auditServiceBinding: ts.Identifier
  readonly effectGenCall: ts.CallExpression
  readonly generator: ts.FunctionExpression
  readonly repositoryBinding: ts.Identifier
}

function inspectLifecycleCallback(
  sourceFile: ts.SourceFile,
  lifecycleCall: ts.CallExpression,
  contract: LifecycleHostContract,
  addViolation: (message: string) => void
): void {
  const callbackShape = getExactLifecycleCallbackShape(lifecycleCall)

  if (!callbackShape) {
    addViolation(
      "lifecycle callback must be exactly ({ auditService, repository }) => Effect.gen(function* () { ... })"
    )
    return
  }

  const callback = lifecycleCall.arguments[0]

  if (!callback) {
    return
  }

  const auditBindings = collectIdentifierBindings(callback, "auditService")
  const repositoryBindings = collectIdentifierBindings(callback, "repository")

  if (
    auditBindings.length !== 1 ||
    auditBindings[0] !== callbackShape.auditServiceBinding ||
    repositoryBindings.length !== 1 ||
    repositoryBindings[0] !== callbackShape.repositoryBinding
  ) {
    addViolation("lifecycle callback must not shadow auditService or repository")
  }

  inspectLifecycleCallbackBody(sourceFile, callbackShape, contract, addViolation)
}

function getExactLifecycleCallbackShape(
  lifecycleCall: ts.CallExpression
): LifecycleCallbackShape | undefined {
  if (lifecycleCall.arguments.length !== 1) {
    return undefined
  }

  const callback = lifecycleCall.arguments[0]

  if (
    !callback ||
    !ts.isArrowFunction(callback) ||
    (callback.modifiers?.length ?? 0) > 0 ||
    callback.typeParameters ||
    callback.type ||
    callback.parameters.length !== 1
  ) {
    return undefined
  }

  const parameter = callback.parameters[0]

  if (
    !parameter ||
    !ts.isObjectBindingPattern(parameter.name) ||
    parameter.dotDotDotToken ||
    parameter.initializer ||
    parameter.type ||
    parameter.name.elements.length !== 2
  ) {
    return undefined
  }

  const auditServiceBinding = getExactBindingIdentifier(parameter.name.elements[0], "auditService")
  const repositoryBinding = getExactBindingIdentifier(parameter.name.elements[1], "repository")

  if (
    !auditServiceBinding ||
    !repositoryBinding ||
    !ts.isCallExpression(callback.body) ||
    callback.body.questionDotToken ||
    !isExactPropertyAccess(callback.body.expression, "Effect", "gen") ||
    callback.body.arguments.length !== 1
  ) {
    return undefined
  }

  const generator = callback.body.arguments[0]

  return generator &&
    ts.isFunctionExpression(generator) &&
    Boolean(generator.asteriskToken) &&
    !generator.name &&
    (generator.modifiers?.length ?? 0) === 0 &&
    !generator.typeParameters &&
    !generator.type &&
    generator.parameters.length === 0
    ? {
        auditServiceBinding,
        effectGenCall: callback.body,
        generator,
        repositoryBinding,
      }
    : undefined
}

function getExactBindingIdentifier(
  element: ts.BindingElement | undefined,
  expectedName: string
): ts.Identifier | undefined {
  return element &&
    !element.propertyName &&
    !element.dotDotDotToken &&
    !element.initializer &&
    ts.isIdentifier(element.name) &&
    element.name.text === expectedName
    ? element.name
    : undefined
}

function inspectLifecycleCallbackBody(
  sourceFile: ts.SourceFile,
  callbackShape: LifecycleCallbackShape,
  contract: LifecycleHostContract,
  addViolation: (message: string) => void
): void {
  const visit = (node: ts.Node): void => {
    if (ts.isNewExpression(node) && !isApprovedCallbackConstructor(sourceFile, node, contract)) {
      addViolation(
        `lifecycle callback constructor "${node.expression.getText(sourceFile)}" is not approved`
      )
    }

    if (
      ts.isIdentifier(node) &&
      !isIdentifierBinding(node) &&
      isValueIdentifierReference(node) &&
      (node.text === "auditService" || node.text === "repository") &&
      !isApprovedCallbackServiceReference(node, contract)
    ) {
      addViolation(`callback ${node.text} may only be used by an approved direct callback call`)
    }

    if (
      ts.isYieldExpression(node) &&
      node.asteriskToken &&
      (!node.expression || !ts.isCallExpression(node.expression))
    ) {
      addViolation("lifecycle callback yield* operands must be direct calls")
    }

    if (ts.isCallExpression(node)) {
      if (node === callbackShape.effectGenCall) {
        if (!hasExactNamedImport(sourceFile, "Effect", "effect")) {
          addViolation("lifecycle callback Effect.gen must use the direct effect import")
        }
      } else {
        inspectLifecycleCallbackCall(sourceFile, node, contract, addViolation)
        if (!isDirectYieldedCall(node)) {
          addViolation("lifecycle callback calls must be yielded directly")
        }
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(callbackShape.effectGenCall)
}

function isApprovedCallbackConstructor(
  sourceFile: ts.SourceFile,
  expression: ts.NewExpression,
  contract: LifecycleHostContract
): boolean {
  if (
    !ts.isIdentifier(expression.expression) ||
    !contract.allowedCallbackConstructors.has(expression.expression.text)
  ) {
    return false
  }

  const owner = callbackConstructorOwners.get(expression.expression.text)

  return (
    owner !== undefined &&
    owner.length > 0 &&
    hasExactNamedImport(sourceFile, expression.expression.text, owner)
  )
}

function isValueIdentifierReference(node: ts.Identifier): boolean {
  const parent = node.parent

  return !(
    (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
    ((ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent)) && parent.name === node)
  )
}

function isApprovedCallbackServiceReference(
  node: ts.Identifier,
  contract: LifecycleHostContract
): boolean {
  const parent = node.parent

  if (node.text === "repository") {
    if (
      ts.isPropertyAccessExpression(parent) &&
      parent.expression === node &&
      !parent.questionDotToken &&
      contract.allowedRepositoryMethods.has(parent.name.text) &&
      ts.isCallExpression(parent.parent) &&
      parent.parent.expression === parent &&
      !parent.parent.questionDotToken
    ) {
      return true
    }

    return (
      ts.isCallExpression(parent) &&
      parent.arguments[0] === node &&
      ts.isIdentifier(parent.expression) &&
      allowedCallbackContextHelpers.has(parent.expression.text) &&
      repositoryFirstCallbackHelpers.has(parent.expression.text)
    )
  }

  return (
    node.text === "auditService" &&
    ts.isCallExpression(parent) &&
    parent.arguments[0] === node &&
    ts.isIdentifier(parent.expression) &&
    allowedCallbackAuditRecorders.has(parent.expression.text)
  )
}

function inspectLifecycleCallbackCall(
  sourceFile: ts.SourceFile,
  call: ts.CallExpression,
  contract: LifecycleHostContract,
  addViolation: (message: string) => void
): void {
  if (
    !call.questionDotToken &&
    isExactPropertyAccess(call.expression, "Effect", "fail") &&
    hasExactNamedImport(sourceFile, "Effect", "effect")
  ) {
    return
  }

  if (
    !call.questionDotToken &&
    ts.isPropertyAccessExpression(call.expression) &&
    !call.expression.questionDotToken &&
    ts.isIdentifier(call.expression.expression) &&
    call.expression.expression.text === "repository" &&
    contract.allowedRepositoryMethods.has(call.expression.name.text)
  ) {
    return
  }

  if (ts.isIdentifier(call.expression) && !call.questionDotToken) {
    const callee = call.expression.text

    if (
      allowedCallbackContextHelpers.has(callee) &&
      hasExactNamedImport(sourceFile, callee, "./context.js")
    ) {
      if (
        repositoryFirstCallbackHelpers.has(callee) &&
        !isIdentifierArgument(call.arguments[0], "repository")
      ) {
        addViolation(`${callee} must receive callback repository as its first argument`)
      }
      return
    }

    if (
      allowedCallbackAuditRecorders.has(callee) &&
      hasExactNamedImport(sourceFile, callee, "../audit/index.js")
    ) {
      if (!isIdentifierArgument(call.arguments[0], "auditService")) {
        addViolation(`${callee} must receive callback auditService as its first argument`)
      }
      return
    }
  }

  addViolation(`lifecycle callback call "${call.expression.getText(sourceFile)}" is not approved`)
}

function isIdentifierArgument(argument: ts.Expression | undefined, expectedName: string): boolean {
  return Boolean(argument && ts.isIdentifier(argument) && argument.text === expectedName)
}

function hasExactNamedImport(
  sourceFile: ts.SourceFile,
  localName: string,
  moduleSpecifier: string
): boolean {
  let matches = 0

  for (const statement of sourceFile.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier) ||
      statement.moduleSpecifier.text !== moduleSpecifier
    ) {
      continue
    }

    const bindings = statement.importClause?.namedBindings

    if (!bindings || !ts.isNamedImports(bindings)) {
      continue
    }

    for (const element of bindings.elements) {
      if (
        element.name.text === localName &&
        (!element.propertyName || element.propertyName.text === localName)
      ) {
        matches += 1
      }
    }
  }

  return matches === 1 && collectIdentifierBindings(sourceFile, localName).length === 0
}

function inspectCitationSequence(
  returnedOperations: ReadonlyMap<string, ts.FunctionExpression>,
  operationName: string,
  dependencyCalls: readonly DependencyCallUse[],
  lifecycleCalls: ReadonlySet<ts.CallExpression>,
  addViolation: (message: string) => void
): void {
  const operation = returnedOperations.get(operationName)

  if (!operation) {
    addViolation(`missing returned top-level ${operationName} operation`)
    return
  }

  const validationCalls = dependencyCalls
    .filter(
      ({ call, path }) =>
        path === "linkedResources.validateCitationEffect" && findNearestFunction(call) === operation
    )
    .map(({ call }) => call)
  const validationCall = validationCalls[0]

  if (validationCalls.length !== 1 || !validationCall) {
    addViolation(`citation validation must be called directly inside ${operationName}`)
  }

  const operationLifecycleCalls = [...lifecycleCalls].filter(
    (call) => findNearestFunction(call) === operation
  )

  if (operationLifecycleCalls.length !== 1) {
    addViolation(`${operationName} must contain exactly one direct lifecycle callback`)
    return
  }

  const lifecycleCall = operationLifecycleCalls[0]

  if (validationCall && lifecycleCall && validationCall.getStart() > lifecycleCall.getStart()) {
    addViolation("citation validation must precede its lifecycle callback")
  }
}

function inspectTestLifecycleHost(body: string, extraImport = ""): string[] {
  return inspectLifecycleHostSource(createTestLifecycleHostSource("operation", body, extraImport), {
    allowedCallbackConstructors: new Set(),
    allowedImports: new Set(["effect", "../audit/index.js", "./context.js", "./dependencies.js"]),
    allowedRepositoryMethods: new Set(["createChatEffect"]),
    expectedFactoryName: "createTestOperations",
    expectedLifecycleCalls: 1,
    relativePath: "fixture.ts",
  })
}

function inspectTestCitationHost(body: string, extraImport = ""): string[] {
  return inspectLifecycleHostSource(
    createTestLifecycleHostSource("recordChatMessageCitationEffect", body, extraImport),
    {
      allowedCallbackConstructors: new Set(),
      allowedImports: new Set(["effect", "../audit/index.js", "./context.js", "./dependencies.js"]),
      allowedRepositoryMethods: new Set(["recordChatMessageCitationEffect"]),
      citationOperationName: "recordChatMessageCitationEffect",
      expectedFactoryName: "createTestOperations",
      expectedLifecycleCalls: 1,
      relativePath: "fixture.ts",
    }
  )
}

function createTestLifecycleHostSource(
  operationName: string,
  body: string,
  extraImport = ""
): string {
  return `
    import { Effect } from "effect"
    import type { ChatServiceDependencies } from "./dependencies.js"
    ${extraImport}

    export function createTestOperations(dependencies: ChatServiceDependencies) {
      const ${operationName} = Effect.fn("fixture.operation")(function* () {
        ${body}
      })

      return { ${operationName} }
    }
  `
}

type TypeScriptSource = {
  readonly filePath: string
  readonly relativePath: string
  readonly source: string
}

function inspectUnregisteredTestSource(source: string, relativePath = "rogue.ts"): string[] {
  return collectUnregisteredLifecycleHostViolations([
    {
      filePath: join(serviceDirectory, relativePath),
      relativePath,
      source,
    },
  ])
}

function collectTypeScriptSources(
  rootDirectory: string,
  directory = rootDirectory
): TypeScriptSource[] {
  const sources: TypeScriptSource[] = []

  for (const entry of readdirSync(directory).sort()) {
    const filePath = join(directory, entry)
    const stat = statSync(filePath)

    if (stat.isDirectory()) {
      sources.push(...collectTypeScriptSources(rootDirectory, filePath))
      continue
    }
    if (!typescriptSourceExtension.test(entry) || typescriptTestSource.test(entry)) {
      continue
    }

    sources.push({
      filePath,
      relativePath: relative(rootDirectory, filePath).replaceAll("\\", "/"),
      source: readFileSync(filePath, "utf8"),
    })
  }

  return sources
}

function isForbiddenTransactionImport(input: {
  readonly filePath: string
  readonly rootDirectory: string
  readonly specifier: string
}): boolean {
  if (!input.specifier.startsWith(".")) {
    return !allowedRuntimeTransactionImports.has(input.specifier)
  }

  const importedPath = resolve(dirname(input.filePath), input.specifier)

  if (typescriptOrJavaScriptTestTarget.test(basename(importedPath))) {
    return true
  }
  if (allowedExternalTransactionImports.has(importedPath)) {
    return false
  }

  const importedRelativePath = relative(input.rootDirectory, importedPath)

  if (
    importedRelativePath === ".." ||
    importedRelativePath.startsWith(`..${sep}`) ||
    isAbsolute(importedRelativePath)
  ) {
    return true
  }

  return !allowedLocalTransactionImports.has(importedRelativePath.replaceAll("\\", "/"))
}
