import { readFile } from "node:fs/promises"

import { createPreviewDatabaseEnv } from "./env.js"
import { createGitHubPullRequestProvider } from "./github.js"
import { createPreviewDatabaseLifecycle } from "./lifecycle.js"
import { createNeonPreviewDatabaseProvider } from "./neon.js"
import { PreviewDatabaseLifecycleError } from "./types.js"
import { createVercelPreviewEnvironmentProvider } from "./vercel.js"

type GitHubEvent = {
  readonly action?: string
  readonly inputs?: {
    readonly action?: string
    readonly git_branch?: string
    readonly pull_request_number?: string
    readonly revision_sha?: string
  }
  readonly pull_request?: {
    readonly head?: { readonly ref?: string; readonly sha?: string }
    readonly number?: number
  }
}

const run = async () => {
  const eventPath = process.argv[2]

  if (eventPath === undefined) {
    throw new PreviewDatabaseLifecycleError(
      "invalid_invocation",
      "Usage: pnpm preview-database <github-event-path>"
    )
  }

  const env = createPreviewDatabaseEnv()
  const lifecycle = createPreviewDatabaseLifecycle({
    database: createNeonPreviewDatabaseProvider({
      apiKey: env.NEON_API_KEY,
      databaseName: env.NEON_DATABASE_NAME,
      parentBranchId: env.NEON_PARENT_BRANCH_ID,
      projectId: env.NEON_PROJECT_ID,
      roleName: env.NEON_ROLE_NAME,
    }),
    environment: createVercelPreviewEnvironmentProvider({
      projectId: env.VERCEL_API_PROJECT_ID,
      teamId: env.VERCEL_TEAM_ID,
      token: env.VERCEL_TOKEN,
    }),
    policy: {
      estimatedHourlyCostUsd: env.PREVIEW_DATABASE_ESTIMATED_HOURLY_COST_USD,
      maxActive: env.PREVIEW_DATABASE_MAX_ACTIVE,
      maxHourlyCostUsd: env.PREVIEW_DATABASE_MAX_HOURLY_COST_USD,
      ttlHours: env.PREVIEW_DATABASE_TTL_HOURS,
    },
    pullRequests: createGitHubPullRequestProvider({
      repository: env.GITHUB_REPOSITORY,
      token: env.GITHUB_TOKEN,
    }),
    repository: env.GITHUB_REPOSITORY,
  })

  const event = JSON.parse(await readFile(eventPath, "utf8")) as GitHubEvent
  const inputAction = event.inputs?.action
  const action = inputAction ?? event.action ?? "reconcile"
  const pullRequestNumber = event.pull_request?.number ?? Number(event.inputs?.pull_request_number)
  const gitBranch = event.pull_request?.head?.ref ?? event.inputs?.git_branch
  const revisionSha = event.pull_request?.head?.sha ?? event.inputs?.revision_sha

  return action === "closed" || action === "cleanup"
    ? lifecycle.cleanup({
        gitBranch: gitBranch ?? "",
        pullRequestNumber,
      })
    : action === "opened" ||
        action === "reopened" ||
        action === "synchronize" ||
        action === "provision"
      ? lifecycle.provision({
          gitBranch: gitBranch ?? "",
          pullRequestNumber,
          revisionSha: revisionSha ?? "",
        })
      : action === "reconcile"
        ? lifecycle.reconcile()
        : (() => {
            throw new PreviewDatabaseLifecycleError(
              "invalid_action",
              `Unsupported preview database action: ${action}.`
            )
          })()
}

try {
  const result = await run()

  process.stdout.write(`${JSON.stringify({ ok: true, result })}\n`)
} catch (error) {
  const known = error instanceof PreviewDatabaseLifecycleError
  process.stderr.write(
    `${JSON.stringify({
      error: {
        code: known ? error.code : "preview_database_failed",
        message: known ? error.message : "Preview database lifecycle failed.",
        retryable: known && error.retryable,
      },
      ok: false,
    })}\n`
  )
  process.exitCode = 1
}
