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

export const SOURCE_PROVENANCE_SCHEMA_VERSION = 1 as const

export class DistributionRegistryItem extends Schema.Class<DistributionRegistryItem>(
  "DistributionRegistryItem"
)({
  installedPath: safeRelativePath,
  itemName: registryItemName,
  sourcePath: safeRelativePath,
}) {}

class ManagedCustomerSourceMode extends Schema.Class<ManagedCustomerSourceMode>(
  "ManagedCustomerSourceMode"
)({
  customerControl: Schema.Literal("operate-with-factory-managed-changes"),
  exitPath: Schema.Literal("customized-or-ejected"),
  factoryAccess: Schema.Literal("required"),
  id: Schema.Literal("managed"),
  securityResponsibility: Schema.Literal("factory-baseline-and-customer-operations"),
  support: Schema.Literal("supported-release"),
  updates: Schema.Literal("factory-managed"),
}) {}

class CustomizedCustomerSourceMode extends Schema.Class<CustomizedCustomerSourceMode>(
  "CustomizedCustomerSourceMode"
)({
  customerControl: Schema.Literal("operate-and-modify-with-reviewed-upgrades"),
  exitPath: Schema.Literal("managed-by-review-or-ejected"),
  factoryAccess: Schema.Literal("by-agreement"),
  id: Schema.Literal("customized"),
  securityResponsibility: Schema.Literal("shared-by-change-ownership"),
  support: Schema.Literal("factory-baseline-only"),
  updates: Schema.Literal("reviewed-merges"),
}) {}

class EjectedCustomerSourceMode extends Schema.Class<EjectedCustomerSourceMode>(
  "EjectedCustomerSourceMode"
)({
  customerControl: Schema.Literal("operate-modify-and-maintain-independently"),
  exitPath: Schema.Literal("new-agreement-required"),
  factoryAccess: Schema.Literal("none"),
  id: Schema.Literal("ejected"),
  securityResponsibility: Schema.Literal("customer"),
  support: Schema.Literal("none"),
  updates: Schema.Literal("none"),
}) {}

export class CustomerSourcePolicy extends Schema.Class<CustomerSourcePolicy>(
  "CustomerSourcePolicy"
)({
  agreementRequired: Schema.Literal(true),
  deliveryRecordFields: Schema.Tuple([
    Schema.Literal("agreementReference"),
    Schema.Literal("catalogVersion"),
    Schema.Literal("deliveredAt"),
    Schema.Literal("deliveryOperator"),
    Schema.Literal("includedItems"),
    Schema.Literal("modificationState"),
    Schema.Literal("ownershipMode"),
    Schema.Literal("recipientCommit"),
    Schema.Literal("recipientRepository"),
    Schema.Literal("releaseTag"),
    Schema.Literal("sourceCommit"),
    Schema.Literal("sourceRepository"),
  ]),
  factoryRetainedAssets: Schema.Tuple([
    Schema.Literal("automation-control-plane"),
    Schema.Literal("private-source-registry"),
    Schema.Literal("release-infrastructure"),
    Schema.Literal("unlisted-customer-source"),
  ]),
  modes: Schema.Tuple([
    ManagedCustomerSourceMode,
    CustomizedCustomerSourceMode,
    EjectedCustomerSourceMode,
  ]),
}) {}

export class DistributionPolicyDocument extends Schema.Class<DistributionPolicyDocument>(
  "DistributionPolicyDocument"
)({
  catalogVersion: semver,
  customerSourcePolicy: CustomerSourcePolicy,
  license: nonEmptyString,
  registryItems: Schema.Array(DistributionRegistryItem),
  releaseOwner: Schema.Literal("designated-repository-maintainer"),
  releaseTag: nonEmptyString,
  repository: Schema.Literal("https://github.com/conacts/harness-template"),
  schemaVersion: Schema.Literal(2),
  securityReporting: Schema.Literal("private-github-issues"),
  support: Schema.Literal("latest-minor"),
  visibility: Schema.Literal("private"),
}) {}

export class SourceProvenanceDocument extends Schema.Class<SourceProvenanceDocument>(
  "SourceProvenanceDocument"
)({
  catalogVersion: semver,
  itemName: registryItemName,
  license: nonEmptyString,
  releaseTag: nonEmptyString,
  repository: Schema.Literal("https://github.com/conacts/harness-template"),
  schemaVersion: Schema.Literal(SOURCE_PROVENANCE_SCHEMA_VERSION),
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
