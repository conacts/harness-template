import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { buildAgentArtifactRecord, buildAgentRunRecord } from "../testing/factories/index.js"
import { createMemoryAgentsRepository } from "../testing/repository.js"
import { createAgentsService } from "./factory.js"

describe("agent resource link reader", () => {
  it.effect("returns narrow run and artifact scope without exposing foreign records", () =>
    Effect.gen(function* () {
      const repository = createMemoryAgentsRepository({
        artifacts: [buildAgentArtifactRecord()],
        runs: [buildAgentRunRecord()],
      })
      const service = createAgentsService({
        getRepository: () => repository,
        persistenceMode: "direct",
      })

      const run = yield* service.getAgentResourceLinkTargetEffect({
        organizationId: "org_agents_test",
        resourceId: "agent_run_test",
        resourceType: "agent_run",
      })
      const artifact = yield* service.getAgentResourceLinkTargetEffect({
        organizationId: "org_agents_test",
        resourceId: "agent_artifact_test",
        resourceType: "agent_artifact",
      })
      const foreign = yield* service.getAgentResourceLinkTargetEffect({
        organizationId: "org_other",
        resourceId: "agent_run_test",
        resourceType: "agent_run",
      })

      assert.deepStrictEqual(run, {
        id: "agent_run_test",
        organizationId: "org_agents_test",
        workspaceId: "workspace_agents_test",
      })
      assert.deepStrictEqual(artifact, {
        id: "agent_artifact_test",
        organizationId: "org_agents_test",
        workspaceId: "workspace_agents_test",
      })
      assert.isNull(foreign)
    })
  )
})
