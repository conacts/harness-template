import { buildOrganizationDigestWorkflowInput } from "../factories/organization-digest.js"
import type { OrganizationDigestWorkflowInputRecord } from "../types.js"

export type OrganizationDigestWorkflowInputBuilder = {
  readonly id: (value: string) => OrganizationDigestWorkflowInputBuilder
  readonly requestedAt: (value: string) => OrganizationDigestWorkflowInputBuilder
  readonly trigger: (
    value: OrganizationDigestWorkflowInputRecord["trigger"]
  ) => OrganizationDigestWorkflowInputBuilder
  readonly build: () => OrganizationDigestWorkflowInputRecord
}

export function organizationDigestWorkflowInputBuilder(
  overrides: Partial<OrganizationDigestWorkflowInputRecord> = {}
): OrganizationDigestWorkflowInputBuilder {
  let values = buildOrganizationDigestWorkflowInput(overrides)

  const builder: OrganizationDigestWorkflowInputBuilder = {
    id(value) {
      values = {
        ...values,
        id: value,
      }

      return builder
    },
    requestedAt(value) {
      values = {
        ...values,
        requestedAt: value,
      }

      return builder
    },
    trigger(value) {
      values = {
        ...values,
        trigger: value,
      }

      return builder
    },
    build() {
      return { ...values }
    },
  }

  return builder
}
