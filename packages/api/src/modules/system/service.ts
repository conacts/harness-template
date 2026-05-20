import type { HealthResponse, ReadinessCheck, ReadinessResponse } from "./schemas.js"

export type SystemService = {
  getHealth: () => HealthResponse
  getReadiness: () => Promise<ReadinessResponse>
}

export type CreateSystemServiceOptions = {
  checkDatabase?: () => Promise<ReadinessCheck>
}

export function createSystemService(options: CreateSystemServiceOptions = {}): SystemService {
  const checkDatabase = options.checkDatabase ?? defaultCheckDatabase

  return {
    getHealth: () => ({
      ok: true,
      service: "api",
    }),
    getReadiness: async () => {
      try {
        const database = await checkDatabase()

        return {
          database,
          ok: database.ok,
        }
      } catch (error) {
        return {
          database: {
            error: getErrorMessage(error),
            ok: false,
          },
          ok: false,
        }
      }
    },
  }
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
