import { createAgentsService, type AgentOrganizationContext } from "@repo/agents"
import { createMemoryAgentsRepository } from "@repo/agents/testing"
import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { executeFakeAgentRunEffect } from "./fake-executor.js"

const testDate = new Date("2026-05-24T12:00:00.000Z")

const testContext = {
  actor: {
    id: "key_123",
    type: "api_key",
  },
  correlationId: "corr_123",
  organizationId: "org_123",
  requestId: "req_123",
  workspaceId: "workspace_123",
} satisfies AgentOrganizationContext

describe("fake executor", () => {
  it("records fake execution steps and completes an existing agent run", async () => {
    const { repository, service } = createTestService()

    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const started = yield* service.startAgentRunEffect(testContext, {
          modelProfile: "fast",
          objective: "Run fake executor wiring.",
          origin: "api",
        })
        const execution = yield* executeFakeAgentRunEffect(service, {
          agentRunId: started.run.id,
          correlationId: started.run.correlationId,
          organizationId: started.run.organizationId,
          requestId: started.run.requestId,
          workspaceId: started.run.workspaceId,
        })
        const completed = yield* service.getAgentRunEffect(testContext, {
          agentRunId: started.run.id,
        })

        return {
          completed,
          execution,
        }
      })
    )

    expect(result.execution).toEqual({
      agentRunId: "agent_run_1",
      status: "completed",
    })
    expect(result.completed).toMatchObject({
      completedAt: testDate,
      id: "agent_run_1",
      status: "completed",
    })

    const steps = [...repository.listSteps()].sort((left, right) => left.sequence - right.sequence)

    expect(
      steps.map((step) => ({
        kind: step.kind,
        metadataJson: step.metadataJson,
        sequence: step.sequence,
        status: step.status,
        title: step.title,
      }))
    ).toEqual([
      {
        kind: "system",
        metadataJson: {
          executor: "fake",
          runtime: "apps/ai",
        },
        sequence: 0,
        status: "completed",
        title: "runtime accepted",
      },
      {
        kind: "system",
        metadataJson: {
          executor: "fake",
          runtime: "apps/ai",
        },
        sequence: 1,
        status: "completed",
        title: "fake execution completed",
      },
    ])
  })
})

function createTestService() {
  const repository = createMemoryAgentsRepository({
    now: () => testDate,
  })
  const auditRepository = createMemoryAuditEventRepository({
    now: () => testDate,
  })
  const service = createAgentsService({
    audit: createAuditService({
      createId: createSequenceIdFactory("audit"),
      getRepository: () => auditRepository,
      now: () => testDate,
    }),
    createPermissionSnapshotId: createSequenceIdFactory("agent_perm"),
    createRunId: createSequenceIdFactory("agent_run"),
    createStepId: createSequenceIdFactory("agent_step"),
    getRepository: () => repository,
    now: () => testDate,
  })

  return {
    repository,
    service,
  }
}

function createSequenceIdFactory(prefix: string): () => string {
  let sequence = 0

  return () => {
    sequence += 1

    return `${prefix}_${sequence}`
  }
}
