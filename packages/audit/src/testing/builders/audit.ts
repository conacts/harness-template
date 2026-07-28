import type {
  AuditActor,
  AuditOutcome,
  AuditResource,
  RecordAuditEventInput,
} from "../../events.js"
import type { AuditMetadataInput } from "../../metadata.js"
import { buildRecordAuditEventInput } from "../factories/audit.js"

export class AuditEventInputBuilder {
  private constructor(private readonly value: Partial<RecordAuditEventInput>) {}

  static create(overrides: Partial<RecordAuditEventInput> = {}): AuditEventInputBuilder {
    return new AuditEventInputBuilder(buildRecordAuditEventInput(overrides))
  }

  with(overrides: Partial<RecordAuditEventInput>): AuditEventInputBuilder {
    return new AuditEventInputBuilder({
      ...this.value,
      ...overrides,
    })
  }

  action(action: string): AuditEventInputBuilder {
    return this.with({ action })
  }

  actor(actor: AuditActor): AuditEventInputBuilder {
    return this.with({ actor })
  }

  forOrganization(organizationId: string): AuditEventInputBuilder {
    return this.with({ organizationId })
  }

  metadata(metadata: AuditMetadataInput): AuditEventInputBuilder {
    return this.with({ metadata })
  }

  outcome(outcome: AuditOutcome): AuditEventInputBuilder {
    return this.with({ outcome })
  }

  resource(resource: AuditResource): AuditEventInputBuilder {
    return this.with({ resource })
  }

  target(target: AuditResource | null): AuditEventInputBuilder {
    return this.with({ target })
  }

  build(): RecordAuditEventInput {
    assertAuditEventInput(this.value)

    return { ...this.value }
  }
}

export function auditEventInputBuilder(
  overrides: Partial<RecordAuditEventInput> = {}
): AuditEventInputBuilder {
  return AuditEventInputBuilder.create(overrides)
}

function assertAuditEventInput(
  value: Partial<RecordAuditEventInput>
): asserts value is RecordAuditEventInput {
  const missing = [
    value.action !== undefined && value.action.length > 0 ? undefined : "action",
    value.actor ? undefined : "actor",
    value.organizationId !== undefined && value.organizationId.length > 0
      ? undefined
      : "organizationId",
    value.outcome ? undefined : "outcome",
    value.resource ? undefined : "resource",
  ].filter((key): key is string => key !== undefined)

  if (missing.length > 0) {
    throw new Error(`auditEventInputBuilder requires ${missing.join(", ")} before build().`)
  }
}
