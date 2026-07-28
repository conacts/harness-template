import { readFileSync, readdirSync, statSync } from "node:fs"
import { dirname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

import ts from "typescript"
import { describe, expect, it } from "vitest"

const transactionDirectory = dirname(fileURLToPath(import.meta.url))
const serviceDirectory = dirname(transactionDirectory)
const aiSourceDirectory = dirname(serviceDirectory)
const lifecycleHostPath = join(aiSourceDirectory, "generation-lifecycle.ts")
const lifecycleRunnerName = "runLifecycleTransactionEffect"
const registeredLifecycleHosts = new Map([["generation-lifecycle.ts", 3]])

const allowedTransactionImports: Readonly<Record<string, ReadonlySet<string>>> = {
  "database.ts": new Set([
    "../../errors.js",
    "../../repository.js",
    "./types.js",
    "@repo/audit",
    "@repo/db/transaction",
    "effect",
  ]),
  "direct.ts": new Set(["../../repository.js", "./types.js", "effect"]),
  "factory.ts": new Set(["./database.js", "./direct.js", "./types.js"]),
  "index.ts": new Set(["./factory.js", "./types.js"]),
  "types.ts": new Set(["../../errors.js", "../../repository.js", "@repo/audit", "effect"]),
}

const allowedLifecycleHostImports = new Set([
  "./audit/index.js",
  "./errors.js",
  "./metadata.js",
  "./operations.js",
  "./provider.js",
  "./repository.js",
  "./service/transactions/index.js",
  "@repo/db/schema",
  "effect",
])

const expectedLifecycleHostImportSignatures = new Set([
  "./audit/index.js|type:AiAuditContext",
  "./audit/index.js|value:recordAiGenerationCompletedAuditEffect,value:recordAiGenerationFailedAuditEffect,value:recordAiGenerationStartedAuditEffect",
  "./errors.js|type:AiRepositoryError,type:AiServiceError,value:AiGenerationNotFoundError,value:AiInputError,value:AiProviderError",
  "./metadata.js|value:snapshotAiGenerationMetadata",
  "./operations.js|type:AiOperationKind,type:AiOperationMode",
  "./provider.js|type:AiTokenUsage",
  "./repository.js|type:AiGenerationRecord,type:AiGenerationRepository",
  "./service/transactions/index.js|type:RunAiLifecycleTransactionEffect",
  "@repo/db/schema|type:AiGenerationMetadata",
  "effect|value:Effect",
])

const allowedRepositoryCalls = new Set([
  "aiWorkspaceBelongsToOrganizationEffect",
  "completeGenerationEffect",
  "createGenerationEffect",
  "failGenerationEffect",
])

const allowedAuditCalls = new Set([
  "recordAiGenerationCompletedAuditEffect",
  "recordAiGenerationFailedAuditEffect",
  "recordAiGenerationStartedAuditEffect",
])

const allowedEffectCalls = new Set(["fail", "gen"])
const allowedCallbackConstructors = new Set(["AiGenerationNotFoundError", "AiInputError"])
const forbiddenCallbackBindings = new Set([
  "args",
  "createGenerationId",
  "dependencies",
  "now",
  "provider",
  "resolveRepositoryEffect",
  "rootRepository",
  "schema",
])

type ModuleReference = {
  readonly kind: "dynamic-import" | "import" | "import-type" | "require"
  readonly specifier: string | null
}

type ProductionSource = {
  readonly fileName: string
  readonly relativePath: string
  readonly source: string
}

describe("AI service transaction boundary", () => {
  it("keeps transaction infrastructure on its explicit import allowlist", () => {
    expect(collectTransactionImportViolations(transactionDirectory)).toEqual([])
  })

  it("keeps all three lifecycle callbacks on the narrow persistence boundary", () => {
    expect(
      inspectLifecycleHostSource(readFileSync(lifecycleHostPath, "utf8"), {
        enforceExactImports: true,
        expectedLifecycleCalls: 3,
        fileName: "generation-lifecycle.ts",
      })
    ).toEqual([])
  })

  it("registers every production lifecycle host across the AI package", () => {
    expect(
      collectLifecycleHostCensusViolations(collectProductionSources(aiSourceDirectory))
    ).toEqual([])
  })

  it("rejects an unregistered lifecycle host in a second production file", () => {
    const violations = collectLifecycleHostCensusViolations([
      {
        fileName: "generation-lifecycle.ts",
        relativePath: "generation-lifecycle.ts",
        source: `
          args.runLifecycleTransactionEffect(firstCallback)
          args.runLifecycleTransactionEffect(secondCallback)
          args.runLifecycleTransactionEffect(thirdCallback)
        `,
      },
      {
        fileName: "hidden-lifecycle.ts",
        relativePath: "hidden-lifecycle.ts",
        source: `
          export const hiddenLifecycle = (runLifecycleTransactionEffect: LifecycleRunner) =>
            runLifecycleTransactionEffect(hiddenCallback)
        `,
      },
    ])

    expect(violations).toEqual([
      "hidden-lifecycle.ts: unregistered lifecycle host with 1 direct call(s)",
    ])
  })

  it("rejects a provider call from a lifecycle callback", () => {
    const violations = inspectLifecycleFixture(`
      return yield* provider.generateTextEffect({ prompt: "unsafe" })
    `)

    expect(violations.some((violation) => violation.includes("provider.generateTextEffect"))).toBe(
      true
    )
  })

  it("rejects helper laundering from a lifecycle callback", () => {
    const violations = inspectLifecycleFixture(
      `
        return yield* invokeProvider()
      `,
      `
        const invokeProvider = () => provider.generateTextEffect({ prompt: "unsafe" })
      `
    )

    expect(violations.some((violation) => violation.includes("invokeProvider"))).toBe(true)
  })

  it("rejects dynamic imports and unresolved require calls", () => {
    const violations = inspectLifecycleFixture(`
      void import("./providers/runtime.js")
      const runtimeModule = require(moduleName)
      void runtimeModule
      return yield* repository.createGenerationEffect(createGenerationInput)
    `)

    expect(violations.some((violation) => violation.includes("dynamic import"))).toBe(true)
    expect(violations.some((violation) => violation.includes("unresolved require"))).toBe(true)
  })

  it("rejects root-only repository reads from a lifecycle callback", () => {
    const violations = inspectLifecycleFixture(`
      return yield* repository.aiGenerationBelongsToScopeEffect(scopeInput)
    `)

    expect(
      violations.some((violation) =>
        violation.includes("repository.aiGenerationBelongsToScopeEffect")
      )
    ).toBe(true)
  })

  it("requires every Audit recorder to receive the callback-scoped Audit service", () => {
    const violations = inspectLifecycleFixture(`
      return yield* recordAiGenerationStartedAuditEffect(rootAuditService, {
        generation,
      })
    `)

    expect(
      violations.some(
        (violation) =>
          violation.includes("forbidden callback call") &&
          violation.includes("recordAiGenerationStartedAuditEffect")
      )
    ).toBe(true)
  })

  it("rejects retained Effects and property getters yielded from callbacks", () => {
    const violations = inspectLifecycleFixture(
      `
        yield* retainedProviderEffect
        return yield* retainedCapability.effect
      `,
      `
        const retainedProviderEffect = provider.generateTextEffect({ prompt: "unsafe" })
        const retainedCapability = {
          get effect() {
            return provider.generateTextEffect({ prompt: "unsafe" })
          },
        }
      `
    )

    expect(violations.some((violation) => violation.includes("yielded Effect"))).toBe(true)
    expect(
      violations.some(
        (violation) =>
          violation.includes("forbidden callback property access") &&
          violation.includes("retainedCapability.effect")
      )
    ).toBe(true)
  })

  it("rejects repository, Audit, Effect, and recorder binding shadows", () => {
    const violations = inspectLifecycleFixture(`
      const repository = rootRepository
      const auditService = rootAuditService
      const recordAiGenerationStartedAuditEffect = invokeProvider
      yield* recordAiGenerationStartedAuditEffect(auditService, { generation })
      return yield* repository.createGenerationEffect(createGenerationInput)
    `)

    expect(
      violations.some(
        (violation) =>
          violation.includes('protected transaction binding "repository"') &&
          violation.includes("shadow")
      )
    ).toBe(true)
    expect(
      violations.some(
        (violation) =>
          violation.includes('protected transaction binding "auditService"') &&
          violation.includes("shadow")
      )
    ).toBe(true)
    expect(
      violations.some(
        (violation) =>
          violation.includes('"recordAiGenerationStartedAuditEffect"') &&
          violation.includes("shadow")
      )
    ).toBe(true)
  })

  it("rejects aliased, computed, reflected, and optional lifecycle runner access", () => {
    const violations = inspectLifecycleHostSource(
      `
        function fixture(args: LifecycleArgs) {
          const runner = args.runLifecycleTransactionEffect
          const key = "runLifecycle" + "TransactionEffect"
          void args[key]
          void Reflect.get(args, lifecycleRunnerName)
          return args.runLifecycleTransactionEffect?.(({ auditService, repository }) =>
            Effect.gen(function* () {
              return yield* repository.createGenerationEffect(createGenerationInput)
            })
          )
        }
      `,
      {
        expectedLifecycleCalls: 1,
        fileName: "fixture.ts",
        inspectImports: false,
      }
    )

    expect(violations.some((violation) => violation.includes("direct call on args"))).toBe(true)
    expect(violations.some((violation) => violation.includes("computed access on args"))).toBe(true)
    expect(violations.some((violation) => violation.includes("Reflect.get"))).toBe(true)
  })
})

function inspectLifecycleFixture(callbackBody: string, prelude = ""): string[] {
  return inspectLifecycleHostSource(
    `
      import { Effect } from "effect"

      ${prelude}

      function fixture(args: LifecycleArgs) {
        return args.runLifecycleTransactionEffect(({ auditService, repository }) =>
          Effect.gen(function* () {
            ${callbackBody}
          })
        )
      }
    `,
    {
      expectedLifecycleCalls: 1,
      fileName: "fixture.ts",
    }
  )
}

function collectTransactionImportViolations(rootDirectory: string): string[] {
  const violations: string[] = []
  const observedPaths = new Set<string>()

  for (const { fileName, relativePath, source } of collectProductionSources(rootDirectory)) {
    observedPaths.add(relativePath)
    const allowedImports = allowedTransactionImports[relativePath]

    if (!allowedImports) {
      violations.push(`${relativePath}: transaction source is missing an import allowlist`)
      continue
    }

    for (const reference of collectModuleReferences(source, fileName)) {
      if (reference.kind === "dynamic-import") {
        violations.push(`${relativePath}: dynamic import is forbidden`)
        continue
      }

      if (reference.kind === "require") {
        violations.push(
          `${relativePath}: ${reference.specifier === null ? "unresolved " : ""}require is forbidden`
        )
        continue
      }

      if (
        reference.specifier === null ||
        reference.specifier.length === 0 ||
        !allowedImports.has(reference.specifier)
      ) {
        violations.push(
          `${relativePath}: ${reference.kind} of ${JSON.stringify(reference.specifier)} is not allowed`
        )
      }
    }
  }

  for (const expectedPath of Object.keys(allowedTransactionImports)) {
    if (!observedPaths.has(expectedPath)) {
      violations.push(`${expectedPath}: allowlisted transaction source is missing`)
    }
  }

  return violations.sort()
}

function collectProductionSources(
  rootDirectory: string,
  directory = rootDirectory
): ProductionSource[] {
  const sources: ProductionSource[] = []

  for (const entry of readdirSync(directory).sort()) {
    const filePath = join(directory, entry)
    const stat = statSync(filePath)

    if (stat.isDirectory()) {
      sources.push(...collectProductionSources(rootDirectory, filePath))
      continue
    }

    if (!entry.endsWith(".ts") || entry.endsWith(".test.ts")) {
      continue
    }

    sources.push({
      fileName: filePath,
      relativePath: relative(rootDirectory, filePath).replaceAll("\\", "/"),
      source: readFileSync(filePath, "utf8"),
    })
  }

  return sources
}

function collectLifecycleHostCensusViolations(sources: readonly ProductionSource[]): string[] {
  const observedHostCounts = new Map<string, number>()
  const violations: string[] = []

  for (const source of sources) {
    const callCount = countDirectLifecycleCalls(source)

    if (callCount > 0) {
      observedHostCounts.set(source.relativePath, callCount)
    }
  }

  for (const [relativePath, callCount] of observedHostCounts) {
    const expectedCallCount = registeredLifecycleHosts.get(relativePath)

    if (expectedCallCount === undefined) {
      violations.push(
        `${relativePath}: unregistered lifecycle host with ${String(callCount)} direct call(s)`
      )
    } else if (callCount !== expectedCallCount) {
      violations.push(
        `${relativePath}: expected ${String(expectedCallCount)} direct lifecycle call(s), found ${String(callCount)}`
      )
    }
  }

  for (const [relativePath, expectedCallCount] of registeredLifecycleHosts) {
    if (!observedHostCounts.has(relativePath)) {
      violations.push(
        `${relativePath}: registered lifecycle host is missing its ${String(expectedCallCount)} direct call(s)`
      )
    }
  }

  return violations.sort()
}

function countDirectLifecycleCalls(source: ProductionSource): number {
  const sourceFile = createSourceFile(source.fileName, source.source)
  let callCount = 0
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression

      if (
        (ts.isIdentifier(callee) && callee.text === lifecycleRunnerName) ||
        (ts.isPropertyAccessExpression(callee) && callee.name.text === lifecycleRunnerName)
      ) {
        callCount += 1
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return callCount
}

function collectModuleReferences(source: string, fileName = "source.ts"): ModuleReference[] {
  const references: ModuleReference[] = []
  const sourceFile = createSourceFile(fileName, source)
  const addReference = (
    kind: ModuleReference["kind"],
    expression: ts.Expression | ts.TypeNode | undefined
  ) => {
    references.push({
      kind,
      specifier: getStaticString(expression),
    })
  }
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      addReference("import", node.moduleSpecifier)
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      addReference("require", node.moduleReference.expression)
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      addReference("import-type", node.argument.literal)
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      addReference("dynamic-import", node.arguments[0])
    } else if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "require"
    ) {
      addReference("require", node.arguments[0])
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return references
}

function inspectLifecycleHostSource(
  source: string,
  options: {
    readonly enforceExactImports?: boolean
    readonly expectedLifecycleCalls: number
    readonly fileName: string
    readonly inspectImports?: boolean
  }
): string[] {
  const sourceFile = createSourceFile(options.fileName, source)
  const violations = new Set<string>()
  const lifecycleCalls = new Set<ts.CallExpression>()
  const addViolation = (node: ts.Node, message: string) => {
    const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile))

    violations.add(`${options.fileName}:${String(line + 1)} ${message}`)
  }

  if (options.inspectImports !== false) {
    for (const reference of collectModuleReferences(source, options.fileName)) {
      if (reference.kind === "dynamic-import") {
        addViolation(sourceFile, "dynamic import is forbidden in the lifecycle host")
      } else if (reference.kind === "require") {
        addViolation(
          sourceFile,
          `${reference.specifier === null ? "unresolved " : ""}require is forbidden in the lifecycle host`
        )
      } else if (
        reference.specifier === null ||
        reference.specifier.length === 0 ||
        !allowedLifecycleHostImports.has(reference.specifier)
      ) {
        addViolation(
          sourceFile,
          `${reference.kind} of ${JSON.stringify(reference.specifier)} is not allowed in the lifecycle host`
        )
      }
    }

    if (options.enforceExactImports === true) {
      const actualSignatures = collectStaticImportSignatures(sourceFile)
      const unexpected = actualSignatures.filter(
        (signature) => !expectedLifecycleHostImportSignatures.has(signature)
      )
      const missing = [...expectedLifecycleHostImportSignatures].filter(
        (signature) => !actualSignatures.includes(signature)
      )

      if (
        unexpected.length > 0 ||
        missing.length > 0 ||
        actualSignatures.length !== expectedLifecycleHostImportSignatures.size
      ) {
        addViolation(
          sourceFile,
          [
            "static imports must match the lifecycle-host allowlist",
            unexpected.length > 0 ? `unexpected: ${unexpected.join("; ")}` : undefined,
            missing.length > 0 ? `missing: ${missing.join("; ")}` : undefined,
          ]
            .filter((part) => part !== undefined)
            .join(" — ")
        )
      }
    }
  }

  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAccessExpression(node) && node.name.text === lifecycleRunnerName) {
      if (isDirectLifecycleRunnerCall(node)) {
        lifecycleCalls.add(node.parent)
      } else if (isApprovedLifecycleRunnerPassThrough(node)) {
        // The orchestration function passes the runner to the two lifecycle helpers
        // that own the three audited persistence callbacks.
      } else {
        addViolation(
          node,
          `${lifecycleRunnerName} must only appear as a non-optional direct call on args`
        )
      }
    }

    if (
      ts.isElementAccessExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "args"
    ) {
      addViolation(node, "computed access on args is forbidden")
    }

    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === "Reflect" &&
      node.expression.name.text === "get" &&
      node.arguments[0] &&
      ts.isIdentifier(node.arguments[0]) &&
      node.arguments[0].text === "args"
    ) {
      addViolation(node, "Reflect.get access on args is forbidden")
    }

    if (
      ts.isBindingElement(node) &&
      [node.name, node.propertyName].some(
        (name) => name !== undefined && ts.isIdentifier(name) && name.text === lifecycleRunnerName
      )
    ) {
      addViolation(node, `${lifecycleRunnerName} must not be destructured or aliased`)
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  for (const call of lifecycleCalls) {
    inspectLifecycleCallback(call, sourceFile, addViolation)
  }

  if (lifecycleCalls.size !== options.expectedLifecycleCalls) {
    addViolation(
      sourceFile,
      `expected ${String(options.expectedLifecycleCalls)} direct lifecycle call(s), found ${String(lifecycleCalls.size)}`
    )
  }

  return [...violations].sort()
}

function isApprovedLifecycleRunnerPassThrough(expression: ts.PropertyAccessExpression): boolean {
  if (
    !ts.isIdentifier(expression.expression) ||
    expression.expression.text !== "args" ||
    expression.questionDotToken ||
    !ts.isPropertyAssignment(expression.parent) ||
    expression.parent.initializer !== expression ||
    getPropertyNameText(expression.parent.name) !== lifecycleRunnerName ||
    !ts.isObjectLiteralExpression(expression.parent.parent)
  ) {
    return false
  }

  const objectLiteral = expression.parent.parent
  const call = objectLiteral.parent

  return Boolean(
    ts.isCallExpression(call) &&
    call.arguments.includes(objectLiteral) &&
    ts.isIdentifier(call.expression) &&
    (call.expression.text === "completeGenerationEffect" ||
      call.expression.text === "markGenerationFailedEffect")
  )
}

function isDirectLifecycleRunnerCall(
  expression: ts.PropertyAccessExpression
): expression is ts.PropertyAccessExpression & { readonly parent: ts.CallExpression } {
  return Boolean(
    ts.isIdentifier(expression.expression) &&
    expression.expression.text === "args" &&
    !expression.questionDotToken &&
    ts.isCallExpression(expression.parent) &&
    expression.parent.expression === expression &&
    !expression.parent.questionDotToken
  )
}

function getPropertyNameText(name: ts.PropertyName): string | null {
  if (
    ts.isIdentifier(name) ||
    ts.isStringLiteral(name) ||
    ts.isNumericLiteral(name) ||
    ts.isNoSubstitutionTemplateLiteral(name)
  ) {
    return name.text
  }

  return null
}

function inspectLifecycleCallback(
  lifecycleCall: ts.CallExpression,
  sourceFile: ts.SourceFile,
  addViolation: (node: ts.Node, message: string) => void
): void {
  const callback = lifecycleCall.arguments[0]

  if (
    !callback ||
    (!ts.isArrowFunction(callback) && !ts.isFunctionExpression(callback)) ||
    callback.parameters.length !== 1 ||
    !isExactLifecycleParameter(callback.parameters[0])
  ) {
    addViolation(
      lifecycleCall,
      "lifecycle call must receive ({ auditService, repository }) as its only callback parameter"
    )
    return
  }

  const protectedBindings = new Set(["Effect", "auditService", "repository", ...allowedAuditCalls])

  for (const binding of collectDeclaredBindings(callback.body)) {
    if (protectedBindings.has(binding.name)) {
      addViolation(
        binding.node,
        `callback declaration must not shadow protected transaction binding "${binding.name}"`
      )
    }
  }

  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && forbiddenCallbackBindings.has(node.text)) {
      addViolation(node, `callback must not reference raw dependency binding "${node.text}"`)
    }

    if (
      ts.isVariableDeclaration(node) &&
      node.initializer &&
      ts.isIdentifier(node.initializer) &&
      (node.initializer.text === "repository" || node.initializer.text === "auditService")
    ) {
      addViolation(node, `callback must not alias ${node.initializer.text}`)
    }

    if (ts.isElementAccessExpression(node)) {
      addViolation(node, "computed property access is forbidden inside lifecycle callbacks")
    }

    if (ts.isPropertyAccessExpression(node) && !isAllowedCallbackPropertyAccess(node)) {
      addViolation(node, `forbidden callback property access: ${formatNode(node, sourceFile)}`)
    }

    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isIdentifier(node.left) &&
      protectedBindings.has(node.left.text)
    ) {
      addViolation(
        node,
        `callback must not assign protected transaction binding "${node.left.text}"`
      )
    }

    if (ts.isNewExpression(node)) {
      const constructorName = ts.isIdentifier(node.expression) ? node.expression.text : null

      if (
        constructorName === null ||
        constructorName.length === 0 ||
        !allowedCallbackConstructors.has(constructorName)
      ) {
        addViolation(node, `forbidden callback constructor: ${formatNode(node, sourceFile)}`)
      }
    }

    if (ts.isCallExpression(node)) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        addViolation(node, "dynamic import is forbidden inside lifecycle callbacks")
      } else if (ts.isIdentifier(node.expression) && node.expression.text === "require") {
        addViolation(
          node,
          `${getStaticString(node.arguments[0]) === null ? "unresolved " : ""}require is forbidden inside lifecycle callbacks`
        )
      } else if (!isAllowedCallbackCall(node)) {
        addViolation(node, `forbidden callback call: ${formatNode(node, sourceFile)}`)
      }
    }

    if (
      ts.isYieldExpression(node) &&
      node.asteriskToken &&
      (!node.expression ||
        !ts.isCallExpression(node.expression) ||
        !isAllowedCallbackCall(node.expression))
    ) {
      addViolation(
        node,
        `yielded Effect must come from an allowed callback call: ${formatNode(node, sourceFile)}`
      )
    }

    ts.forEachChild(node, visit)
  }

  visit(callback.body)
}

function isExactLifecycleParameter(parameter: ts.ParameterDeclaration | undefined): boolean {
  if (
    !parameter ||
    parameter.dotDotDotToken ||
    parameter.initializer ||
    !ts.isObjectBindingPattern(parameter.name) ||
    parameter.name.elements.length !== 2
  ) {
    return false
  }

  const names: string[] = []

  for (const element of parameter.name.elements) {
    if (
      element.dotDotDotToken ||
      element.initializer ||
      element.propertyName ||
      !ts.isIdentifier(element.name)
    ) {
      return false
    }

    names.push(element.name.text)
  }

  return names.sort().join(",") === "auditService,repository"
}

function isAllowedCallbackCall(call: ts.CallExpression): boolean {
  if (ts.isIdentifier(call.expression)) {
    const auditServiceArgument = call.arguments[0]

    return (
      allowedAuditCalls.has(call.expression.text) &&
      call.arguments.length === 2 &&
      auditServiceArgument !== undefined &&
      ts.isIdentifier(auditServiceArgument) &&
      auditServiceArgument.text === "auditService"
    )
  }

  if (!ts.isPropertyAccessExpression(call.expression) || call.expression.questionDotToken) {
    return false
  }

  const owner = call.expression.expression
  const member = call.expression.name.text

  if (!ts.isIdentifier(owner)) {
    return false
  }

  if (owner.text === "Effect") {
    return allowedEffectCalls.has(member)
  }

  if (owner.text === "repository") {
    return allowedRepositoryCalls.has(member)
  }

  return false
}

function isAllowedCallbackPropertyAccess(expression: ts.PropertyAccessExpression): boolean {
  return Boolean(
    ts.isCallExpression(expression.parent) &&
    expression.parent.expression === expression &&
    isAllowedCallbackCall(expression.parent)
  )
}

function collectDeclaredBindings(root: ts.Node): Array<{
  readonly name: string
  readonly node: ts.Identifier
}> {
  const bindings: Array<{
    readonly name: string
    readonly node: ts.Identifier
  }> = []
  const addBindingName = (name: ts.BindingName | undefined) => {
    if (!name) {
      return
    }

    if (ts.isIdentifier(name)) {
      bindings.push({
        name: name.text,
        node: name,
      })
      return
    }

    for (const element of name.elements) {
      if (ts.isBindingElement(element)) {
        addBindingName(element.name)
      }
    }
  }
  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) || ts.isParameter(node)) {
      addBindingName(node.name)
    } else if (
      (ts.isFunctionDeclaration(node) ||
        ts.isFunctionExpression(node) ||
        ts.isClassDeclaration(node) ||
        ts.isClassExpression(node) ||
        ts.isEnumDeclaration(node)) &&
      node.name
    ) {
      bindings.push({
        name: node.name.text,
        node: node.name,
      })
    } else if (ts.isCatchClause(node)) {
      addBindingName(node.variableDeclaration?.name)
    }

    ts.forEachChild(node, visit)
  }

  visit(root)

  return bindings
}

function createSourceFile(fileName: string, source: string): ts.SourceFile {
  return ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
}

function collectStaticImportSignatures(sourceFile: ts.SourceFile): string[] {
  return sourceFile.statements
    .filter(ts.isImportDeclaration)
    .map((declaration) => getStaticImportSignature(declaration))
    .sort()
}

function getStaticImportSignature(declaration: ts.ImportDeclaration): string {
  const moduleSpecifier = getStaticString(declaration.moduleSpecifier)
  const importClause = declaration.importClause

  if (moduleSpecifier === null || moduleSpecifier.length === 0) {
    return `unresolved|${declaration.moduleSpecifier.getText()}`
  }

  if (!importClause) {
    return `${moduleSpecifier}|side-effect`
  }

  const bindings: string[] = []
  const importIsTypeOnly = importClause.phaseModifier === ts.SyntaxKind.TypeKeyword

  if (importClause.name) {
    bindings.push(`${importIsTypeOnly ? "type" : "value"}:default->${importClause.name.text}`)
  }

  if (importClause.namedBindings && ts.isNamespaceImport(importClause.namedBindings)) {
    bindings.push(
      `${importIsTypeOnly ? "type" : "value"}:namespace->${importClause.namedBindings.name.text}`
    )
  }

  if (importClause.namedBindings && ts.isNamedImports(importClause.namedBindings)) {
    for (const element of importClause.namedBindings.elements) {
      const importedName = element.propertyName?.text ?? element.name.text
      const alias = element.propertyName ? `->${element.name.text}` : ""

      bindings.push(
        `${importIsTypeOnly || element.isTypeOnly ? "type" : "value"}:${importedName}${alias}`
      )
    }
  }

  return `${moduleSpecifier}|${bindings.sort().join(",")}`
}

function getStaticString(node: ts.Node | undefined): string | null {
  if (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) {
    return node.text
  }

  return null
}

function formatNode(node: ts.Node, sourceFile: ts.SourceFile): string {
  const text = node.getText(sourceFile).replaceAll(/\s+/g, " ")

  return text.length > 120 ? `${text.slice(0, 117)}...` : text
}
