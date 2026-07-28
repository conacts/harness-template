import os from "node:os"
import path from "node:path"

import { Effect, Schema } from "effect"

export const RESOURCE_LEASE_SCHEMA_VERSION = 1

export const HARNESS_LEASED_PORT_KEYS = [
  "api",
  "app",
  "web",
  "email",
  "portlessProxy",
  "studio",
  "studioBridge",
] as const

export type HarnessLeasedPortKey = (typeof HARNESS_LEASED_PORT_KEYS)[number]

const tcpPortSchema = Schema.Number.check(
  Schema.isInt(),
  Schema.isBetween({ minimum: 1, maximum: 65_535 })
)
const legacyPortlessProxySchema = Schema.Number.check(
  Schema.isInt(),
  Schema.isBetween({ minimum: 0, maximum: 65_535 })
)

export class HarnessResourcePortsDocument extends Schema.Class<HarnessResourcePortsDocument>(
  "HarnessResourcePortsDocument"
)({
  api: tcpPortSchema,
  app: tcpPortSchema,
  email: tcpPortSchema,
  // A zero is an in-memory sentinel for leases written before proxy ports were leased.
  // Normal acquisition rejects it as outside the configured range and migration replaces it.
  portlessProxy: legacyPortlessProxySchema.pipe(
    Schema.withDecodingDefaultTypeKey(Effect.succeed(0))
  ),
  studio: tcpPortSchema,
  studioBridge: tcpPortSchema,
  web: tcpPortSchema,
}) {}

export class HarnessResourceLeaseDocument extends Schema.Class<HarnessResourceLeaseDocument>(
  "HarnessResourceLeaseDocument"
)({
  leaseId: Schema.String.check(Schema.isNonEmpty()),
  ports: HarnessResourcePortsDocument,
  repoRoot: Schema.String.check(Schema.isNonEmpty()),
  schemaVersion: Schema.Literal(RESOURCE_LEASE_SCHEMA_VERSION),
  workspaceSlug: Schema.String.check(Schema.isNonEmpty()),
  workspaceSource: Schema.Literals(["explicit", "implicit"]),
}) {}

export class HarnessResourceRegistryDocument extends Schema.Class<HarnessResourceRegistryDocument>(
  "HarnessResourceRegistryDocument"
)({
  leases: Schema.Array(HarnessResourceLeaseDocument),
  schemaVersion: Schema.Literal(RESOURCE_LEASE_SCHEMA_VERSION),
}) {}

export class HarnessWorktreeLeaseDocument extends Schema.Class<HarnessWorktreeLeaseDocument>(
  "HarnessWorktreeLeaseDocument"
)({
  lease: HarnessResourceLeaseDocument,
  registryPath: Schema.String.check(Schema.isNonEmpty()),
  schemaVersion: Schema.Literal(RESOURCE_LEASE_SCHEMA_VERSION),
}) {}

export type HarnessResourcePorts = Schema.Schema.Type<typeof HarnessResourcePortsDocument>
export type HarnessResourceLease = Schema.Schema.Type<typeof HarnessResourceLeaseDocument>
export type HarnessResourceLeaseMigration = {
  readonly changed: boolean
  readonly lease: HarnessResourceLease
  readonly previousLeaseId: string | null
}

export type HarnessResourcePortRange = {
  readonly basePort: number
  readonly portRange: number
}

export type HarnessResourcePortRanges = Record<HarnessLeasedPortKey, HarnessResourcePortRange>
export type HarnessResourcePortSeeds = Record<HarnessLeasedPortKey, string>
export type HarnessResourceRegistryScope = "host-shared" | "private"

export type AcquireHarnessResourceLeaseOptions = {
  readonly localLeasePath: string
  readonly lockTimeoutMs?: number
  readonly portRanges: HarnessResourcePortRanges
  readonly portSeeds: HarnessResourcePortSeeds
  readonly registryPath: string
  /**
   * Host-shared registries coordinate direct TCP ports across OS accounts.
   * Injected test registries remain private by default.
   */
  readonly registryScope?: HarnessResourceRegistryScope
  readonly repoRoot: string
  readonly workspaceSlug: string
  readonly workspaceSource: "explicit" | "implicit"
}

export class HarnessResourceLeaseError extends Schema.TaggedErrorClass<HarnessResourceLeaseError>()(
  "HarnessResourceLeaseError",
  {
    cause: Schema.Defect,
    code: Schema.String.check(Schema.isNonEmpty()),
    filePath: Schema.NullOr(Schema.String),
    message: Schema.String.check(Schema.isNonEmpty()),
  }
) {
  constructor(args: {
    readonly cause?: unknown
    readonly code: string
    readonly filePath?: string | null
    readonly message: string
  }) {
    super({
      cause: args.cause,
      code: args.code,
      filePath: args.filePath ?? null,
      message: args.message,
    })
  }
}

export function resolveDefaultHarnessResourceRegistryPath(): string {
  const hostRuntimeDirectory =
    process.platform === "win32"
      ? path.join(path.parse(os.homedir()).root, "Users", "Public")
      : "/var/tmp"

  return path.join(hostRuntimeDirectory, "harness", "resource-leases-v1.json")
}

export function stringifyLeaseDocument(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`
}

export function leaseFailure(args: {
  readonly cause?: unknown
  readonly code: string
  readonly filePath: string | null
  readonly message: string
}): Effect.Effect<never, HarnessResourceLeaseError> {
  return Effect.fail(new HarnessResourceLeaseError(args))
}
