import { createApiApp, createConnectorsApiService, createDocumentsApiService } from "@repo/api"
import { hasEnabledCronJobs } from "@repo/cron"
import {
  createInMemoryStorageBlobService,
  createStorageService,
  type StorageService,
} from "@repo/storage"
import { createVercelWorkspaceQueuePublisher } from "@repo/workspaces"

import { createApiAgentsService, shouldIncludeHarnessDevTools } from "./agent-service.js"
import { resolveApiDeploymentCapabilities } from "./deployment-runtime.js"
import { createApiExportsService } from "./export-service.js"
import { deploymentRuntime, env } from "./env.js"
import { createApiIngressRateLimitOptions } from "./ingress-rate-limit.js"

const workflows = await createApiWorkflowStarter()
const deploymentCapabilities = resolveApiDeploymentCapabilities(deploymentRuntime)
const { isDeploymentRuntime } = deploymentCapabilities
const requireSharedIngressRateLimitStore = isDeploymentRuntime || env.NODE_ENV === "production"
const ingressRateLimit = await createApiIngressRateLimitOptions({
  identitySecret: env.INGRESS_RATE_LIMIT_IDENTITY_SECRET,
  isDeploymentRuntime,
  nodeEnv: env.NODE_ENV,
})
const agentsService = await createApiAgentsService({
  includeHarnessDevTools: shouldIncludeHarnessDevTools({
    isDeploymentRuntime,
    nodeEnv: env.NODE_ENV,
  }),
})
const localStorageService = createLocalStorageService({
  blobReadWriteToken: env.BLOB_READ_WRITE_TOKEN,
  isDeploymentRuntime,
})

const app = createApiApp({
  agentsService,
  connectorsService: localStorageService
    ? createConnectorsApiService({ storage: localStorageService })
    : undefined,
  cronSecret: env.CRON_SECRET,
  documentsService: localStorageService
    ? createDocumentsApiService({ storage: localStorageService })
    : undefined,
  exportsService: createApiExportsService({ storage: localStorageService }),
  ingressRateLimit,
  requireSharedIngressRateLimitStore,
  workspaceQueuePublisher: deploymentCapabilities.useVercelWorkspaceQueue
    ? createVercelWorkspaceQueuePublisher()
    : undefined,
  workflows,
})

export default app

async function createApiWorkflowStarter() {
  if (
    !hasEnabledCronJobs() ||
    (process.env.VERCEL !== "1" && env.WORKFLOW_RUNTIME_ENABLED !== "1")
  ) {
    return undefined
  }

  const { createWorkflowStarter } = await import("@repo/workflows")

  return createWorkflowStarter()
}

function createLocalStorageService(input: {
  readonly blobReadWriteToken?: string
  readonly isDeploymentRuntime: boolean
}): StorageService | undefined {
  if (input.isDeploymentRuntime || input.blobReadWriteToken) {
    return undefined
  }

  const blobService = createInMemoryStorageBlobService()

  return createStorageService({
    getBlobService: () => blobService,
  })
}
