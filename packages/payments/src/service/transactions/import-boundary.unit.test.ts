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
const allowedLifecycleRepositoryMethods = new Set([
  "claimPendingCheckoutSessionRecordEffect",
  "createBillingCustomerRecordEffect",
  "createCheckoutSessionRecordEffect",
  "findBillingCustomerByIdEffect",
  "findBillingSubscriptionByProviderEffect",
  "findCheckoutSessionByIdEffect",
  "markCheckoutSessionCompletedEffect",
  "upsertSubscriptionSnapshotEffect",
])
const allowedCallbackAuditHelpers = new Set([
  "findBillingSubscriptionUpdatedAuditByIdempotencyKeyEffect",
  "recordBillingCheckoutCompletedAuditEffect",
  "recordBillingCheckoutStartedAuditEffect",
  "recordBillingCustomerCreatedAuditEffect",
  "recordBillingSubscriptionUpdatedAuditEffect",
])
const allowedCallbackRepositoryHelpers = new Set([
  "ensureBillingCustomerBelongsToOrganizationEffect",
  "ensureProviderSubscriptionBelongsToOrganizationEffect",
])
const callbackConstructorOwners = new Map([
  ["PaymentsNotFoundError", "../errors.js"],
  ["PaymentsStateError", "../errors.js"],
])
const criticalDatabaseImportOwners = new Map([
  ["createAuditService", "@repo/audit"],
  ["createDrizzleAuditEventRepository", "@repo/audit"],
  ["createDrizzlePaymentsRepository", "../../repository/drizzle.js"],
  ["runDatabaseTransactionEffect", "@repo/db/transaction"],
])
const databaseRuntimeImportOwners = new Map([
  ...criticalDatabaseImportOwners,
  ["DatabaseTransactionError", "@repo/db/transaction"],
  ["Effect", "effect"],
  ["PaymentsRepositoryError", "../../errors.js"],
])
const expectedDatabaseImports = [
  {
    names: ["createAuditService", "createDrizzleAuditEventRepository"],
    specifier: "@repo/audit",
    typeOnly: false,
  },
  {
    names: ["DatabaseTransactionError", "runDatabaseTransactionEffect"],
    specifier: "@repo/db/transaction",
    typeOnly: false,
  },
  {
    names: ["Effect"],
    specifier: "effect",
    typeOnly: false,
  },
  {
    names: ["PaymentsRepositoryError"],
    specifier: "../../errors.js",
    typeOnly: false,
  },
  {
    names: ["createDrizzlePaymentsRepository"],
    specifier: "../../repository/drizzle.js",
    typeOnly: false,
  },
  {
    names: ["RunPaymentsLifecycleTransactionEffect"],
    specifier: "./types.js",
    typeOnly: true,
  },
] as const
const lifecycleTransactionAccessor = "runLifecycleTransactionEffect"
const typescriptSourceExtension = /\.(?:cts|mts|ts|tsx)$/
const typescriptTestSource = /(?:^|\.)(?:spec|test)(?:\.d)?\.(?:cts|mts|ts|tsx)$/
const typescriptOrJavaScriptTestTarget =
  /(?:^|\.)(?:spec|test)(?:(?:\.d)?\.(?:cjs|cts|js|jsx|mjs|mts|ts|tsx))?$/

type AllowedImportBindings = {
  readonly runtime: ReadonlySet<string>
  readonly typeOnly: ReadonlySet<string>
}

const allowedPackageImportBindings = new Map<string, AllowedImportBindings>([
  [
    "@repo/audit",
    {
      runtime: new Set(["createAuditService", "createDrizzleAuditEventRepository"]),
      typeOnly: new Set(["AuditService"]),
    },
  ],
  [
    "@repo/db/transaction",
    {
      runtime: new Set(["DatabaseTransactionError", "runDatabaseTransactionEffect"]),
      typeOnly: new Set(),
    },
  ],
  [
    "effect",
    {
      runtime: new Set(["Effect"]),
      typeOnly: new Set(["Effect"]),
    },
  ],
])
const allowedExternalImportBindings = new Map<string, AllowedImportBindings>([
  [
    resolve(transactionDirectory, "../../errors.js"),
    {
      runtime: new Set(["PaymentsRepositoryError"]),
      typeOnly: new Set(["PaymentsAuditRecordError", "PaymentsRepositoryError"]),
    },
  ],
  [
    resolve(transactionDirectory, "../../repository/drizzle.js"),
    {
      runtime: new Set(["createDrizzlePaymentsRepository"]),
      typeOnly: new Set(),
    },
  ],
  [
    resolve(transactionDirectory, "../../repository/types.js"),
    {
      runtime: new Set(),
      typeOnly: new Set(["PaymentsRepository"]),
    },
  ],
])

describe("payments service transaction import boundary", () => {
  it("keeps transaction runners on exact transaction-owned persistence and Effect seams", () => {
    expect(collectTransactionBoundaryViolations(transactionDirectory)).toEqual({
      databaseRunnerContractViolations: [],
      forbiddenCommonJsRequires: [],
      forbiddenImportBindings: [],
      forbiddenImports: [],
      forbiddenModuleLoadShapes: [],
    })
  })

  it("keeps Stripe, input preparation, root repositories, and recovery outside callbacks", () => {
    const source = readFileSync(join(serviceDirectory, "factory.ts"), "utf8")

    expect(inspectLifecycleCallbacks(source, 5, "factory.ts")).toEqual([])
  })

  it("rejects root repository construction and unexpected Audit bindings", () => {
    const violations = inspectTransactionFixture(`
      import {
        createDefaultPaymentsRepositoryEffect
      } from "../../repository/index.js"
      import {
        createAuditEventId,
        createAuditService
      } from "@repo/audit"

      void createDefaultPaymentsRepositoryEffect
      void createAuditEventId
      void createAuditService
    `)

    expect(violations.forbiddenImports).toContain("fixture.ts: ../../repository/index.js")
    expect(violations.forbiddenImportBindings.join("\n")).toContain(
      '@repo/audit: runtime binding "createAuditEventId" is not allowed'
    )
  })

  it("rejects default Audit construction inside a database transaction", () => {
    expect(
      inspectDatabaseRunnerFixture({
        auditServiceExpression: "createAuditService()",
      }).join("\n")
    ).toContain("database Audit must be created directly from the active transaction")
  })

  it.each([
    [
      "shadowed Audit service constructor",
      {
        factoryPrelude: "const createAuditService = () => ({ recordAuditEventEffect: rootAudit })",
      },
      'critical import "createAuditService" must be exact, direct, and unshadowed',
    ],
    [
      "shadowed Audit repository constructor",
      {
        factoryPrelude: "const createDrizzleAuditEventRepository = () => rootAuditRepository",
      },
      'critical import "createDrizzleAuditEventRepository" must be exact, direct, and unshadowed',
    ],
    [
      "shadowed Payments constructor",
      {
        factoryPrelude: "const createDrizzlePaymentsRepository = () => rootPaymentsRepository",
      },
      'critical import "createDrizzlePaymentsRepository" must be exact, direct, and unshadowed',
    ],
    [
      "shadowed database transaction runner",
      {
        factoryPrelude:
          "const runDatabaseTransactionEffect = (runTransaction: never) => runTransaction",
      },
      'critical import "runDatabaseTransactionEffect" must be exact, direct, and unshadowed',
    ],
    [
      "runner-supplied root repository",
      {
        factoryParameters: "rootPaymentsRepository: unknown",
        paymentsRepositoryExpression: "rootPaymentsRepository",
      },
      "database lifecycle runner factory must take zero arguments",
    ],
    [
      "returned-runner root repository",
      {
        paymentsRepositoryExpression: "rootPaymentsRepository",
        runnerParameters: "run, rootPaymentsRepository",
      },
      "database lifecycle runner must accept only its lifecycle callback",
    ],
  ])("rejects %s", (_name, fixture, diagnostic) => {
    expect(inspectDatabaseRunnerFixture(fixture).join("\n")).toContain(diagnostic)
  })

  it("rejects module root state and post-transaction root repository work", () => {
    const violations = inspectDatabaseRunnerFixture({
      moduleRuntime: `
        let rootRepository: {
          findBillingCustomerByOrganizationEffect(input: unknown): unknown
        } | undefined

        export function setRootRepository(repository: typeof rootRepository) {
          rootRepository = repository
        }
      `,
      runnerPipe: `Effect.tap(() =>
        rootRepository
          ? rootRepository.findBillingCustomerByOrganizationEffect({})
          : Effect.void
      )`,
    }).join("\n")

    expect(violations).toContain(
      "database runner module may contain only its exact imports and exported factory"
    )
    expect(violations).toContain(
      "database lifecycle runner must use only the exact Effect.mapError operator"
    )
  })

  it.each([
    "createAuditService",
    "createDrizzleAuditEventRepository",
    "createDrizzlePaymentsRepository",
    "runDatabaseTransactionEffect",
  ])("rejects indirect use of critical import %s", (criticalImport) => {
    expect(
      inspectDatabaseRunnerFixture({
        runnerPipe: `(effect) => {
          void ${criticalImport}
          return effect
        }`,
      }).join("\n")
    ).toContain("database lifecycle runner must use only the exact Effect.mapError operator")
  })

  it("accepts a direct approved lifecycle callback and innocent local names", () => {
    expect(
      inspectLifecycleFixture(`
        const now = "already prepared"
        const provider = "already normalized"
        void now
        void provider
        return yield* repository.createBillingCustomerRecordEffect({})
      `)
    ).toEqual([])
  })

  it.each([
    [
      "provider alias",
      "const provider = stripeProvider",
      "return yield* provider.createCustomerEffect({})",
      'lifecycle callback call "provider.createCustomerEffect" is not approved',
    ],
    [
      "captured helper",
      "const runProviderWork = () => stripeProvider.createCustomerEffect({})",
      "return yield* runProviderWork()",
      'lifecycle callback call "runProviderWork" is not approved',
    ],
    [
      "native static clock",
      "",
      `void Date.now()
       return yield* repository.createBillingCustomerRecordEffect({})`,
      'lifecycle callback call "Date.now" is not approved',
    ],
    [
      "native constructor clock",
      "",
      `void new Date()
       return yield* repository.createBillingCustomerRecordEffect({})`,
      'lifecycle callback constructor "Date" is not approved',
    ],
    [
      "computed repository accessor",
      "",
      'return yield* repository["attachCheckoutSessionProviderEffect"]({})',
      "callback repository may only be used by an approved direct callback call",
    ],
    [
      "aliased repository",
      "",
      `const rootRepository = repository
       return yield* rootRepository.createBillingCustomerRecordEffect({})`,
      "callback repository may only be used by an approved direct callback call",
    ],
  ])("rejects %s laundering", (_name, prelude, body, diagnostic) => {
    expect(inspectLifecycleFixture(body, prelude).join("\n")).toContain(diagnostic)
  })

  it("requires approved helpers to come from their exact owner and receive callback services", () => {
    const wrongOrigin = inspectLifecycleFixture(
      "return yield* ensureBillingCustomerBelongsToOrganizationEffect(repository, {})",
      "",
      'import { ensureBillingCustomerBelongsToOrganizationEffect } from "../provider-helper.js"'
    ).join("\n")
    const wrongAudit = inspectLifecycleFixture(
      "return yield* recordBillingCustomerCreatedAuditEffect(repository, {})",
      "",
      'import { recordBillingCustomerCreatedAuditEffect } from "../audit/index.js"'
    ).join("\n")

    expect(wrongOrigin).toContain(
      'lifecycle callback call "ensureBillingCustomerBelongsToOrganizationEffect" is not approved'
    )
    expect(wrongAudit).toContain(
      "recordBillingCustomerCreatedAuditEffect must receive callback auditService as its first argument"
    )
  })

  it.each([
    ["../../providers/stripe/billing.js", true],
    ["../dependencies.js", true],
    ["../factory.js", true],
    ["../../repository/default.js", true],
    ["../../repository/index.js", true],
    ["../../repository/drizzle.js", false],
    ["../../repository/types.js", false],
    ["../../errors.js", false],
    ["@repo/audit", false],
    ["@repo/db/transaction", false],
    ["effect", false],
    ["stripe", true],
  ])("classifies transaction import %s", (specifier, expected) => {
    expect(
      isForbiddenTransactionImport({
        filePath: join(transactionDirectory, "factory.ts"),
        rootDirectory: transactionDirectory,
        specifier,
      })
    ).toBe(expected)
  })
})

type TypeScriptSource = {
  readonly filePath: string
  readonly relativePath: string
  readonly source: string
}

type TransactionBoundaryViolations = {
  readonly databaseRunnerContractViolations: string[]
  readonly forbiddenCommonJsRequires: string[]
  readonly forbiddenImportBindings: string[]
  readonly forbiddenImports: string[]
  readonly forbiddenModuleLoadShapes: string[]
}

function collectTransactionBoundaryViolations(
  rootDirectory: string
): TransactionBoundaryViolations {
  const sources = collectTypeScriptSources(rootDirectory)

  return {
    databaseRunnerContractViolations: sources
      .filter(({ relativePath }) => relativePath === "database.ts")
      .flatMap(({ filePath, relativePath, source }) =>
        inspectDatabaseRunnerContract(source, filePath).map(
          (violation) => `${relativePath}: ${violation}`
        )
      )
      .sort(),
    forbiddenCommonJsRequires: sources
      .flatMap(({ filePath, relativePath, source }) =>
        collectForbiddenCommonJsRequireUses(source, filePath).map(
          (accessor) => `${relativePath}: ${accessor}`
        )
      )
      .sort(),
    forbiddenImportBindings: sources
      .flatMap(({ filePath, relativePath, source }) =>
        collectImportBindingViolations(source, filePath, rootDirectory).map(
          (violation) => `${relativePath}: ${violation}`
        )
      )
      .sort(),
    forbiddenImports: sources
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
      .sort(),
    forbiddenModuleLoadShapes: sources
      .flatMap(({ filePath, relativePath, source }) =>
        collectForbiddenModuleLoadShapes(source, filePath, rootDirectory).map(
          (shape) => `${relativePath}: ${shape}`
        )
      )
      .sort(),
  }
}

function inspectTransactionFixture(source: string): TransactionBoundaryViolations {
  const filePath = join(transactionDirectory, "fixture.ts")

  return collectTransactionBoundaryViolationsFromSources(transactionDirectory, [
    {
      filePath,
      relativePath: "fixture.ts",
      source,
    },
  ])
}

type DatabaseRunnerFixtureOptions = {
  readonly auditServiceExpression?: string
  readonly factoryParameters?: string
  readonly factoryPrelude?: string
  readonly moduleRuntime?: string
  readonly paymentsRepositoryExpression?: string
  readonly runnerParameters?: string
  readonly runnerPipe?: string
}

function inspectDatabaseRunnerFixture(options: DatabaseRunnerFixtureOptions = {}): string[] {
  return inspectDatabaseRunnerContract(
    `
      import {
        createAuditService,
        createDrizzleAuditEventRepository
      } from "@repo/audit"
      import {
        DatabaseTransactionError,
        runDatabaseTransactionEffect
      } from "@repo/db/transaction"
      import { Effect } from "effect"

      import { PaymentsRepositoryError } from "../../errors.js"
      import {
        createDrizzlePaymentsRepository
      } from "../../repository/drizzle.js"
      import type {
        RunPaymentsLifecycleTransactionEffect
      } from "./types.js"

      ${options.moduleRuntime ?? ""}

      export function createDatabasePaymentsLifecycleTransactionRunner(
        ${options.factoryParameters ?? ""}
      ): RunPaymentsLifecycleTransactionEffect {
        ${options.factoryPrelude ?? ""}

        return (${options.runnerParameters ?? "run"}) =>
          runDatabaseTransactionEffect((transaction) =>
            run({
              auditService: ${
                options.auditServiceExpression ??
                `createAuditService({
                  getRepository: () =>
                    createDrizzleAuditEventRepository(transaction),
                })`
              },
              repository: ${
                options.paymentsRepositoryExpression ??
                "createDrizzlePaymentsRepository(transaction)"
              },
            })
          ).pipe(
            ${
              options.runnerPipe ??
              `Effect.mapError((cause) =>
                cause instanceof DatabaseTransactionError
                  ? new PaymentsRepositoryError({
                      cause,
                      operation: "runPaymentsLifecycleTransaction",
                    })
                  : cause
              )`
            }
          )
      }
    `,
    "database-fixture.ts"
  )
}

function collectTransactionBoundaryViolationsFromSources(
  rootDirectory: string,
  sources: readonly TypeScriptSource[]
): TransactionBoundaryViolations {
  return {
    databaseRunnerContractViolations: sources
      .filter(({ relativePath }) => relativePath === "database.ts")
      .flatMap(({ filePath, relativePath, source }) =>
        inspectDatabaseRunnerContract(source, filePath).map(
          (violation) => `${relativePath}: ${violation}`
        )
      )
      .sort(),
    forbiddenCommonJsRequires: sources
      .flatMap(({ filePath, relativePath, source }) =>
        collectForbiddenCommonJsRequireUses(source, filePath).map(
          (accessor) => `${relativePath}: ${accessor}`
        )
      )
      .sort(),
    forbiddenImportBindings: sources
      .flatMap(({ filePath, relativePath, source }) =>
        collectImportBindingViolations(source, filePath, rootDirectory).map(
          (violation) => `${relativePath}: ${violation}`
        )
      )
      .sort(),
    forbiddenImports: sources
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
      .sort(),
    forbiddenModuleLoadShapes: sources
      .flatMap(({ filePath, relativePath, source }) =>
        collectForbiddenModuleLoadShapes(source, filePath, rootDirectory).map(
          (shape) => `${relativePath}: ${shape}`
        )
      )
      .sort(),
  }
}

function collectImportBindingViolations(
  source: string,
  filePath: string,
  rootDirectory: string
): string[] {
  const sourceFile = createSourceFile(source, filePath)
  const violations: string[] = []

  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) {
      continue
    }

    const specifier = statement.moduleSpecifier.text
    const rule = resolveAllowedImportBindings({
      filePath,
      rootDirectory,
      specifier,
    })

    if (!rule) {
      continue
    }

    const importClause = statement.importClause
    const bindings = importClause?.namedBindings

    if (!importClause || importClause.name || !bindings || !ts.isNamedImports(bindings)) {
      violations.push(`${specifier}: only exact named imports are allowed`)
      continue
    }

    const importIsTypeOnly = importClause.phaseModifier === ts.SyntaxKind.TypeKeyword

    for (const element of bindings.elements) {
      const importedName = element.propertyName?.text ?? element.name.text
      const kind = importIsTypeOnly || element.isTypeOnly ? "type-only" : "runtime"
      const allowedNames = kind === "type-only" ? rule.typeOnly : rule.runtime

      if (element.name.text !== importedName) {
        violations.push(`${specifier}: aliased binding "${importedName}" is not allowed`)
      } else if (!allowedNames.has(importedName)) {
        violations.push(`${specifier}: ${kind} binding "${importedName}" is not allowed`)
      }
    }
  }

  return violations
}

function resolveAllowedImportBindings(input: {
  readonly filePath: string
  readonly rootDirectory: string
  readonly specifier: string
}): AllowedImportBindings | undefined {
  if (!input.specifier.startsWith(".")) {
    return allowedPackageImportBindings.get(input.specifier)
  }

  const importedPath = resolve(dirname(input.filePath), input.specifier)
  const importedRelativePath = relative(input.rootDirectory, importedPath)

  if (
    importedRelativePath !== ".." &&
    !importedRelativePath.startsWith(`..${sep}`) &&
    !isAbsolute(importedRelativePath)
  ) {
    return undefined
  }

  return allowedExternalImportBindings.get(importedPath)
}

function inspectDatabaseRunnerContract(source: string, fileName: string): string[] {
  const sourceFile = createSourceFile(source, fileName)
  const violations = new Set<string>()
  const expectedCriticalReferences = new Map<string, ts.Identifier>()

  if (!hasExactDatabaseImportSurface(sourceFile)) {
    violations.add("database runner imports must exactly match the sealed host contract")
  }

  for (const [name, owner] of databaseRuntimeImportOwners) {
    if (!hasExactNamedImport(sourceFile, name, owner)) {
      violations.add(
        criticalDatabaseImportOwners.has(name)
          ? `critical import "${name}" must be exact, direct, and unshadowed`
          : `database runtime import "${name}" must be exact, direct, and unshadowed`
      )
    }
  }

  const factories = sourceFile.statements.filter(
    (statement): statement is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(statement) &&
      statement.name?.text === "createDatabasePaymentsLifecycleTransactionRunner"
  )
  const factory = factories[0]

  if (factories.length !== 1 || !factory?.body) {
    violations.add("expected one database lifecycle runner factory")
    return [...violations].sort()
  }
  const moduleRuntimeStatements = sourceFile.statements.filter(
    (statement) => !ts.isImportDeclaration(statement) && statement !== factory
  )

  if (moduleRuntimeStatements.length !== 0) {
    violations.add("database runner module may contain only its exact imports and exported factory")
  }
  if (
    factory.modifiers?.length !== 1 ||
    factory.modifiers[0]?.kind !== ts.SyntaxKind.ExportKeyword ||
    factory.asteriskToken ||
    (factory.typeParameters?.length ?? 0) > 0 ||
    !factory.type ||
    !ts.isTypeReferenceNode(factory.type) ||
    !ts.isIdentifier(factory.type.typeName) ||
    factory.type.typeName.text !== "RunPaymentsLifecycleTransactionEffect"
  ) {
    violations.add("database lifecycle runner factory export must match the sealed host contract")
  }
  if (factory.parameters.length !== 0) {
    violations.add("database lifecycle runner factory must take zero arguments")
  }

  const returnStatements = factory.body.statements.filter(ts.isReturnStatement)
  const runner = returnStatements[0]?.expression

  if (
    factory.body.statements.length !== 1 ||
    returnStatements.length !== 1 ||
    !runner ||
    !ts.isArrowFunction(runner) ||
    (runner.modifiers?.length ?? 0) > 0 ||
    runner.typeParameters ||
    runner.type
  ) {
    violations.add("database lifecycle runner factory must directly return its runner")
    return [...violations].sort()
  }
  if (
    runner.parameters.length !== 1 ||
    !runner.parameters[0] ||
    !ts.isIdentifier(runner.parameters[0].name) ||
    runner.parameters[0].name.text !== "run" ||
    runner.parameters[0].dotDotDotToken ||
    runner.parameters[0].questionToken ||
    runner.parameters[0].initializer ||
    runner.parameters[0].type
  ) {
    violations.add("database lifecycle runner must accept only its lifecycle callback")
    return [...violations].sort()
  }

  const runnerPipe = inspectDatabaseRunnerPipe(runner.body, violations)

  if (!runnerPipe) {
    return [...violations].sort()
  }
  const databaseCall = runnerPipe.databaseCall
  expectedCriticalReferences.set("runDatabaseTransactionEffect", runnerPipe.databaseFunction)
  expectedCriticalReferences.set("Effect", runnerPipe.effect)
  expectedCriticalReferences.set("DatabaseTransactionError", runnerPipe.databaseError)
  expectedCriticalReferences.set("PaymentsRepositoryError", runnerPipe.paymentsError)

  if (
    databaseCall.questionDotToken ||
    databaseCall.arguments.length !== 1 ||
    !databaseCall.arguments[0] ||
    !ts.isArrowFunction(databaseCall.arguments[0]) ||
    (databaseCall.arguments[0].modifiers?.length ?? 0) > 0 ||
    databaseCall.arguments[0].typeParameters ||
    databaseCall.arguments[0].type
  ) {
    violations.add("database transaction call must receive one inline executor callback")
    return [...violations].sort()
  }

  const transactionCallback = databaseCall.arguments[0]
  const transactionParameter = transactionCallback.parameters[0]
  const lifecycleCall = unwrapExpression(transactionCallback.body)

  if (
    transactionCallback.parameters.length !== 1 ||
    !transactionParameter ||
    !ts.isIdentifier(transactionParameter.name) ||
    transactionParameter.dotDotDotToken ||
    transactionParameter.questionToken ||
    transactionParameter.initializer ||
    transactionParameter.type ||
    !lifecycleCall ||
    !ts.isCallExpression(lifecycleCall) ||
    lifecycleCall.questionDotToken ||
    lifecycleCall.arguments.length !== 1 ||
    !ts.isIdentifier(lifecycleCall.expression) ||
    lifecycleCall.expression.text !== "run"
  ) {
    violations.add("database transaction callback must directly invoke the lifecycle callback")
    return [...violations].sort()
  }

  const repositories = lifecycleCall.arguments[0]

  if (
    !repositories ||
    !ts.isObjectLiteralExpression(repositories) ||
    repositories.properties.length !== 2
  ) {
    violations.add(
      "database lifecycle callback must receive exactly transaction-scoped Audit and Payments repositories"
    )
    return [...violations].sort()
  }

  const auditService = getExactPropertyInitializer(repositories, "auditService")
  const paymentsRepository = getExactPropertyInitializer(repositories, "repository")
  const auditReferences = inspectDatabaseAuditConstruction(
    auditService,
    transactionParameter.name.text,
    violations
  )
  const paymentsReference = inspectDatabasePaymentsConstruction(
    paymentsRepository,
    transactionParameter.name.text,
    violations
  )

  if (auditReferences) {
    expectedCriticalReferences.set("createAuditService", auditReferences.auditFactory)
    expectedCriticalReferences.set(
      "createDrizzleAuditEventRepository",
      auditReferences.repositoryFactory
    )
  }
  if (paymentsReference) {
    expectedCriticalReferences.set("createDrizzlePaymentsRepository", paymentsReference)
  }

  for (const name of databaseRuntimeImportOwners.keys()) {
    const references = collectValueIdentifierReferences(sourceFile, name)
    const expectedReference = expectedCriticalReferences.get(name)

    if (!expectedReference || references.length !== 1 || references[0] !== expectedReference) {
      violations.add(
        criticalDatabaseImportOwners.has(name)
          ? `critical import "${name}" may only occur at its approved direct call site`
          : `database runtime import "${name}" may only occur at its approved direct call site`
      )
    }
  }

  return [...violations].sort()
}

type DatabaseRunnerPipe = {
  readonly databaseCall: ts.CallExpression
  readonly databaseFunction: ts.Identifier
  readonly databaseError: ts.Identifier
  readonly effect: ts.Identifier
  readonly paymentsError: ts.Identifier
}

function inspectDatabaseRunnerPipe(
  body: ts.ConciseBody,
  violations: Set<string>
): DatabaseRunnerPipe | undefined {
  const expression = unwrapExpression(body)

  if (
    !expression ||
    !ts.isCallExpression(expression) ||
    expression.questionDotToken ||
    expression.arguments.length !== 1 ||
    !ts.isPropertyAccessExpression(expression.expression) ||
    expression.expression.questionDotToken ||
    expression.expression.name.text !== "pipe"
  ) {
    violations.add("database lifecycle runner must use only the exact Effect.mapError operator")
    return undefined
  }

  const receiver = unwrapExpression(expression.expression.expression)
  const operator = expression.arguments[0]

  if (
    !receiver ||
    !ts.isCallExpression(receiver) ||
    receiver.questionDotToken ||
    !ts.isIdentifier(receiver.expression) ||
    receiver.expression.text !== "runDatabaseTransactionEffect" ||
    !operator ||
    !ts.isCallExpression(operator) ||
    operator.questionDotToken ||
    operator.arguments.length !== 1 ||
    !isExactPropertyAccess(operator.expression, "Effect", "mapError")
  ) {
    violations.add("database lifecycle runner must use only the exact Effect.mapError operator")
    return undefined
  }

  const mapper = operator.arguments[0]
  const causeParameter = mapper && ts.isArrowFunction(mapper) ? mapper.parameters[0] : undefined
  const result = mapper && ts.isArrowFunction(mapper) ? unwrapExpression(mapper.body) : undefined

  if (
    !mapper ||
    !ts.isArrowFunction(mapper) ||
    (mapper.modifiers?.length ?? 0) > 0 ||
    mapper.typeParameters ||
    mapper.type ||
    mapper.parameters.length !== 1 ||
    !causeParameter ||
    !ts.isIdentifier(causeParameter.name) ||
    causeParameter.name.text !== "cause" ||
    causeParameter.dotDotDotToken ||
    causeParameter.questionToken ||
    causeParameter.initializer ||
    causeParameter.type ||
    !result ||
    !ts.isConditionalExpression(result)
  ) {
    violations.add("database lifecycle runner must use only the exact Effect.mapError operator")
    return undefined
  }

  const condition = unwrapExpression(result.condition)
  const whenTrue = unwrapExpression(result.whenTrue)
  const whenFalse = unwrapExpression(result.whenFalse)

  if (
    !condition ||
    !whenTrue ||
    !whenFalse ||
    !ts.isBinaryExpression(condition) ||
    condition.operatorToken.kind !== ts.SyntaxKind.InstanceOfKeyword ||
    !isIdentifierArgument(condition.left, "cause") ||
    !ts.isIdentifier(condition.right) ||
    condition.right.text !== "DatabaseTransactionError" ||
    !ts.isNewExpression(whenTrue) ||
    !ts.isIdentifier(whenTrue.expression) ||
    whenTrue.expression.text !== "PaymentsRepositoryError" ||
    (whenTrue.typeArguments?.length ?? 0) > 0 ||
    whenTrue.arguments?.length !== 1 ||
    !whenTrue.arguments[0] ||
    !ts.isObjectLiteralExpression(whenTrue.arguments[0]) ||
    !isExactPaymentsRepositoryErrorInput(whenTrue.arguments[0]) ||
    !isIdentifierArgument(whenFalse, "cause")
  ) {
    violations.add("database lifecycle runner must use only the exact Effect.mapError operator")
    return undefined
  }

  return {
    databaseCall: receiver,
    databaseFunction: receiver.expression,
    databaseError: condition.right,
    effect: operator.expression.expression,
    paymentsError: whenTrue.expression,
  }
}

function isExactPaymentsRepositoryErrorInput(input: ts.ObjectLiteralExpression): boolean {
  if (input.properties.length !== 2) {
    return false
  }

  const causeProperties = input.properties.filter(
    (property): property is ts.ShorthandPropertyAssignment =>
      ts.isShorthandPropertyAssignment(property) &&
      property.name.text === "cause" &&
      !property.objectAssignmentInitializer
  )
  const operation = getExactPropertyInitializer(input, "operation")

  return (
    causeProperties.length === 1 &&
    Boolean(
      operation &&
      ts.isStringLiteral(operation) &&
      operation.text === "runPaymentsLifecycleTransaction"
    )
  )
}

function inspectDatabaseAuditConstruction(
  expression: ts.Expression | undefined,
  transactionName: string,
  violations: Set<string>
):
  | {
      readonly auditFactory: ts.Identifier
      readonly repositoryFactory: ts.Identifier
    }
  | undefined {
  if (
    !expression ||
    !ts.isCallExpression(expression) ||
    expression.questionDotToken ||
    expression.arguments.length !== 1 ||
    !ts.isIdentifier(expression.expression) ||
    expression.expression.text !== "createAuditService"
  ) {
    violations.add("database Audit must be created directly from the active transaction")
    return undefined
  }

  const options = expression.arguments[0]

  if (!options || !ts.isObjectLiteralExpression(options) || options.properties.length !== 1) {
    violations.add("database Audit must be created directly from the active transaction")
    return undefined
  }

  const repositoryResolver = getExactPropertyInitializer(options, "getRepository")

  if (
    !repositoryResolver ||
    !ts.isArrowFunction(repositoryResolver) ||
    (repositoryResolver.modifiers?.length ?? 0) > 0 ||
    repositoryResolver.typeParameters ||
    repositoryResolver.type ||
    repositoryResolver.parameters.length !== 0
  ) {
    violations.add("database Audit must be created directly from the active transaction")
    return undefined
  }

  const repositoryCall = unwrapExpression(repositoryResolver.body)

  if (
    !repositoryCall ||
    !ts.isCallExpression(repositoryCall) ||
    repositoryCall.questionDotToken ||
    repositoryCall.arguments.length !== 1 ||
    !ts.isIdentifier(repositoryCall.expression) ||
    repositoryCall.expression.text !== "createDrizzleAuditEventRepository" ||
    !isIdentifierArgument(repositoryCall.arguments[0], transactionName)
  ) {
    violations.add("database Audit must be created directly from the active transaction")
    return undefined
  }

  return {
    auditFactory: expression.expression,
    repositoryFactory: repositoryCall.expression,
  }
}

function inspectDatabasePaymentsConstruction(
  expression: ts.Expression | undefined,
  transactionName: string,
  violations: Set<string>
): ts.Identifier | undefined {
  if (
    !expression ||
    !ts.isCallExpression(expression) ||
    expression.questionDotToken ||
    expression.arguments.length !== 1 ||
    !ts.isIdentifier(expression.expression) ||
    expression.expression.text !== "createDrizzlePaymentsRepository" ||
    !isIdentifierArgument(expression.arguments[0], transactionName)
  ) {
    violations.add(
      "database Payments repository must be created directly from the active transaction"
    )
    return undefined
  }

  return expression.expression
}

function getExactPropertyInitializer(
  object: ts.ObjectLiteralExpression,
  propertyName: string
): ts.Expression | undefined {
  const properties = object.properties.filter(
    (property): property is ts.PropertyAssignment =>
      ts.isPropertyAssignment(property) && isStaticPropertyName(property.name, propertyName)
  )

  return properties.length === 1 ? properties[0]?.initializer : undefined
}

function collectValueIdentifierReferences(
  sourceFile: ts.SourceFile,
  name: string
): ts.Identifier[] {
  const references: ts.Identifier[] = []
  const visit = (node: ts.Node): void => {
    if (
      ts.isIdentifier(node) &&
      node.text === name &&
      !ts.isImportSpecifier(node.parent) &&
      !isIdentifierBinding(node) &&
      isValueIdentifierReference(node)
    ) {
      references.push(node)
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return references
}

function collectForbiddenModuleLoadShapes(
  source: string,
  fileName: string,
  rootDirectory: string
): string[] {
  const sourceFile = createSourceFile(source, fileName)
  const violations = new Set<string>()
  const visit = (node: ts.Node): void => {
    if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      violations.add("import-equals module loads are forbidden")
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      violations.add("dynamic module loads are forbidden")
    } else if (ts.isCallExpression(node) && isRequireLikeCallee(node.expression)) {
      violations.add("CommonJS module loads are forbidden")
    } else if (ts.isImportTypeNode(node)) {
      violations.add("inline import-type module loads are forbidden")
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier) &&
      !isAllowedLocalTransactionImport({
        filePath: fileName,
        rootDirectory,
        specifier: node.moduleSpecifier.text,
      })
    ) {
      violations.add("external re-exports are forbidden")
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return [...violations]
}

function collectImportSpecifiers(source: string, fileName: string): string[] {
  const sourceFile = createSourceFile(source, fileName)
  const specifiers: string[] = []
  const addStaticSpecifier = (node: ts.Node | undefined) => {
    if (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) {
      specifiers.push(node.text)
    }
  }
  const addRuntimeSpecifier = (
    moduleLoad: "dynamic import" | "require",
    node: ts.Expression | undefined
  ) => {
    const specifier = evaluateStaticString(node)

    specifiers.push(specifier ?? `<unresolved ${moduleLoad}: ${describeExpressionKind(node)}>`)
  }
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      addStaticSpecifier(node.moduleSpecifier)
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      addStaticSpecifier(node.moduleReference.expression)
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      addRuntimeSpecifier("dynamic import", node.arguments[0])
    } else if (ts.isCallExpression(node) && isRequireLikeCallee(node.expression)) {
      addRuntimeSpecifier("require", node.arguments[0])
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      addStaticSpecifier(node.argument.literal)
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return specifiers
}

function collectForbiddenCommonJsRequireUses(source: string, fileName: string): string[] {
  const uses = new Set<string>()
  const sourceFile = createSourceFile(source, fileName)
  const visit = (node: ts.Node): void => {
    if (
      (ts.isIdentifier(node) && node.text === "require") ||
      (ts.isElementAccessExpression(node) &&
        evaluateStaticString(node.argumentExpression) === "require")
    ) {
      uses.add("require")
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return [...uses]
}

function inspectLifecycleCallbacks(
  source: string,
  expectedCallbackCount: number,
  fileName: string
): string[] {
  const sourceFile = createSourceFile(source, fileName)
  const violations = new Set<string>()
  const lifecycleCalls: ts.CallExpression[] = []
  const recognizedAccessorOccurrences = new Set<ts.Node>()
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === lifecycleTransactionAccessor
    ) {
      lifecycleCalls.push(node)
      recognizedAccessorOccurrences.add(node.expression)
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  for (const occurrence of collectSemanticNamedOccurrences(
    sourceFile,
    lifecycleTransactionAccessor
  )) {
    if (!recognizedAccessorOccurrences.has(occurrence)) {
      violations.add(
        "lifecycle accessor may only occur in a direct runLifecycleTransactionEffect call"
      )
    }
  }

  if (lifecycleCalls.length !== expectedCallbackCount) {
    violations.add(
      `expected ${String(expectedCallbackCount)} lifecycle callback(s), found ${String(lifecycleCalls.length)}`
    )
  }

  for (const call of lifecycleCalls) {
    inspectLifecycleCallback(sourceFile, call, violations)
  }

  return [...violations].sort()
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
  violations: Set<string>
): void {
  const callbackShape = getExactLifecycleCallbackShape(lifecycleCall)

  if (!callbackShape) {
    violations.add(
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
    violations.add("lifecycle callback must not shadow auditService or repository")
  }

  inspectLifecycleCallbackBody(sourceFile, callbackShape, violations)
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

function inspectLifecycleCallbackBody(
  sourceFile: ts.SourceFile,
  callbackShape: LifecycleCallbackShape,
  violations: Set<string>
): void {
  const visit = (node: ts.Node): void => {
    if (ts.isNewExpression(node) && !isApprovedCallbackConstructor(sourceFile, node)) {
      violations.add(
        `lifecycle callback constructor "${node.expression.getText(sourceFile)}" is not approved`
      )
    }

    if (
      ts.isIdentifier(node) &&
      !isIdentifierBinding(node) &&
      isValueIdentifierReference(node) &&
      (node.text === "auditService" || node.text === "repository") &&
      !isApprovedCallbackServiceReference(sourceFile, node)
    ) {
      violations.add(`callback ${node.text} may only be used by an approved direct callback call`)
    }

    if (
      ts.isYieldExpression(node) &&
      node.asteriskToken &&
      (!node.expression || !ts.isCallExpression(node.expression))
    ) {
      violations.add("lifecycle callback yield* operands must be direct calls")
    }

    if (ts.isCallExpression(node)) {
      if (node === callbackShape.effectGenCall) {
        if (!hasExactNamedImport(sourceFile, "Effect", "effect")) {
          violations.add("lifecycle callback Effect.gen must use the direct Effect import")
        }
      } else {
        inspectLifecycleCallbackCall(sourceFile, node, violations)

        if (!isDirectYieldedCall(node)) {
          violations.add("lifecycle callback calls must be yielded directly")
        }
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(callbackShape.effectGenCall)
}

function isApprovedCallbackConstructor(
  sourceFile: ts.SourceFile,
  expression: ts.NewExpression
): boolean {
  if (!ts.isIdentifier(expression.expression)) {
    return false
  }

  const owner = callbackConstructorOwners.get(expression.expression.text)

  return owner !== undefined && hasExactNamedImport(sourceFile, expression.expression.text, owner)
}

function isApprovedCallbackServiceReference(
  sourceFile: ts.SourceFile,
  node: ts.Identifier
): boolean {
  const parent = node.parent

  if (node.text === "repository") {
    if (
      ts.isPropertyAccessExpression(parent) &&
      parent.expression === node &&
      !parent.questionDotToken &&
      allowedLifecycleRepositoryMethods.has(parent.name.text) &&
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
      allowedCallbackRepositoryHelpers.has(parent.expression.text) &&
      hasExactNamedImport(sourceFile, parent.expression.text, "./link-guards.js")
    )
  }

  return (
    node.text === "auditService" &&
    ts.isCallExpression(parent) &&
    parent.arguments[0] === node &&
    ts.isIdentifier(parent.expression) &&
    allowedCallbackAuditHelpers.has(parent.expression.text) &&
    hasExactNamedImport(sourceFile, parent.expression.text, "../audit/index.js")
  )
}

function inspectLifecycleCallbackCall(
  sourceFile: ts.SourceFile,
  call: ts.CallExpression,
  violations: Set<string>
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
    allowedLifecycleRepositoryMethods.has(call.expression.name.text)
  ) {
    return
  }

  if (ts.isIdentifier(call.expression) && !call.questionDotToken) {
    const callee = call.expression.text

    if (
      allowedCallbackRepositoryHelpers.has(callee) &&
      hasExactNamedImport(sourceFile, callee, "./link-guards.js")
    ) {
      if (!isIdentifierArgument(call.arguments[0], "repository")) {
        violations.add(`${callee} must receive callback repository as its first argument`)
      }
      return
    }

    if (
      allowedCallbackAuditHelpers.has(callee) &&
      hasExactNamedImport(sourceFile, callee, "../audit/index.js")
    ) {
      if (!isIdentifierArgument(call.arguments[0], "auditService")) {
        violations.add(`${callee} must receive callback auditService as its first argument`)
      }
      return
    }
  }

  violations.add(`lifecycle callback call "${call.expression.getText(sourceFile)}" is not approved`)
}

function inspectLifecycleFixture(body: string, prelude = "", extraImport = ""): string[] {
  return inspectLifecycleCallbacks(
    `
      import { Effect } from "effect"
      ${extraImport}

      export function createFixture(stripeProvider: unknown) {
        const runLifecycleTransactionEffect = null as never
        ${prelude}

        return runLifecycleTransactionEffect(({ auditService, repository }) =>
          Effect.gen(function* () {
            ${body}
          })
        )
      }
    `,
    1,
    "fixture.ts"
  )
}

function collectSemanticNamedOccurrences(sourceFile: ts.SourceFile, name: string): ts.Node[] {
  const occurrences = new Set<ts.Node>()
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && node.text === name && !isIdentifierBinding(node)) {
      if (
        isValueIdentifierReference(node) ||
        (ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)
      ) {
        occurrences.add(node)
      }
    } else if (
      (ts.isElementAccessExpression(node) || ts.isComputedPropertyName(node)) &&
      evaluateStaticString(
        ts.isElementAccessExpression(node) ? node.argumentExpression : node.expression
      ) === name
    ) {
      occurrences.add(node)
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return [...occurrences]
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

function isValueIdentifierReference(node: ts.Identifier): boolean {
  const parent = node.parent

  return !(
    (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
    ((ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent)) && parent.name === node)
  )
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

function isExactPropertyAccess(
  expression: ts.Expression,
  rootName: string,
  propertyName: string
): expression is ts.PropertyAccessExpression & { readonly expression: ts.Identifier } {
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

function hasExactDatabaseImportSurface(sourceFile: ts.SourceFile): boolean {
  const imports = sourceFile.statements.filter(ts.isImportDeclaration)

  if (imports.length !== expectedDatabaseImports.length) {
    return false
  }

  return expectedDatabaseImports.every((expected) => {
    const matches = imports.filter(
      (statement) =>
        ts.isStringLiteral(statement.moduleSpecifier) &&
        statement.moduleSpecifier.text === expected.specifier
    )
    const statement = matches[0]
    const importClause = statement?.importClause
    const bindings = importClause?.namedBindings
    const importIsTypeOnly = importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword

    if (
      matches.length !== 1 ||
      !importClause ||
      importIsTypeOnly !== expected.typeOnly ||
      importClause.name ||
      !bindings ||
      !ts.isNamedImports(bindings) ||
      bindings.elements.some(
        (element) =>
          Boolean(element.isTypeOnly) ||
          Boolean(element.propertyName) ||
          element.name.text !== (element.propertyName?.text ?? element.name.text)
      )
    ) {
      return false
    }

    return (
      bindings.elements
        .map((element) => element.name.text)
        .sort()
        .join("\n") === [...expected.names].sort().join("\n")
    )
  })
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

function isStaticPropertyName(name: ts.PropertyName, expected: string): boolean {
  return (
    (ts.isIdentifier(name) ||
      ts.isStringLiteral(name) ||
      ts.isNoSubstitutionTemplateLiteral(name)) &&
    name.text === expected
  )
}

function isIdentifierArgument(argument: ts.Expression | undefined, expectedName: string): boolean {
  return Boolean(argument && ts.isIdentifier(argument) && argument.text === expectedName)
}

function unwrapExpression(node: ts.ConciseBody): ts.Expression | undefined {
  if (ts.isBlock(node)) {
    return undefined
  }

  let expression = node

  while (
    ts.isParenthesizedExpression(expression) ||
    ts.isAsExpression(expression) ||
    ts.isTypeAssertionExpression(expression) ||
    ts.isNonNullExpression(expression) ||
    ts.isSatisfiesExpression(expression)
  ) {
    expression = expression.expression
  }

  return expression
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

function describeExpressionKind(expression: ts.Expression | undefined): string {
  if (!expression) {
    return "missing specifier"
  }
  if (ts.isIdentifier(expression)) {
    return "identifier expression"
  }
  if (ts.isTemplateExpression(expression)) {
    return "template expression"
  }
  if (ts.isCallExpression(expression)) {
    return "call expression"
  }

  return "non-literal expression"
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

function isAllowedLocalTransactionImport(input: {
  readonly filePath: string
  readonly rootDirectory: string
  readonly specifier: string
}): boolean {
  if (!input.specifier.startsWith(".")) {
    return false
  }

  const importedPath = resolve(dirname(input.filePath), input.specifier)
  const importedRelativePath = relative(input.rootDirectory, importedPath)

  return (
    importedRelativePath !== ".." &&
    !importedRelativePath.startsWith(`..${sep}`) &&
    !isAbsolute(importedRelativePath) &&
    allowedLocalTransactionImports.has(importedRelativePath.replaceAll("\\", "/"))
  )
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

  return !isAllowedLocalTransactionImport(input)
}

function createSourceFile(source: string, fileName: string): ts.SourceFile {
  return ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  )
}
