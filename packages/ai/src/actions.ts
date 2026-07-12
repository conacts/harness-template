import { defineAction, type ActionDefinition } from "@repo/actions"

import { aiSdkSurfaceMethods } from "./action-surfaces.js"
import { aiAuditActions } from "./audit/actions.js"

const generationAuditExpectations = [
  { action: aiAuditActions.generationStarted, outcomes: ["success"] },
  { action: aiAuditActions.generationCompleted, outcomes: ["success"] },
  { action: aiAuditActions.generationFailed, outcomes: ["failure"] },
] satisfies ActionDefinition["auditExpectations"]

export const aiActionManifest = [
  defineAction({
    auditExpectations: generationAuditExpectations,
    id: "ai.generation.text.generate",
    kind: "mutation",
    owner: "@repo/ai",
    requiredPermissions: [{ permissions: ["create"], resource: "ai_generation" }],
    surfaces: [{ operationId: "generateAiText", type: "api" }],
    trustedActorTypes: ["workflow", "system"],
  }),
  defineAction({
    auditExpectations: generationAuditExpectations,
    id: "ai.generation.object.generate",
    kind: "mutation",
    owner: "@repo/ai",
    requiredPermissions: [{ permissions: ["create"], resource: "ai_generation" }],
    surfaces: [{ method: aiSdkSurfaceMethods.generateObject, type: "sdk" }],
    trustedActorTypes: ["workflow", "system"],
  }),
] satisfies readonly ActionDefinition[]
