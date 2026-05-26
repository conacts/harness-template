import { buildConnectorsRecord } from "../factories/connectors.js"
import type { ConnectorsTestRecord } from "../types.js"

export type ConnectorsBuilder = {
  readonly id: (value: string) => ConnectorsBuilder
  readonly name: (value: string) => ConnectorsBuilder
  readonly build: () => ConnectorsTestRecord
}

export function connectorsBuilder(
  overrides: Partial<ConnectorsTestRecord> = {}
): ConnectorsBuilder {
  let values = buildConnectorsRecord(overrides)

  const builder: ConnectorsBuilder = {
    id(value) {
      values = {
        ...values,
        id: value,
      }

      return builder
    },
    name(value) {
      values = {
        ...values,
        name: value,
      }

      return builder
    },
    build() {
      return { ...values }
    },
  }

  return builder
}
