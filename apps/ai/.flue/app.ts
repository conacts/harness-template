import { Hono } from "hono"
import { z } from "zod"

import { parseFlueApiEnv } from "./env.js"
import { executeAgentRun } from "./internal/agent-run-executor.js"

const app = new Hono()
const executeAgentRunRequestSchema = z
  .object({
    agentRunId: z.string().min(1),
    allowedToolIds: z.array(z.string().min(1)).optional(),
    correlationId: z.string().min(1).nullable().optional(),
    modelProfile: z.string().min(1).optional(),
    objective: z.string().min(1).optional(),
    organizationId: z.string().min(1),
    origin: z.string().min(1).optional(),
    permissions: z.array(z.string().min(1)).optional(),
    requestId: z.string().min(1).nullable().optional(),
    requestedAt: z.string().min(1).optional(),
    workspaceId: z.string().min(1).nullable().optional(),
  })
  .passthrough()

app.get("/health", (c) =>
  c.json({
    ok: true,
    service: "ai",
  })
)

app.post("/internal/agent-runs/:agentRunId/execute", async (c) => {
  const env = parseFlueApiEnv(c.env as Record<string, unknown>)
  const token = readBearerToken(c.req.header("authorization"))

  if (!token || !constantTimeEqual(token, env.AGENT_RUNTIME_SERVICE_TOKEN)) {
    return c.json(
      {
        code: "AI_INTERNAL_UNAUTHORIZED",
        error: "The request is missing a valid internal service token.",
      },
      401
    )
  }

  const body = await readJsonBody(c.req.raw)
  const parsed = executeAgentRunRequestSchema.safeParse(body)

  if (!parsed.success) {
    return c.json(
      {
        code: "AI_INTERNAL_INVALID_REQUEST",
        error: "The internal agent run dispatch request is invalid.",
      },
      400
    )
  }

  const agentRunId = c.req.param("agentRunId")

  if (parsed.data.agentRunId !== agentRunId) {
    return c.json(
      {
        code: "AI_INTERNAL_AGENT_RUN_MISMATCH",
        error: "The path agent run id must match the request body.",
      },
      400
    )
  }

  const execution = executeAgentRun(parsed.data, env)

  registerBackgroundExecution(c, execution)

  return c.json(
    {
      accepted: true,
      agentRunId,
      status: "accepted",
    },
    202
  )
})

app.post("/processes/:id/runs", async (c) =>
  forwardToFlue(c.req.raw, c.env, `/agents/process/${encodeURIComponent(c.req.param("id"))}`, {
    "x-webhook": "true",
  })
)
app.get("/processes/runs/:runId", async (c) =>
  forwardToFlue(c.req.raw, c.env, `/runs/${encodeURIComponent(c.req.param("runId"))}`)
)
app.get("/processes/runs/:runId/events", async (c) =>
  forwardToFlue(c.req.raw, c.env, `/runs/${encodeURIComponent(c.req.param("runId"))}/events`)
)
app.get("/processes/runs/:runId/stream", async (c) =>
  forwardToFlue(c.req.raw, c.env, `/runs/${encodeURIComponent(c.req.param("runId"))}/stream`)
)

app.notFound((c) =>
  c.json(
    {
      code: "AI_ROUTE_NOT_FOUND",
      error: "The requested AI route does not exist.",
    },
    404
  )
)

export default app

function readBearerToken(header: string | undefined): string | null {
  const prefix = "Bearer "

  return header?.startsWith(prefix) ? header.slice(prefix.length) : null
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) {
    return false
  }

  let difference = 0

  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index)
  }

  return difference === 0
}

async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch {
    return null
  }
}

async function forwardToFlue(
  request: Request,
  env: unknown,
  pathname: string,
  headerOverrides: Record<string, string> = {}
): Promise<Response> {
  const flueRoutes = await getFlueRoutes()
  const url = new URL(request.url)
  url.pathname = pathname

  const headers = new Headers(request.headers)
  for (const [key, value] of Object.entries(headerOverrides)) {
    headers.set(key, value)
  }

  return flueRoutes.fetch(
    new Request(url, {
      body:
        request.method === "GET" || request.method === "HEAD" ? undefined : await request.text(),
      headers,
      method: request.method,
    }),
    env
  )
}

type FlueRoutes = {
  readonly fetch: (request: Request, env?: unknown) => Promise<Response> | Response
}

let flueRoutesPromise: Promise<FlueRoutes> | null = null

function getFlueRoutes(): Promise<FlueRoutes> {
  flueRoutesPromise ??= import("@flue/runtime/app").then((runtime) => runtime.flue())

  return flueRoutesPromise
}

function registerBackgroundExecution(context: unknown, execution: Promise<unknown>): void {
  const executionContext = (
    context as { executionCtx?: { waitUntil?: (promise: Promise<unknown>) => void } }
  ).executionCtx

  if (executionContext?.waitUntil) {
    executionContext.waitUntil(execution)
    return
  }

  void execution.catch(() => undefined)
}
