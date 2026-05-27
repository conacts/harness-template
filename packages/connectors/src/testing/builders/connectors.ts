import type { ConnectorConnectionRecord } from "../../repository.js"
import { buildConnectorConnectionRecord } from "../factories/connectors.js"

export type ConnectorConnectionBuilder = {
  readonly build: () => ConnectorConnectionRecord
  readonly displayName: (value: string) => ConnectorConnectionBuilder
  readonly id: (value: string) => ConnectorConnectionBuilder
  readonly organizationId: (value: string) => ConnectorConnectionBuilder
}

export function connectorConnectionBuilder(
  overrides: Partial<ConnectorConnectionRecord> = {}
): ConnectorConnectionBuilder {
  let values = buildConnectorConnectionRecord(overrides)

  const builder: ConnectorConnectionBuilder = {
    build() {
      return { ...values }
    },
    displayName(value) {
      values = {
        ...values,
        displayName: value,
      }

      return builder
    },
    id(value) {
      values = {
        ...values,
        id: value,
      }

      return builder
    },
    organizationId(value) {
      values = {
        ...values,
        organizationId: value,
      }

      return builder
    },
  }

  return builder
}
