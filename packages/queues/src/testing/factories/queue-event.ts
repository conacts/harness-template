import { parseQueueEventEnvelope, queueEventNames, type QueueEventEnvelope } from "../../events.js"
import type { QueueEventEnvelopeFactoryInput } from "../types.js"

export function buildQueueEventEnvelope(
  overrides: QueueEventEnvelopeFactoryInput = {}
): QueueEventEnvelope {
  return parseQueueEventEnvelope({
    id: "evt_00000000-0000-4000-8000-000000000000",
    event: queueEventNames.workspace.created,
    version: 1,
    occurredAt: "2026-05-19T00:00:00.000Z",
    payload: {
      workspaceId: "workspace_123",
    },
    ...overrides,
  })
}
