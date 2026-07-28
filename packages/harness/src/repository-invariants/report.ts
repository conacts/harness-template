import { readdir, readFile } from "node:fs/promises"
import path from "node:path"

import { Effect, Schema } from "effect"

import {
  type ClassifiedRepositoryWorkspace,
  RepositoryClassificationDocument,
  RepositoryInvariantReportError,
  repositorySurfaceKinds,
  type RepositorySurfaceKind,
  type RepositoryWorkspaceClassification,
} from "./schema.js"

const packageJsonSchema = Schema.Struct({
  dependencies: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  name: Schema.String.check(Schema.isNonEmpty()),
  optionalDependencies: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
})

type PackageJson = Schema.Schema.Type<typeof packageJsonSchema>

function literalValues<const Values extends readonly [string, ...string[]]>(
  ...values: Values
): Values {
  return values
}

export const repositoryInvariantFindingCodes = literalValues(
  "CLASSIFICATION_DUPLICATE",
  "WORKSPACE_UNCLASSIFIED",
  "CLASSIFICATION_ORPHANED",
  "SURFACE_EXPECTATION_CONFLICT",
  "REQUIRED_SURFACE_MISSING",
  "INTENTIONALLY_ABSENT_SURFACE_PRESENT",
  "REGISTRY_ITEM_NAME_MISSING",
  "REGISTRY_ITEM_NAME_UNEXPECTED",
  "WORKSPACE_DEPENDENCY_UNCLASSIFIED",
  "TRANSACTION_MATRIX_MISSING",
  "KERNEL_DEPENDS_ON_OPTIONAL",
  "REFERENCE_RUNTIME_DEPENDENCY_UNCLASSIFIED"
)

export type RepositoryInvariantFindingCode = (typeof repositoryInvariantFindingCodes)[number]

export type RepositorySurfaceStatus =
  | "missing"
  | "not-declared"
  | "present"
  | "unexpected-present"
  | "valid-absence"

export type RepositoryInvariantFinding = {
  readonly code: RepositoryInvariantFindingCode
  readonly message: string
  readonly relatedWorkspace: string | null
  readonly severity: "info" | "warning"
  readonly workspace: string
}

export type RepositoryWorkspaceInvariantReport = {
  readonly classification: RepositoryWorkspaceClassification
  readonly derived: {
    readonly surfaces: Readonly<
      Record<
        RepositorySurfaceKind,
        {
          readonly evidence: readonly string[]
          readonly evidenceCount: number
          readonly status: RepositorySurfaceStatus
        }
      >
    >
    readonly workspaceDependencies: readonly string[]
  }
  readonly name: string
  readonly workspace: string
}

export type RepositoryInvariantReport = {
  readonly findings: readonly RepositoryInvariantFinding[]
  readonly schemaVersion: 1
  readonly summary: {
    readonly classifiedWorkspaces: number
    readonly excludedWorkspaces: number
    readonly info: number
    readonly warnings: number
    readonly workspaces: number
  }
  readonly workspaces: readonly RepositoryWorkspaceInvariantReport[]
}

export type CreateRepositoryInvariantReportOptions = {
  readonly classificationPath?: string
  readonly root: string
}

type SourceFile = {
  readonly relativePath: string
  readonly text: string
}

type DiscoveredWorkspace = {
  readonly name: string
  readonly packageJson: PackageJson
  readonly readmeText: string | null
  readonly sourceFiles: readonly SourceFile[]
  readonly workspace: string
}

type ReferenceSources = {
  readonly api: readonly SourceFile[]
  readonly cli: readonly SourceFile[]
  readonly journey: readonly SourceFile[]
  readonly workflow: readonly SourceFile[]
}

export const repositoryInvariantEvidenceLimit = 5

export const createRepositoryInvariantReportEffect = Effect.fn(
  "harness.repositoryInvariants.createReport"
)(function* (options: CreateRepositoryInvariantReportOptions) {
  const classificationPath =
    options.classificationPath ?? path.join(options.root, "repository.classification.json")
  const classification = yield* readClassificationEffect(classificationPath)
  const discovered = yield* discoverWorkspacesEffect(options.root)
  const referenceSources = yield* readReferenceSourcesEffect(options.root)

  return createRepositoryInvariantReport({ classification, discovered, referenceSources })
})

function createRepositoryInvariantReport(input: {
  readonly classification: RepositoryClassificationDocument
  readonly discovered: readonly DiscoveredWorkspace[]
  readonly referenceSources: ReferenceSources
}): RepositoryInvariantReport {
  const findings: RepositoryInvariantFinding[] = []
  const classificationsByWorkspace = new Map<string, RepositoryWorkspaceClassification>()

  for (const entry of input.classification.workspaces) {
    if (classificationsByWorkspace.has(entry.workspace)) {
      findings.push(
        finding(
          entry.workspace,
          "CLASSIFICATION_DUPLICATE",
          "Workspace classification is duplicated."
        )
      )
      continue
    }

    classificationsByWorkspace.set(entry.workspace, entry)
  }

  const discoveredByName = new Map(input.discovered.map((workspace) => [workspace.name, workspace]))
  const discoveredPaths = new Set(input.discovered.map((workspace) => workspace.workspace))
  const workspaces: RepositoryWorkspaceInvariantReport[] = []

  for (const workspace of input.discovered) {
    checkTransactionMatrix(workspace, findings)

    const classification = classificationsByWorkspace.get(workspace.workspace)

    if (!classification) {
      findings.push(
        finding(
          workspace.workspace,
          "WORKSPACE_UNCLASSIFIED",
          "Workspace is missing from repository.classification.json."
        )
      )
      continue
    }

    const surfaceEvidence = detectSurfaceEvidence(workspace, input.referenceSources)
    const surfaces = classifySurfaceStatuses(classification, surfaceEvidence, findings)
    const workspaceDependencies = getWorkspaceDependencies(workspace.packageJson).filter((name) =>
      discoveredByName.has(name)
    )

    checkRegistryClassification(classification, findings)

    workspaces.push({
      classification,
      derived: { surfaces, workspaceDependencies },
      name: workspace.name,
      workspace: workspace.workspace,
    })
  }

  for (const classification of input.classification.workspaces) {
    if (!discoveredPaths.has(classification.workspace)) {
      findings.push(
        finding(
          classification.workspace,
          "CLASSIFICATION_ORPHANED",
          "Classification does not match a current app or package workspace."
        )
      )
    }
  }

  const reportsByName = new Map(workspaces.map((workspace) => [workspace.name, workspace]))

  for (const workspace of workspaces) {
    checkDependencyInvariants(workspace, reportsByName, findings)
  }

  findings.sort(compareFindings)
  workspaces.sort((left, right) => left.workspace.localeCompare(right.workspace))

  return {
    findings,
    schemaVersion: 1,
    summary: {
      classifiedWorkspaces: workspaces.filter(
        (workspace) => workspace.classification.classificationStatus === "classified"
      ).length,
      excludedWorkspaces: workspaces.filter(
        (workspace) => workspace.classification.classificationStatus === "excluded"
      ).length,
      info: findings.filter((item) => item.severity === "info").length,
      warnings: findings.filter((item) => item.severity === "warning").length,
      workspaces: input.discovered.length,
    },
    workspaces,
  }
}

function checkTransactionMatrix(
  workspace: DiscoveredWorkspace,
  findings: RepositoryInvariantFinding[]
): void {
  const hasLifecycleTransactions = workspace.sourceFiles.some(
    (file) =>
      !isTestFile(file.relativePath) && file.relativePath.startsWith("src/service/transactions/")
  )
  const hasTransactionMatrix = /^## Transaction Matrix\s*$/m.test(workspace.readmeText ?? "")

  if (hasLifecycleTransactions && !hasTransactionMatrix) {
    findings.push(
      finding(
        workspace.workspace,
        "TRANSACTION_MATRIX_MISSING",
        "Lifecycle transaction behavior exists without a package README transaction matrix."
      )
    )
  }
}

function classifySurfaceStatuses(
  classification: RepositoryWorkspaceClassification,
  evidence: Readonly<Record<RepositorySurfaceKind, readonly string[]>>,
  findings: RepositoryInvariantFinding[]
): RepositoryWorkspaceInvariantReport["derived"]["surfaces"] {
  const required = new Set(
    classification.classificationStatus === "classified"
      ? (classification.requiredSurfaces ?? [])
      : []
  )
  const intentionallyAbsent = new Set(
    classification.classificationStatus === "classified"
      ? (classification.intentionallyAbsentSurfaces ?? [])
      : []
  )
  const surfaces = Object.fromEntries(
    repositorySurfaceKinds.map((surface) => {
      const detected = evidence[surface].length > 0
      let status: RepositorySurfaceStatus = detected ? "present" : "not-declared"

      if (required.has(surface) && intentionallyAbsent.has(surface)) {
        findings.push(
          finding(
            classification.workspace,
            "SURFACE_EXPECTATION_CONFLICT",
            `Surface ${surface} is both required and intentionally absent.`
          )
        )
      } else if (required.has(surface) && !detected) {
        status = "missing"
        findings.push(
          finding(
            classification.workspace,
            "REQUIRED_SURFACE_MISSING",
            `Required ${surface} surface was not derived from source.`
          )
        )
      } else if (intentionallyAbsent.has(surface) && detected) {
        status = "unexpected-present"
        findings.push(
          finding(
            classification.workspace,
            "INTENTIONALLY_ABSENT_SURFACE_PRESENT",
            `Surface ${surface} is present despite an intentional-absence declaration.`
          )
        )
      } else if (intentionallyAbsent.has(surface)) {
        status = "valid-absence"
      }

      return [
        surface,
        {
          evidence: evidence[surface].slice(0, repositoryInvariantEvidenceLimit),
          evidenceCount: evidence[surface].length,
          status,
        },
      ]
    })
  )

  return Schema.decodeUnknownSync(
    Schema.Record(
      Schema.Literals(repositorySurfaceKinds),
      Schema.Struct({
        evidence: Schema.Array(Schema.String),
        evidenceCount: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
        status: Schema.Literals([
          "missing",
          "not-declared",
          "present",
          "unexpected-present",
          "valid-absence",
        ]),
      })
    )
  )(surfaces)
}

function checkRegistryClassification(
  classification: RepositoryWorkspaceClassification,
  findings: RepositoryInvariantFinding[]
): void {
  if (classification.classificationStatus === "excluded") {
    return
  }

  if (
    classification.registry.eligible &&
    (classification.registry.itemName === undefined ||
      classification.registry.itemName.length === 0)
  ) {
    findings.push(
      finding(
        classification.workspace,
        "REGISTRY_ITEM_NAME_MISSING",
        "Registry-eligible workspace does not declare an item name."
      )
    )
  }

  if (
    !classification.registry.eligible &&
    classification.registry.itemName !== undefined &&
    classification.registry.itemName.length > 0
  ) {
    findings.push(
      finding(
        classification.workspace,
        "REGISTRY_ITEM_NAME_UNEXPECTED",
        "Registry-ineligible workspace declares an item name."
      )
    )
  }
}

function checkDependencyInvariants(
  workspace: RepositoryWorkspaceInvariantReport,
  reportsByName: ReadonlyMap<string, RepositoryWorkspaceInvariantReport>,
  findings: RepositoryInvariantFinding[]
): void {
  if (workspace.classification.classificationStatus === "excluded") {
    return
  }

  for (const dependencyName of workspace.derived.workspaceDependencies) {
    const dependency = reportsByName.get(dependencyName)

    if (!dependency) {
      findings.push(
        finding(
          workspace.workspace,
          "WORKSPACE_DEPENDENCY_UNCLASSIFIED",
          `Workspace dependency ${dependencyName} has no classified report entry.`
        )
      )
      continue
    }

    if (
      workspace.classification.distributionRole === "kernel" &&
      dependency.classification.classificationStatus === "classified" &&
      dependency.classification.installationStatus !== "core"
    ) {
      findings.push(
        finding(
          workspace.workspace,
          "KERNEL_DEPENDS_ON_OPTIONAL",
          `Kernel workspace depends on ${dependencyName}, which is ${dependency.classification.installationStatus}.`,
          dependency.workspace
        )
      )
    }

    if (
      workspace.classification.distributionRole === "full-reference" &&
      dependency.classification.classificationStatus === "classified" &&
      (dependency.classification.distributionRole === "example" ||
        dependency.classification.maturity === "starter") &&
      !hasClassificationException(
        dependency.classification,
        "allow-full-reference-runtime-dependency"
      )
    ) {
      findings.push(
        finding(
          workspace.workspace,
          "REFERENCE_RUNTIME_DEPENDENCY_UNCLASSIFIED",
          `Full-reference workspace depends on starter/example ${dependencyName} without an explicit mount exception.`,
          dependency.workspace
        )
      )
    }
  }
}

function hasClassificationException(
  classification: ClassifiedRepositoryWorkspace,
  code: string
): boolean {
  return (classification.exceptions ?? []).some((exception) => exception.code === code)
}

function detectSurfaceEvidence(
  workspace: DiscoveredWorkspace,
  references: ReferenceSources
): Readonly<Record<RepositorySurfaceKind, readonly string[]>> {
  const source = workspace.sourceFiles.filter((file) => !isTestFile(file.relativePath))
  const directoryName = path.basename(workspace.workspace)

  return {
    access:
      workspace.workspace === "packages/access"
        ? [workspace.workspace]
        : matchingPaths(source, (file) => path.basename(file.relativePath) === "access.ts"),
    actions: matchingPaths(source, (file) => file.relativePath === "src/actions.ts"),
    api:
      workspace.workspace === "packages/api" || workspace.workspace === "apps/api"
        ? [workspace.workspace]
        : matchingReferencePaths(references.api, workspace.name, directoryName, "modules"),
    audit:
      workspace.workspace === "packages/audit"
        ? [workspace.workspace]
        : matchingPaths(source, (file) => file.relativePath.startsWith("src/audit/")),
    cli:
      workspace.workspace === "apps/cli"
        ? [workspace.workspace]
        : matchingReferencePaths(references.cli, workspace.name, directoryName, "commands"),
    env: matchingPaths(source, (file) => path.basename(file.relativePath) === "env.ts"),
    journey:
      workspace.workspace === "packages/journeys"
        ? [workspace.workspace]
        : matchingReferencePaths(references.journey, workspace.name, directoryName, "journeys"),
    queue:
      workspace.workspace === "packages/queues"
        ? [workspace.workspace]
        : matchingPaths(source, (file) => file.relativePath.startsWith("src/queues/")),
    repository: matchingPaths(source, (file) =>
      /(^|\/)repository(?:\/|\.ts$)/.test(file.relativePath)
    ),
    service: matchingPaths(source, (file) => /(^|\/)service(?:\/|\.ts$)/.test(file.relativePath)),
    tool:
      workspace.workspace === "packages/tools"
        ? [workspace.workspace]
        : matchingPaths(source, (file) => file.relativePath.startsWith("src/tools/")),
    transaction: matchingPaths(
      source,
      (file) =>
        file.relativePath.startsWith("src/service/transactions/") ||
        file.relativePath.startsWith("src/transaction/") ||
        path.basename(file.relativePath) === "transaction.ts"
    ),
    workflow:
      workspace.workspace === "packages/workflows"
        ? [workspace.workspace]
        : matchingReferencePaths(references.workflow, workspace.name, directoryName, "modules"),
  }
}

function matchingPaths(
  files: readonly SourceFile[],
  predicate: (file: SourceFile) => boolean
): readonly string[] {
  return files
    .filter(predicate)
    .map((file) => file.relativePath)
    .sort()
}

function matchingReferencePaths(
  files: readonly SourceFile[],
  packageName: string,
  directoryName: string,
  pathSegment: string
): readonly string[] {
  const aliases = new Set([directoryName, directoryName === "chat" ? "chats" : directoryName])

  return files
    .filter(
      (file) =>
        file.text.includes(`"${packageName}`) ||
        file.text.includes(`'${packageName}`) ||
        [...aliases].some((alias) => file.relativePath.includes(`/${pathSegment}/${alias}`))
    )
    .map((file) => file.relativePath)
    .sort()
}

function getWorkspaceDependencies(packageJson: PackageJson): readonly string[] {
  return [
    ...Object.keys(packageJson.dependencies ?? {}),
    ...Object.keys(packageJson.optionalDependencies ?? {}),
  ]
    .filter((name) => name.startsWith("@repo/"))
    .filter((name, index, values) => values.indexOf(name) === index)
    .sort()
}

function finding(
  workspace: string,
  code: RepositoryInvariantFindingCode,
  message: string,
  relatedWorkspace: string | null = null,
  severity: RepositoryInvariantFinding["severity"] = "warning"
): RepositoryInvariantFinding {
  return { code, message, relatedWorkspace, severity, workspace }
}

function compareFindings(
  left: RepositoryInvariantFinding,
  right: RepositoryInvariantFinding
): number {
  return (
    left.workspace.localeCompare(right.workspace) ||
    left.code.localeCompare(right.code) ||
    (left.relatedWorkspace ?? "").localeCompare(right.relatedWorkspace ?? "")
  )
}

function readClassificationEffect(classificationPath: string) {
  return readJsonEffect(classificationPath).pipe(
    Effect.flatMap((input) => Schema.decodeUnknownEffect(RepositoryClassificationDocument)(input)),
    Effect.mapError((cause) =>
      cause instanceof RepositoryInvariantReportError
        ? cause
        : new RepositoryInvariantReportError({
            cause,
            code: "REPOSITORY_CLASSIFICATION_INVALID",
            filePath: classificationPath,
            message: `Repository classification is invalid: ${cause.message}`,
          })
    )
  )
}

const discoverWorkspacesEffect = Effect.fn("harness.repositoryInvariants.discoverWorkspaces")(
  function* (root: string) {
    return yield* Effect.tryPromise({
      try: async () => {
        const workspaces: DiscoveredWorkspace[] = []

        for (const parent of ["apps", "packages"]) {
          const parentPath = path.join(root, parent)
          const entries = await readdir(parentPath, { withFileTypes: true })

          for (const entry of entries) {
            if (!entry.isDirectory()) {
              continue
            }

            const workspace = `${parent}/${entry.name}`
            const packageJsonPath = path.join(root, workspace, "package.json")
            const packageJson = await readPackageJson(packageJsonPath)

            if (!packageJson) {
              continue
            }

            const sourceFiles = await readSourceFiles(path.join(root, workspace))
            const readmeText = await readOptionalText(path.join(root, workspace, "README.md"))

            workspaces.push({
              name: packageJson.name,
              packageJson,
              readmeText,
              sourceFiles,
              workspace,
            })
          }
        }

        return workspaces.sort((left, right) => left.workspace.localeCompare(right.workspace))
      },
      catch: (cause) =>
        new RepositoryInvariantReportError({
          cause,
          code: "REPOSITORY_WORKSPACE_DISCOVERY_FAILED",
          message: "Discovering repository workspaces failed.",
        }),
    })
  }
)

const readReferenceSourcesEffect = Effect.fn("harness.repositoryInvariants.readReferences")(
  function* (root: string) {
    return yield* Effect.tryPromise({
      try: async (): Promise<ReferenceSources> => ({
        api: await readSourceFiles(path.join(root, "packages/api/src"), root),
        cli: await readSourceFiles(path.join(root, "apps/cli/src"), root),
        journey: await readSourceFiles(path.join(root, "packages/journeys/src"), root),
        workflow: await readSourceFiles(path.join(root, "packages/workflows/src"), root),
      }),
      catch: (cause) =>
        new RepositoryInvariantReportError({
          cause,
          code: "REPOSITORY_REFERENCE_DISCOVERY_FAILED",
          message: "Reading repository surface references failed.",
        }),
    })
  }
)

async function readPackageJson(filePath: string): Promise<PackageJson | null> {
  const source = await readFile(filePath, "utf8").catch((cause: unknown) => {
    if (isMissingPathError(cause)) {
      return null
    }

    throw cause
  })

  if (source === null) {
    return null
  }

  const input: unknown = JSON.parse(source)

  return Schema.decodeUnknownSync(packageJsonSchema)(input)
}

async function readSourceFiles(directory: string, relativeRoot = directory): Promise<SourceFile[]> {
  const entries = await readdir(directory, { withFileTypes: true }).catch((cause: unknown) => {
    if (isMissingPathError(cause)) {
      return []
    }

    throw cause
  })
  const files: SourceFile[] = []

  for (const entry of entries) {
    if (
      [".next", ".output", ".turbo", ".vercel", "coverage", "dist", "node_modules"].includes(
        entry.name
      )
    ) {
      continue
    }

    const absolutePath = path.join(directory, entry.name)

    if (entry.isDirectory()) {
      files.push(...(await readSourceFiles(absolutePath, relativeRoot)))
    } else if (/\.(cjs|cts|js|jsx|mjs|mts|ts|tsx)$/.test(entry.name)) {
      files.push({
        relativePath: path.relative(relativeRoot, absolutePath).split(path.sep).join("/"),
        text: await readFile(absolutePath, "utf8"),
      })
    }
  }

  return files.sort((left, right) => left.relativePath.localeCompare(right.relativePath))
}

async function readOptionalText(filePath: string): Promise<string | null> {
  return readFile(filePath, "utf8").catch((cause: unknown) => {
    if (isMissingPathError(cause)) {
      return null
    }

    throw cause
  })
}

function readJsonEffect(filePath: string) {
  return Effect.tryPromise({
    try: async () => {
      const input: unknown = JSON.parse(await readFile(filePath, "utf8"))
      return input
    },
    catch: (cause) =>
      new RepositoryInvariantReportError({
        cause,
        code: "REPOSITORY_CLASSIFICATION_READ_FAILED",
        filePath,
        message: "Reading repository classification failed.",
      }),
  })
}

function isMissingPathError(cause: unknown): boolean {
  return (
    cause !== null &&
    typeof cause === "object" &&
    "code" in cause &&
    (cause.code === "ENOENT" || cause.code === "ENOTDIR")
  )
}

function isTestFile(relativePath: string): boolean {
  return /\.(test|spec)\.(cjs|cts|js|jsx|mjs|mts|ts|tsx)$/.test(relativePath)
}
