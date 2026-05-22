import type { AuditActor, AuditContext, AuditService } from "@repo/audit"
import { Effect } from "effect"

import type { AgentOrganizationContext } from "../agents.js"
import {
  agentApprovalRequestResourceType,
  agentArtifactResourceType,
  agentProfileResourceType,
  agentRunResourceType,
  agentRunStepResourceType,
  agentToolInvocationResourceType,
} from "../agents.js"
import { AgentsAuditRecordError } from "../errors.js"
import type {
  AgentApprovalRequestRecord,
  AgentArtifactRecord,
  AgentProfileRecord,
  AgentRunRecord,
  AgentRunStepRecord,
  AgentToolInvocationRecord,
} from "../repository.js"
import { agentAuditActions } from "./actions.js"

export function recordAgentProfileCreatedAuditEffect(
  auditService: AuditService,
  input: {
    readonly actor: AgentOrganizationContext["actor"]
    readonly context: AuditContext
    readonly profile: AgentProfileRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: agentAuditActions.profileCreated,
      actor: resolveAgentAuditActor(input.actor),
      context: input.context,
      metadata: {
        defaultModelProfile: input.profile.defaultModelProfile,
        instructionsVersion: input.profile.instructionsVersion,
        slug: input.profile.slug,
        status: input.profile.status,
      },
      occurredAt: input.profile.createdAt,
      organizationId: input.profile.organizationId ?? "",
      outcome: "success",
      resource: {
        id: input.profile.id,
        type: agentProfileResourceType,
      },
    })
    .pipe(Effect.mapError((cause) => new AgentsAuditRecordError({ cause })))
}

export function recordAgentRunStartedAuditEffect(
  auditService: AuditService,
  input: {
    readonly actor: AgentOrganizationContext["actor"]
    readonly run: AgentRunRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: agentAuditActions.runStarted,
      actor: resolveAgentAuditActor(input.actor),
      context: createRunAuditContext(input.run),
      metadata: createRunMetadata(input.run),
      occurredAt: input.run.startedAt ?? input.run.createdAt,
      organizationId: input.run.organizationId,
      outcome: "success",
      resource: {
        id: input.run.id,
        type: agentRunResourceType,
      },
    })
    .pipe(Effect.mapError((cause) => new AgentsAuditRecordError({ cause })))
}

export function recordAgentRunStepRecordedAuditEffect(
  auditService: AuditService,
  input: {
    readonly actor: AgentOrganizationContext["actor"]
    readonly step: AgentRunStepRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: agentAuditActions.runStepRecorded,
      actor: resolveAgentAuditActor(input.actor),
      metadata: {
        aiGenerationId: input.step.aiGenerationId,
        approvalRequestId: input.step.approvalRequestId,
        kind: input.step.kind,
        sequence: input.step.sequence,
        status: input.step.status,
        toolInvocationId: input.step.toolInvocationId,
        workspaceId: input.step.workspaceId,
      },
      occurredAt:
        input.step.completedAt ??
        input.step.failedAt ??
        input.step.startedAt ??
        input.step.createdAt,
      organizationId: input.step.organizationId,
      outcome: input.step.status === "failed" ? "failure" : "success",
      resource: {
        id: input.step.agentRunId,
        type: agentRunResourceType,
      },
      target: {
        id: input.step.id,
        type: agentRunStepResourceType,
      },
    })
    .pipe(Effect.mapError((cause) => new AgentsAuditRecordError({ cause })))
}

export function recordAgentToolInvokedAuditEffect(
  auditService: AuditService,
  input: {
    readonly actor: AgentOrganizationContext["actor"]
    readonly toolInvocation: AgentToolInvocationRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: agentAuditActions.toolInvoked,
      actor: resolveAgentAuditActor(input.actor),
      metadata: {
        aiGenerationId: input.toolInvocation.aiGenerationId,
        approvalRequired: input.toolInvocation.approvalRequired,
        inputHash: input.toolInvocation.inputHash,
        outputHash: input.toolInvocation.outputHash,
        status: input.toolInvocation.status,
        toolCallId: input.toolInvocation.toolCallId,
        toolId: input.toolInvocation.toolId,
        toolName: input.toolInvocation.toolName,
        workspaceId: input.toolInvocation.workspaceId,
      },
      occurredAt:
        input.toolInvocation.completedAt ??
        input.toolInvocation.failedAt ??
        input.toolInvocation.deniedAt ??
        input.toolInvocation.canceledAt ??
        input.toolInvocation.startedAt ??
        input.toolInvocation.createdAt,
      organizationId: input.toolInvocation.organizationId,
      outcome: input.toolInvocation.status === "failed" ? "failure" : "success",
      resource: {
        id: input.toolInvocation.agentRunId,
        type: agentRunResourceType,
      },
      target: {
        id: input.toolInvocation.id,
        type: agentToolInvocationResourceType,
      },
    })
    .pipe(Effect.mapError((cause) => new AgentsAuditRecordError({ cause })))
}

export function recordAgentApprovalRequestedAuditEffect(
  auditService: AuditService,
  input: {
    readonly actor: AgentOrganizationContext["actor"]
    readonly approval: AgentApprovalRequestRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: agentAuditActions.approvalRequested,
      actor: resolveAgentAuditActor(input.actor),
      metadata: createApprovalMetadata(input.approval),
      occurredAt: input.approval.createdAt,
      organizationId: input.approval.organizationId,
      outcome: "success",
      resource: {
        id: input.approval.agentRunId,
        type: agentRunResourceType,
      },
      target: {
        id: input.approval.id,
        type: agentApprovalRequestResourceType,
      },
    })
    .pipe(Effect.mapError((cause) => new AgentsAuditRecordError({ cause })))
}

export function recordAgentApprovalResolvedAuditEffect(
  auditService: AuditService,
  input: {
    readonly actor: AgentOrganizationContext["actor"]
    readonly approval: AgentApprovalRequestRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: agentAuditActions.approvalResolved,
      actor: resolveAgentAuditActor(input.actor),
      metadata: createApprovalMetadata(input.approval),
      occurredAt: input.approval.resolvedAt ?? input.approval.updatedAt,
      organizationId: input.approval.organizationId,
      outcome: input.approval.status === "denied" ? "denied" : "success",
      resource: {
        id: input.approval.agentRunId,
        type: agentRunResourceType,
      },
      target: {
        id: input.approval.id,
        type: agentApprovalRequestResourceType,
      },
    })
    .pipe(Effect.mapError((cause) => new AgentsAuditRecordError({ cause })))
}

export function recordAgentArtifactRecordedAuditEffect(
  auditService: AuditService,
  input: {
    readonly actor: AgentOrganizationContext["actor"]
    readonly artifact: AgentArtifactRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: agentAuditActions.artifactRecorded,
      actor: resolveAgentAuditActor(input.actor),
      metadata: {
        artifactType: input.artifact.artifactType,
        conversationMessageId: input.artifact.conversationMessageId,
        documentId: input.artifact.documentId,
        storageObjectId: input.artifact.storageObjectId,
        workspaceId: input.artifact.workspaceId,
      },
      occurredAt: input.artifact.createdAt,
      organizationId: input.artifact.organizationId,
      outcome: "success",
      resource: {
        id: input.artifact.agentRunId,
        type: agentRunResourceType,
      },
      target: {
        id: input.artifact.id,
        type: agentArtifactResourceType,
      },
    })
    .pipe(Effect.mapError((cause) => new AgentsAuditRecordError({ cause })))
}

export function recordAgentRunCompletedAuditEffect(
  auditService: AuditService,
  input: {
    readonly actor: AgentOrganizationContext["actor"]
    readonly run: AgentRunRecord
  }
) {
  return recordAgentRunTerminalAuditEffect(auditService, {
    action: agentAuditActions.runCompleted,
    actor: input.actor,
    message: "Agent run completed.",
    outcome: "success",
    run: input.run,
  })
}

export function recordAgentRunFailedAuditEffect(
  auditService: AuditService,
  input: {
    readonly actor: AgentOrganizationContext["actor"]
    readonly run: AgentRunRecord
  }
) {
  return recordAgentRunTerminalAuditEffect(auditService, {
    action: agentAuditActions.runFailed,
    actor: input.actor,
    message: "Agent run failed.",
    outcome: "failure",
    run: input.run,
  })
}

export function recordAgentRunCanceledAuditEffect(
  auditService: AuditService,
  input: {
    readonly actor: AgentOrganizationContext["actor"]
    readonly run: AgentRunRecord
  }
) {
  return recordAgentRunTerminalAuditEffect(auditService, {
    action: agentAuditActions.runCanceled,
    actor: input.actor,
    message: "Agent run canceled.",
    outcome: "skipped",
    run: input.run,
  })
}

export function resolveAgentAuditActor(actor: AgentOrganizationContext["actor"]): AuditActor {
  if (actor.type === "agent") {
    return {
      id: actor.id,
      type: "ai",
    }
  }

  return {
    id: actor.id,
    type: actor.type,
  }
}

function recordAgentRunTerminalAuditEffect(
  auditService: AuditService,
  input: {
    readonly action: string
    readonly actor: AgentOrganizationContext["actor"]
    readonly message: string
    readonly outcome: "failure" | "skipped" | "success"
    readonly run: AgentRunRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: input.action,
      actor: resolveAgentAuditActor(input.actor),
      context: createRunAuditContext(input.run),
      message: input.message,
      metadata: createRunMetadata(input.run),
      occurredAt:
        input.run.completedAt ?? input.run.failedAt ?? input.run.canceledAt ?? input.run.updatedAt,
      organizationId: input.run.organizationId,
      outcome: input.outcome,
      resource: {
        id: input.run.id,
        type: agentRunResourceType,
      },
    })
    .pipe(Effect.mapError((cause) => new AgentsAuditRecordError({ cause })))
}

function createRunAuditContext(run: AgentRunRecord): AuditContext {
  return {
    correlationId: run.correlationId,
    idempotencyKey: run.idempotencyKey,
    requestId: run.requestId,
    workflowRunId: run.workflowRunId,
  }
}

function createRunMetadata(run: AgentRunRecord) {
  return {
    agentProfileId: run.agentProfileId,
    allowedToolCount: run.allowedToolIdsJson.length,
    conversationId: run.conversationId,
    conversationStreamId: run.conversationStreamId,
    errorCode: run.errorCode,
    hasBudget: run.budgetJson !== null,
    hasPolicy: run.policyJson !== null,
    modelProfile: run.modelProfile,
    origin: run.origin,
    status: run.status,
    triggerMessageId: run.triggerMessageId,
    workspaceId: run.workspaceId,
  }
}

function createApprovalMetadata(approval: AgentApprovalRequestRecord) {
  return {
    expiresAt: approval.expiresAt?.toISOString() ?? null,
    resolvedByUserId: approval.resolvedByUserId,
    status: approval.status,
    toolInvocationId: approval.toolInvocationId,
    workspaceId: approval.workspaceId,
  }
}
