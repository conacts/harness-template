import type { ConnectorsTestRecord } from "../types.js"

export function buildConnectorsRecord(
  overrides: Partial<ConnectorsTestRecord> = {}
): ConnectorsTestRecord {
  return {
    id: "connectors_test",
    name: "Connectors Test",
    ...overrides,
  }
}
