import { Hono } from "hono"
import { requestId } from "hono/request-id"
import { secureHeaders } from "hono/secure-headers"

type ReadinessCheck = {
  ok: boolean
  error?: string
}

type CreateApiAppOptions = {
  checkDatabase?: () => Promise<ReadinessCheck>
}

async function defaultCheckDatabase(): Promise<ReadinessCheck> {
  const { pool } = await import("@repo/db/client")

  await pool.query("select 1")

  return { ok: true }
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }

  return "Unknown readiness error."
}

export function createApiApp(options: CreateApiAppOptions = {}) {
  const checkDatabase = options.checkDatabase ?? defaultCheckDatabase
  const app = new Hono()

  app.use("*", requestId())
  app.use("*", secureHeaders())

  app.get("/health", (c) =>
    c.json({
      ok: true,
      service: "api",
    })
  )

  app.get("/ready", async (c) => {
    try {
      const database = await checkDatabase()

      if (!database.ok) {
        c.status(503)

        return c.json({
          ok: false,
          database,
        })
      }

      return c.json({
        ok: true,
        database,
      })
    } catch (error) {
      c.status(503)

      return c.json({
        ok: false,
        database: {
          ok: false,
          error: getErrorMessage(error),
        },
      })
    }
  })

  return app
}

export const app = createApiApp()

export type ApiApp = ReturnType<typeof createApiApp>
