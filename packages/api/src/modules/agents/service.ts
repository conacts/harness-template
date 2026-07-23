import { createAgentExecutionLinkValidator, createAgentsService } from "@repo/agents"
import { createAiGenerationReader } from "@repo/ai"

import {
  cancelRunEffect,
  completeRunEffect,
  createProfileEffect,
  failRunEffect,
  getRunEffect,
  listRunsEffect,
  recordArtifactEffect,
  recordStepEffect,
  recordToolInvocationEffect,
  requestApprovalEffect,
  requestToolApprovalEffect,
  resolveApprovalEffect,
  startRunEffect,
} from "./service/operations.js"
import type { AgentsApiService, CreateAgentsApiServiceOptions } from "./service/types.js"

export type {
  AgentsApiService,
  AgentsApiServiceEffect,
  CreateAgentsApiServiceOptions,
} from "./service/types.js"

export function createAgentsApiService(
  options: CreateAgentsApiServiceOptions = {}
): AgentsApiService {
  const agents =
    options.agents ??
    createAgentsService({
      executionLinks: createAgentExecutionLinkValidator({
        aiGenerations: createAiGenerationReader(),
      }),
    })

  return {
    cancelRunEffect: (actor, input) => cancelRunEffect(agents, actor, input),
    completeRunEffect: (actor, input) => completeRunEffect(agents, actor, input),
    createProfileEffect: (actor, input) => createProfileEffect(agents, actor, input),
    failRunEffect: (actor, input) => failRunEffect(agents, actor, input),
    getRunEffect: (actor, input) => getRunEffect(agents, actor, input),
    listRunsEffect: (actor, input) => listRunsEffect(agents, actor, input),
    recordArtifactEffect: (actor, input) => recordArtifactEffect(agents, actor, input),
    recordStepEffect: (actor, input) => recordStepEffect(agents, actor, input),
    recordToolInvocationEffect: (actor, input) => recordToolInvocationEffect(agents, actor, input),
    requestApprovalEffect: (actor, input) => requestApprovalEffect(agents, actor, input),
    requestToolApprovalEffect: (actor, input) => requestToolApprovalEffect(agents, actor, input),
    resolveApprovalEffect: (actor, input) => resolveApprovalEffect(agents, actor, input),
    startRunEffect: (actor, input) => startRunEffect(agents, actor, input),
  }
}
