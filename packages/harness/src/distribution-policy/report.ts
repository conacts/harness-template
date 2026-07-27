import { access, readdir, readFile } from "node:fs/promises"
import path from "node:path"

import { Effect, Schema } from "effect"

import {
  DistributionPolicyDocument,
  DistributionPolicyError,
  SOURCE_PROVENANCE_SCHEMA_VERSION,
  SourceProvenanceDocument,
  type CustomerSourcePolicy,
} from "./schema.js"

const PackageMetadata = Schema.Struct({
  license: Schema.optionalKey(Schema.String),
  name: Schema.String.check(Schema.isNonEmpty()),
  private: Schema.optionalKey(Schema.Boolean),
  publishConfig: Schema.optionalKey(Schema.Struct({ access: Schema.optionalKey(Schema.String) })),
  version: Schema.optionalKey(Schema.String),
})

type PackageMetadata = Schema.Schema.Type<typeof PackageMetadata>

export type DistributionPolicyFinding = {
  readonly code:
    | "CATALOG_RELEASE_TAG_MISMATCH"
    | "LICENSE_FILE_MISMATCH"
    | "PROVENANCE_DUPLICATE_ITEM"
    | "PROVENANCE_MISMATCH"
    | "ROOT_LICENSE_MISMATCH"
    | "ROOT_NOT_PRIVATE"
    | "ROOT_VERSION_MISMATCH"
    | "SECURITY_POLICY_MISMATCH"
    | "WORKSPACE_LICENSE_MISMATCH"
    | "WORKSPACE_NOT_PRIVATE"
    | "WORKSPACE_PUBLIC_PUBLISH_CONFIG"
  readonly filePath: string
  readonly message: string
}

export type DistributionPolicyReport = {
  readonly catalogVersion: string
  readonly customerSourcePolicy: CustomerSourcePolicy
  readonly findings: readonly DistributionPolicyFinding[]
  readonly license: string
  readonly ok: boolean
  readonly registryItems: number
  readonly releaseOwner: "designated-repository-maintainer"
  readonly releaseTag: string
  readonly repository: string
  readonly schemaVersion: 2
  readonly securityReporting: "private-github-issues"
  readonly support: "latest-minor"
  readonly visibility: "private"
  readonly workspaces: number
}

export const readDistributionPolicyEffect = Effect.fn("harness.distributionPolicy.read")(function* (
  root: string
) {
  return yield* readJsonEffect(path.join(root, "distribution.json"), DistributionPolicyDocument)
})

export const readSourceProvenanceEffect = Effect.fn("harness.distributionPolicy.readProvenance")(
  function* (filePath: string) {
    return yield* readJsonEffect(filePath, SourceProvenanceDocument)
  }
)

export const createDistributionPolicyReportEffect = Effect.fn(
  "harness.distributionPolicy.createReport"
)(function* (root: string) {
  const policy = yield* readDistributionPolicyEffect(root)
  const rootPackagePath = path.join(root, "package.json")
  const rootPackage = yield* readJsonEffect(rootPackagePath, PackageMetadata)
  const [licenseText, securityText] = yield* Effect.all([
    readTextEffect(path.join(root, "LICENSE")),
    readTextEffect(path.join(root, "SECURITY.md")),
  ])
  const workspaces = yield* discoverWorkspacesEffect(root)
  const provenances = yield* Effect.forEach(
    policy.registryItems,
    (item) =>
      readSourceProvenanceEffect(path.join(root, item.sourcePath)).pipe(
        Effect.map((provenance) => ({ item, provenance }))
      ),
    { concurrency: 4 }
  )
  const findings: DistributionPolicyFinding[] = []

  if (policy.releaseTag !== `v${policy.catalogVersion}`) {
    findings.push({
      code: "CATALOG_RELEASE_TAG_MISMATCH",
      filePath: "distribution.json",
      message: `Release tag ${policy.releaseTag} must equal v${policy.catalogVersion}.`,
    })
  }

  checkRootPackage(rootPackage, policy, findings)
  if (licenseText !== `${policy.license}\n`) {
    findings.push({
      code: "LICENSE_FILE_MISMATCH",
      filePath: "LICENSE",
      message: `LICENSE must contain only the canonical ${policy.license} marker.`,
    })
  }
  if (!securityText.includes("private GitHub") || !securityText.includes("`security`")) {
    findings.push({
      code: "SECURITY_POLICY_MISMATCH",
      filePath: "SECURITY.md",
      message: "SECURITY.md must name the private GitHub issue and security-label intake path.",
    })
  }

  for (const workspace of workspaces) {
    checkWorkspacePackage(workspace, policy, findings)
  }

  const seenItems = new Set<string>()

  for (const { item, provenance } of provenances) {
    if (seenItems.has(item.itemName)) {
      findings.push({
        code: "PROVENANCE_DUPLICATE_ITEM",
        filePath: item.sourcePath,
        message: `Distribution policy declares ${item.itemName} more than once.`,
      })
    }
    seenItems.add(item.itemName)

    const expected = {
      catalogVersion: policy.catalogVersion,
      itemName: item.itemName,
      license: policy.license,
      releaseTag: policy.releaseTag,
      repository: policy.repository,
      schemaVersion: SOURCE_PROVENANCE_SCHEMA_VERSION,
    }

    if (JSON.stringify(provenance) !== JSON.stringify(expected)) {
      findings.push({
        code: "PROVENANCE_MISMATCH",
        filePath: item.sourcePath,
        message: `${item.itemName} provenance must match distribution.json.`,
      })
    }
  }

  findings.sort((left, right) =>
    `${left.filePath}:${left.code}`.localeCompare(`${right.filePath}:${right.code}`)
  )

  return {
    catalogVersion: policy.catalogVersion,
    customerSourcePolicy: policy.customerSourcePolicy,
    findings,
    license: policy.license,
    ok: findings.length === 0,
    registryItems: policy.registryItems.length,
    releaseOwner: policy.releaseOwner,
    releaseTag: policy.releaseTag,
    repository: policy.repository,
    schemaVersion: policy.schemaVersion,
    securityReporting: policy.securityReporting,
    support: policy.support,
    visibility: policy.visibility,
    workspaces: workspaces.length,
  } satisfies DistributionPolicyReport
})

function checkRootPackage(
  packageJson: PackageMetadata,
  policy: DistributionPolicyDocument,
  findings: DistributionPolicyFinding[]
): void {
  if (packageJson.version !== policy.catalogVersion) {
    findings.push({
      code: "ROOT_VERSION_MISMATCH",
      filePath: "package.json",
      message: `Root version ${packageJson.version ?? "<missing>"} must equal ${policy.catalogVersion}.`,
    })
  }
  if (packageJson.license !== policy.license) {
    findings.push({
      code: "ROOT_LICENSE_MISMATCH",
      filePath: "package.json",
      message: `Root license ${packageJson.license ?? "<missing>"} must equal ${policy.license}.`,
    })
  }
  if (packageJson.private !== true) {
    findings.push({
      code: "ROOT_NOT_PRIVATE",
      filePath: "package.json",
      message: "The root package must remain npm-private.",
    })
  }
}

function checkWorkspacePackage(
  workspace: { readonly filePath: string; readonly packageJson: PackageMetadata },
  policy: DistributionPolicyDocument,
  findings: DistributionPolicyFinding[]
): void {
  if (workspace.packageJson.license !== policy.license) {
    findings.push({
      code: "WORKSPACE_LICENSE_MISMATCH",
      filePath: workspace.filePath,
      message: `${workspace.packageJson.name} must declare license ${policy.license}.`,
    })
  }
  if (workspace.packageJson.private !== true) {
    findings.push({
      code: "WORKSPACE_NOT_PRIVATE",
      filePath: workspace.filePath,
      message: `${workspace.packageJson.name} must remain npm-private.`,
    })
  }
  if (workspace.packageJson.publishConfig?.access === "public") {
    findings.push({
      code: "WORKSPACE_PUBLIC_PUBLISH_CONFIG",
      filePath: workspace.filePath,
      message: `${workspace.packageJson.name} must not advertise public npm publication.`,
    })
  }
}

const discoverWorkspacesEffect = Effect.fn("harness.distributionPolicy.discoverWorkspaces")(
  function* (root: string) {
    const workspaceDirectories = yield* Effect.forEach(
      ["apps", "packages"],
      (parent) => readDirectoryEffect(path.join(root, parent)),
      { concurrency: 2 }
    )
    const paths = workspaceDirectories
      .flatMap((entries, index) =>
        entries
          .filter((entry) => entry.isDirectory())
          .map((entry) => path.join(index === 0 ? "apps" : "packages", entry.name, "package.json"))
      )
      .sort()
    const existingPaths = yield* Effect.forEach(
      paths,
      (filePath) =>
        fileExistsEffect(path.join(root, filePath)).pipe(
          Effect.map((exists) => (exists ? filePath : null))
        ),
      { concurrency: 8 }
    )

    return yield* Effect.forEach(
      existingPaths.filter((filePath): filePath is string => filePath !== null),
      (filePath) =>
        readJsonEffect(path.join(root, filePath), PackageMetadata).pipe(
          Effect.map((packageJson) => ({ filePath, packageJson }))
        ),
      { concurrency: 8 }
    )
  }
)

function readDirectoryEffect(directory: string) {
  return Effect.tryPromise({
    try: () => readdir(directory, { withFileTypes: true }),
    catch: (cause) =>
      new DistributionPolicyError({
        cause,
        code: "DISTRIBUTION_DIRECTORY_READ_FAILED",
        filePath: directory,
        message: `Could not read distribution workspace directory ${directory}.`,
      }),
  })
}

function fileExistsEffect(filePath: string) {
  return Effect.tryPromise({
    try: () => access(filePath),
    catch: (cause) =>
      new DistributionPolicyError({
        cause,
        code: "DISTRIBUTION_FILE_ACCESS_FAILED",
        filePath,
        message: `Could not inspect distribution workspace file ${filePath}.`,
      }),
  }).pipe(
    Effect.as(true),
    Effect.catchTag("DistributionPolicyError", (error) =>
      isMissingFileError(error.cause) ? Effect.succeed(false) : Effect.fail(error)
    )
  )
}

function isMissingFileError(cause: unknown): boolean {
  return cause !== null && typeof cause === "object" && "code" in cause && cause.code === "ENOENT"
}

function readJsonEffect<S extends Schema.Top>(filePath: string, schema: S) {
  return readTextEffect(filePath).pipe(
    Effect.flatMap((source) =>
      Effect.try({
        try: (): unknown => JSON.parse(source),
        catch: (cause) =>
          new DistributionPolicyError({
            cause,
            code: "DISTRIBUTION_JSON_PARSE_FAILED",
            filePath,
            message: `Could not parse distribution policy file ${filePath}.`,
          }),
      })
    ),
    Effect.flatMap(Schema.decodeUnknownEffect(schema)),
    Effect.mapError((cause) =>
      cause instanceof DistributionPolicyError
        ? cause
        : new DistributionPolicyError({
            cause,
            code: "DISTRIBUTION_SCHEMA_DECODE_FAILED",
            filePath,
            message: `Distribution policy file is invalid: ${filePath}: ${cause.message}`,
          })
    )
  )
}

function readTextEffect(filePath: string) {
  return Effect.tryPromise({
    try: () => readFile(filePath, "utf8"),
    catch: (cause) =>
      new DistributionPolicyError({
        cause,
        code: "DISTRIBUTION_FILE_READ_FAILED",
        filePath,
        message: `Could not read distribution policy file ${filePath}.`,
      }),
  })
}
