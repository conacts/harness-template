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

type LifecycleHostContract = {
  readonly allowedImports: ReadonlySet<string>
  readonly citationOperationName?: string
  readonly expectedFactoryName: string
  readonly expectedLifecycleCalls: number
  readonly relativePath: string
}

const lifecycleHostContracts: readonly LifecycleHostContract[] = [
  {
    allowedImports: new Set([...commonLifecycleHostImports, "../errors.js"]),
    expectedFactoryName: "createChatOperations",
    expectedLifecycleCalls: 2,
    relativePath: "chats.ts",
  },
  {
    allowedImports: new Set(commonLifecycleHostImports),
    expectedFactoryName: "createMessageOperations",
    expectedLifecycleCalls: 1,
    relativePath: "messages.ts",
  },
  {
    allowedImports: new Set(commonLifecycleHostImports),
    expectedFactoryName: "createParticipantOperations",
    expectedLifecycleCalls: 1,
    relativePath: "participants.ts",
  },
  {
    allowedImports: new Set(commonLifecycleHostImports),
    citationOperationName: "recordChatMessageCitationEffect",
    expectedFactoryName: "createResourceOperations",
    expectedLifecycleCalls: 1,
    relativePath: "resources.ts",
  },
  {
    allowedImports: new Set(commonLifecycleHostImports),
    expectedFactoryName: "createStreamOperations",
    expectedLifecycleCalls: 4,
    relativePath: "streams.ts",
  },
]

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

  it("accepts the direct lifecycle host shape with an inline callback", () => {
    expect(
      inspectTestLifecycleHost(`
        yield* dependencies.runLifecycleTransactionEffect(
          ({ repository }) => repository.createChatEffect({ id: "chat_1" })
        )
      `)
    ).toEqual([])
  })

  it.each([
    [
      "aliased accessor",
      "const run = dependencies.runLifecycleTransactionEffect\nyield* run(() => Effect.void)",
    ],
    [
      "destructured accessor",
      "const { runLifecycleTransactionEffect: run } = dependencies\nyield* run(() => Effect.void)",
    ],
    [
      "parenthesized accessor",
      "yield* (dependencies.runLifecycleTransactionEffect)(() => Effect.void)",
    ],
    [
      "computed accessor",
      'const method = "runLifecycleTransactionEffect"\nyield* dependencies[method](() => Effect.void)',
    ],
    [
      "asserted accessor",
      "yield* (dependencies.runLifecycleTransactionEffect as typeof dependencies.runLifecycleTransactionEffect)(() => Effect.void)",
    ],
    [
      "call indirection",
      "yield* dependencies.runLifecycleTransactionEffect.call(undefined, () => Effect.void)",
    ],
    ["non-call reference", "void dependencies.runLifecycleTransactionEffect"],
  ])("rejects the %s", (_name, body) => {
    expect(inspectTestLifecycleHost(body)).toContain(
      "fixture.ts: lifecycle accessor must be called exactly as dependencies.runLifecycleTransactionEffect(<inline callback>)"
    )
  })

  it.each([
    [
      "non-inline callback",
      "const callback = () => Effect.void\nyield* dependencies.runLifecycleTransactionEffect(callback)",
      "lifecycle accessor must be called exactly",
    ],
    [
      "shadowed dependencies",
      "const dependencies = { runLifecycleTransactionEffect: (callback: () => unknown) => callback() }\nyield* dependencies.runLifecycleTransactionEffect(() => Effect.void)",
      "dependencies may only be bound by the createTestOperations host parameter",
    ],
    [
      "dependency-derived alias",
      "const linkedResources = dependencies.linkedResources\nvoid linkedResources\nyield* dependencies.runLifecycleTransactionEffect(() => Effect.void)",
      "dependencies.linkedResources must not be aliased",
    ],
    [
      "callback dependency access",
      "yield* dependencies.runLifecycleTransactionEffect(() => dependencies.linkedResources.validateCitationEffect({}))",
      "dependencies may only be referenced directly from an Effect.fn operation",
    ],
    [
      "non-citation wrapper laundering",
      "const validate = () => dependencies.executionLinks.validateEffect({})\nyield* dependencies.runLifecycleTransactionEffect(() => validate())",
      "dependencies may only be referenced directly from an Effect.fn operation",
    ],
  ])("rejects %s", (_name, body, diagnostic) => {
    expect(inspectTestLifecycleHost(body).join("\n")).toContain(diagnostic)
  })

  it("anchors citation validation before the direct lifecycle callback", () => {
    expect(
      inspectTestCitationHost(`
        yield* dependencies.linkedResources.validateCitationEffect({})
        yield* dependencies.runLifecycleTransactionEffect(
          ({ repository }) => repository.recordChatMessageCitationEffect({})
        )
      `)
    ).toEqual([])
  })

  it.each([
    [
      "local validation wrapper",
      "const validate = () => dependencies.linkedResources.validateCitationEffect({})\nyield* dependencies.runLifecycleTransactionEffect(() => validate())",
      "citation validation must be called directly inside recordChatMessageCitationEffect",
    ],
    [
      "validation after the callback",
      "yield* dependencies.runLifecycleTransactionEffect(({ repository }) => repository.recordChatMessageCitationEffect({}))\nyield* dependencies.linkedResources.validateCitationEffect({})",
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
          yield* dependencies.runLifecycleTransactionEffect(() => validateExternally())
        `,
        'import { validateExternally } from "./provider-helper.js"'
      )
    ).toContain('fixture.ts: unexpected lifecycle host import "./provider-helper.js"')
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
    if (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) {
      specifiers.push(node.text)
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
    } else if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "require"
    ) {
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
  return lifecycleHostContracts
    .flatMap((contract) => {
      const filePath = join(rootDirectory, contract.relativePath)

      return inspectLifecycleHostSource(readFileSync(filePath, "utf8"), contract)
    })
    .sort()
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

  inspectDependencyAliases(sourceFile, addViolation)
  inspectDependencyClosureShape(sourceFile, addViolation)

  const lifecycleOccurrences = collectLifecycleAccessorOccurrences(sourceFile)
  const lifecycleCalls = new Set<ts.CallExpression>()

  for (const occurrence of lifecycleOccurrences) {
    const call = getExactLifecycleCall(occurrence)

    if (!call) {
      addViolation(
        "lifecycle accessor must be called exactly as dependencies.runLifecycleTransactionEffect(<inline callback>)"
      )
      continue
    }

    lifecycleCalls.add(call)
  }

  if (lifecycleCalls.size !== contract.expectedLifecycleCalls) {
    addViolation(
      `expected ${String(contract.expectedLifecycleCalls)} direct lifecycle call(s), found ${String(lifecycleCalls.size)}`
    )
  }

  if (contract.citationOperationName) {
    inspectCitationSequence(
      sourceFile,
      contract.citationOperationName,
      lifecycleCalls,
      addViolation
    )
  }

  return [...violations].sort()
}

function inspectDependencyAliases(
  sourceFile: ts.SourceFile,
  addViolation: (message: string) => void
): void {
  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && node.initializer) {
      const dependency = describeDependencyReference(node.initializer)

      if (dependency) {
        addViolation(`${dependency} must not be aliased`)
      }
    } else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken
    ) {
      const dependency = describeDependencyReference(node.right)

      if (dependency) {
        addViolation(`${dependency} must not be aliased`)
      }
    }
    if (ts.isElementAccessExpression(node) && isDependencyAccess(node.expression)) {
      addViolation("computed lifecycle dependency access is forbidden")
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
}

function describeDependencyReference(node: ts.Expression): string | null {
  const expression = unwrapExpression(node)

  if (ts.isIdentifier(expression)) {
    return expression.text === "dependencies" ? "dependencies" : null
  }
  if (ts.isPropertyAccessExpression(expression)) {
    const parent = describeDependencyReference(expression.expression)

    return parent ? `${parent}.${expression.name.text}` : null
  }
  if (ts.isElementAccessExpression(expression) && isDependencyAccess(expression.expression)) {
    return "computed lifecycle dependency access"
  }

  return null
}

function unwrapExpression(node: ts.Expression): ts.Expression {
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

function isDependencyAccess(node: ts.Expression): boolean {
  const expression = unwrapExpression(node)

  return (
    (ts.isIdentifier(expression) && expression.text === "dependencies") ||
    ((ts.isPropertyAccessExpression(expression) || ts.isElementAccessExpression(expression)) &&
      isDependencyAccess(expression.expression))
  )
}

function inspectDependencyClosureShape(
  sourceFile: ts.SourceFile,
  addViolation: (message: string) => void
): void {
  const visit = (node: ts.Node): void => {
    if (
      ts.isIdentifier(node) &&
      node.text === "dependencies" &&
      !isIdentifierBinding(node) &&
      isDependencyValueReference(node) &&
      !isEffectOperationFunction(findNearestFunction(node))
    ) {
      addViolation("dependencies may only be referenced directly from an Effect.fn operation")
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
}

function isDependencyValueReference(node: ts.Identifier): boolean {
  const parent = node.parent

  return !(
    (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
    ((ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent)) && parent.name === node)
  )
}

function collectLifecycleAccessorOccurrences(
  sourceFile: ts.SourceFile
): Array<ts.Identifier | ts.StringLiteralLike> {
  const occurrences: Array<ts.Identifier | ts.StringLiteralLike> = []
  const visit = (node: ts.Node): void => {
    if (
      (ts.isIdentifier(node) ||
        ts.isStringLiteral(node) ||
        ts.isNoSubstitutionTemplateLiteral(node)) &&
      node.text === lifecycleTransactionAccessor
    ) {
      occurrences.push(node)
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return occurrences
}

function getExactLifecycleCall(
  occurrence: ts.Identifier | ts.StringLiteralLike
): ts.CallExpression | null {
  if (!ts.isIdentifier(occurrence)) {
    return null
  }

  const access = occurrence.parent

  if (
    !ts.isPropertyAccessExpression(access) ||
    access.name !== occurrence ||
    access.questionDotToken ||
    !ts.isIdentifier(access.expression) ||
    access.expression.text !== "dependencies"
  ) {
    return null
  }

  const call = access.parent
  const callback = ts.isCallExpression(call) ? call.arguments[0] : undefined

  if (
    !ts.isCallExpression(call) ||
    call.expression !== access ||
    call.questionDotToken ||
    call.arguments.length !== 1 ||
    !callback ||
    (!ts.isArrowFunction(callback) && !ts.isFunctionExpression(callback))
  ) {
    return null
  }

  return call
}

function collectIdentifierBindings(sourceFile: ts.SourceFile, identifier: string): ts.Identifier[] {
  const bindings: ts.Identifier[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && node.text === identifier && isIdentifierBinding(node)) {
      bindings.push(node)
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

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

  while (current) {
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

function isEffectOperationFunction(node: ts.Node | undefined): boolean {
  if (!node || !ts.isFunctionExpression(node) || !node.asteriskToken) {
    return false
  }

  const operationCall = node.parent
  const effectFnCall = ts.isCallExpression(operationCall) ? operationCall.expression : undefined

  return (
    effectFnCall !== undefined &&
    ts.isCallExpression(effectFnCall) &&
    ts.isPropertyAccessExpression(effectFnCall.expression) &&
    ts.isIdentifier(effectFnCall.expression.expression) &&
    effectFnCall.expression.expression.text === "Effect" &&
    effectFnCall.expression.name.text === "fn"
  )
}

function inspectCitationSequence(
  sourceFile: ts.SourceFile,
  operationName: string,
  lifecycleCalls: ReadonlySet<ts.CallExpression>,
  addViolation: (message: string) => void
): void {
  const operation = findNamedEffectOperation(sourceFile, operationName)

  if (!operation) {
    addViolation(`missing ${operationName} operation`)
    return
  }

  const validationCalls = collectDependencyCalls(
    operation.body,
    "linkedResources.validateCitationEffect"
  )
  const validationCall = validationCalls[0]
  const directValidation =
    validationCalls.length === 1 &&
    validationCall &&
    findNearestFunction(validationCall) === operation
      ? validationCall
      : undefined

  if (!directValidation) {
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

  if (directValidation && lifecycleCall && directValidation.getStart() > lifecycleCall.getStart()) {
    addViolation("citation validation must precede its lifecycle callback")
  }
}

function findNamedEffectOperation(
  sourceFile: ts.SourceFile,
  operationName: string
): ts.FunctionExpression | undefined {
  let operation: ts.FunctionExpression | undefined
  const visit = (node: ts.Node): void => {
    if (
      !operation &&
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === operationName &&
      node.initializer &&
      ts.isCallExpression(node.initializer)
    ) {
      operation = node.initializer.arguments.find(ts.isFunctionExpression)
    }

    if (!operation) {
      ts.forEachChild(node, visit)
    }
  }

  visit(sourceFile)

  return operation
}

function collectDependencyCalls(node: ts.Node, accessor: string): ts.CallExpression[] {
  const calls: ts.CallExpression[] = []
  const [serviceName, methodName] = accessor.split(".")
  const visit = (current: ts.Node): void => {
    if (
      ts.isCallExpression(current) &&
      ts.isPropertyAccessExpression(current.expression) &&
      current.expression.name.text === methodName &&
      ts.isPropertyAccessExpression(current.expression.expression) &&
      current.expression.expression.name.text === serviceName &&
      ts.isIdentifier(current.expression.expression.expression) &&
      current.expression.expression.expression.text === "dependencies"
    ) {
      calls.push(current)
    }

    ts.forEachChild(current, visit)
  }

  visit(node)

  return calls
}

function inspectTestLifecycleHost(body: string): string[] {
  return inspectLifecycleHostSource(createTestLifecycleHostSource("operation", body), {
    allowedImports: new Set(["effect"]),
    expectedFactoryName: "createTestOperations",
    expectedLifecycleCalls: 1,
    relativePath: "fixture.ts",
  })
}

function inspectTestCitationHost(body: string, extraImport = ""): string[] {
  return inspectLifecycleHostSource(
    createTestLifecycleHostSource("recordChatMessageCitationEffect", body, extraImport),
    {
      allowedImports: new Set(["effect"]),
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
