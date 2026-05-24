import { describe, expect, it } from "vitest"

import {
  agentApprovalRequestRecordInputBuilder,
  agentArtifactRecordInputBuilder,
  agentPermissionSnapshotRecordInputBuilder,
  agentProfileRecordInputBuilder,
  agentRunRecordInputBuilder,
  agentRunStepRecordInputBuilder,
  agentToolInvocationRecordInputBuilder,
  buildAgentApprovalRequestRecord,
  buildAgentArtifactRecord,
  buildAgentPermissionSnapshotRecord,
  buildAgentProfileRecord,
  buildAgentRunRecord,
  buildAgentRunStepRecord,
  buildAgentToolInvocationRecord,
} from "./index.js"

describe("agents testing helpers", () => {
  it("builds related agent lifecycle records", () => {
    const profile = buildAgentProfileRecord(
      agentProfileRecordInputBuilder().forOrganization("org_demo").slug("demo-agent").build()
    )
    const run = buildAgentRunRecord(
      agentRunRecordInputBuilder()
        .forOrganization(profile.organizationId ?? "org_demo")
        .forProfile(profile.id)
        .allowedTools(["exports.create"])
        .build()
    )
    const permissions = buildAgentPermissionSnapshotRecord(
      agentPermissionSnapshotRecordInputBuilder()
        .forRun(run.id)
        .forOrganization(run.organizationId)
        .permissions(["exports:create"])
        .allowedTools(run.allowedToolIdsJson)
        .build()
    )
    const tool = buildAgentToolInvocationRecord(
      agentToolInvocationRecordInputBuilder()
        .forRun(run.id)
        .forOrganization(run.organizationId)
        .tool({
          toolId: "exports.create",
          toolName: "exports_create",
        })
        .build()
    )
    const approval = buildAgentApprovalRequestRecord(
      agentApprovalRequestRecordInputBuilder()
        .forRun(run.id)
        .forToolInvocation(tool.id)
        .forOrganization(run.organizationId)
        .build()
    )
    const step = buildAgentRunStepRecord(
      agentRunStepRecordInputBuilder()
        .forRun(run.id)
        .forOrganization(run.organizationId)
        .sequence(2)
        .title("Created export")
        .build()
    )
    const artifact = buildAgentArtifactRecord(
      agentArtifactRecordInputBuilder()
        .forRun(run.id)
        .forOrganization(run.organizationId)
        .resource({
          resourceId: "export_demo",
          resourceType: "export_artifact",
        })
        .build()
    )

    expect(run.agentProfileId).toBe(profile.id)
    expect(run.allowedToolIdsJson).toEqual(["exports.create"])
    expect(permissions.agentRunId).toBe(run.id)
    expect(tool.agentRunId).toBe(run.id)
    expect(approval.toolInvocationId).toBe(tool.id)
    expect(step.sequence).toBe(2)
    expect(artifact.resourceType).toBe("export_artifact")
  })
})
