import { Schema } from "effect"

const nonEmptyString = Schema.String.check(Schema.isNonEmpty())
const semver = nonEmptyString.check(
  Schema.isPattern(
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/
  )
)
const registryItemName = nonEmptyString.check(Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/))
const safeRelativePath = nonEmptyString.check(
  Schema.isPattern(/^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))[A-Za-z0-9._/-]+$/)
)

export class DistributionRegistryItem extends Schema.Class<DistributionRegistryItem>(
  "DistributionRegistryItem"
)({
  installedPath: safeRelativePath,
  itemName: registryItemName,
  sourcePath: safeRelativePath,
}) {}

export class DistributionPolicyDocument extends Schema.Class<DistributionPolicyDocument>(
  "DistributionPolicyDocument"
)({
  catalogVersion: semver,
  license: Schema.Literal("MIT"),
  registryItems: Schema.Array(DistributionRegistryItem),
  releaseOwner: Schema.Literal("designated-repository-maintainer"),
  releaseTag: nonEmptyString,
  repository: Schema.Literal("https://github.com/conacts/harness-template"),
  schemaVersion: Schema.Literal(1),
  securityReporting: Schema.Literal("private-github-issues"),
  support: Schema.Literal("latest-minor"),
  visibility: Schema.Literal("private"),
}) {}

export class SourceProvenanceDocument extends Schema.Class<SourceProvenanceDocument>(
  "SourceProvenanceDocument"
)({
  catalogVersion: semver,
  itemName: registryItemName,
  license: Schema.Literal("MIT"),
  releaseTag: nonEmptyString,
  repository: Schema.Literal("https://github.com/conacts/harness-template"),
  schemaVersion: Schema.Literal(1),
}) {}

export class DistributionPolicyError extends Schema.TaggedErrorClass<DistributionPolicyError>()(
  "DistributionPolicyError",
  {
    cause: Schema.Defect,
    code: nonEmptyString,
    filePath: Schema.NullOr(Schema.String),
    message: nonEmptyString,
  }
) {
  constructor(args: {
    readonly cause?: unknown
    readonly code: string
    readonly filePath?: string | null
    readonly message: string
  }) {
    super({
      cause: args.cause ?? null,
      code: args.code,
      filePath: args.filePath ?? null,
      message: args.message,
    })
  }
}
