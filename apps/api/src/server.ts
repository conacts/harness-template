import { createApiApp } from "@repo/api"
import { isVercelRuntime } from "@repo/deployment/vercel"
import { createVercelWorkspaceQueuePublisher } from "@repo/workspaces"

import { createApiAgentsService, shouldIncludeHarnessDevTools } from "./agent-service.js"
import { env } from "./env.js"

const workflows = await createApiWorkflowStarter()
const isDeploymentRuntime = isVercelRuntime()
const agentsService = await createApiAgentsService({
  agentRuntime: {
    serviceToken: env.AGENT_RUNTIME_SERVICE_TOKEN,
    url: env.AGENT_RUNTIME_URL,
  },
  includeHarnessDevTools: shouldIncludeHarnessDevTools({
    isDeploymentRuntime,
    nodeEnv: env.NODE_ENV,
  }),
})

const app = createApiApp({
  agentsService,
  cronSecret: env.CRON_SECRET,
  workspaceQueuePublisher: isDeploymentRuntime ? createVercelWorkspaceQueuePublisher() : undefined,
  workflows,
})

export default app

async function createApiWorkflowStarter() {
  if (process.env.VERCEL !== "1" && env.WORKFLOW_RUNTIME_ENABLED !== "1") {
    return undefined
  }

  const { createWorkflowStarter } = await import("@repo/workflows")

  return createWorkflowStarter()
}
