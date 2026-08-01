import { createHash } from "node:crypto"

import {
  PreviewDatabaseLifecycleError,
  type PreviewDatabaseBranch,
  type PreviewDatabaseProvider,
  type PreviewEnvironmentProvider,
  type PullRequestProvider,
} from "./types.js"

const managedPrefix = "codex-preview-"
const managedVariableKeys = new Set(["DATABASE_URL", "PREVIEW_DATABASE_REVISION_SHA"])

export type PreviewDatabasePolicy = {
  readonly estimatedHourlyCostUsd: number
  readonly maxActive: number
  readonly maxHourlyCostUsd: number
  readonly ttlHours: number
}

export type PreviewDatabaseLifecycle = {
  cleanup(input: { gitBranch: string; pullRequestNumber: number }): Promise<LifecycleResult>
  provision(input: ProvisionInput): Promise<LifecycleResult>
  reconcile(): Promise<ReconcileResult>
}

type ProvisionInput = {
  readonly gitBranch: string
  readonly pullRequestNumber: number
  readonly revisionSha: string
}

type LifecycleResult = {
  readonly branchName: string
  readonly operation: "cleaned" | "provisioned"
  readonly pullRequestNumber: number
  readonly revisionSha?: string
}

type ReconcileResult = {
  readonly deleted: readonly number[]
  readonly operation: "reconciled"
  readonly retained: readonly number[]
}

const assertPullRequestNumber = (pullRequestNumber: number): void => {
  if (!Number.isSafeInteger(pullRequestNumber) || pullRequestNumber <= 0) {
    throw new PreviewDatabaseLifecycleError(
      "invalid_pull_request",
      "The pull request number must be a positive integer."
    )
  }
}

const assertRevisionSha = (revisionSha: string): void => {
  if (!/^[a-f\d]{40}$/iu.test(revisionSha)) {
    throw new PreviewDatabaseLifecycleError(
      "invalid_revision",
      "The preview revision must be an exact 40-character Git commit SHA."
    )
  }
}

const assertGitBranch = (gitBranch: string): void => {
  if (gitBranch.trim().length === 0 || gitBranch.length > 250 || /[\r\n]/u.test(gitBranch)) {
    throw new PreviewDatabaseLifecycleError(
      "invalid_git_branch",
      "The preview Git branch is missing or invalid."
    )
  }
}

export const previewDatabaseBranchName = (
  repository: string,
  pullRequestNumber: number
): string => {
  assertPullRequestNumber(pullRequestNumber)
  const repositoryKey = createHash("sha256").update(repository).digest("hex").slice(0, 12)

  return `${managedPrefix}${repositoryKey}-pr-${pullRequestNumber}`
}

const pullRequestNumberFromBranch = (name: string, repository: string): number | undefined => {
  const prefix = `${managedPrefix}${createHash("sha256").update(repository).digest("hex").slice(0, 12)}-pr-`

  if (!name.startsWith(prefix)) {
    return undefined
  }

  const pullRequestNumber = Number(name.slice(prefix.length))
  return Number.isSafeInteger(pullRequestNumber) && pullRequestNumber > 0
    ? pullRequestNumber
    : undefined
}

const assertPolicy = (policy: PreviewDatabasePolicy): void => {
  if (!Number.isSafeInteger(policy.maxActive) || policy.maxActive <= 0) {
    throw new PreviewDatabaseLifecycleError("invalid_policy", "maxActive must be positive.")
  }

  if (!Number.isFinite(policy.ttlHours) || policy.ttlHours <= 0) {
    throw new PreviewDatabaseLifecycleError("invalid_policy", "ttlHours must be positive.")
  }

  if (
    !Number.isFinite(policy.estimatedHourlyCostUsd) ||
    policy.estimatedHourlyCostUsd < 0 ||
    !Number.isFinite(policy.maxHourlyCostUsd) ||
    policy.maxHourlyCostUsd < 0
  ) {
    throw new PreviewDatabaseLifecycleError(
      "invalid_policy",
      "Preview database cost limits must be non-negative."
    )
  }
}

export const createPreviewDatabaseLifecycle = ({
  database,
  environment,
  now = () => new Date(),
  policy,
  pullRequests,
  repository,
}: {
  readonly database: PreviewDatabaseProvider
  readonly environment: PreviewEnvironmentProvider
  readonly now?: () => Date
  readonly policy: PreviewDatabasePolicy
  readonly pullRequests: PullRequestProvider
  readonly repository: string
}): PreviewDatabaseLifecycle => {
  assertPolicy(policy)

  if (!/^[^/\s]+\/[^/\s]+$/u.test(repository)) {
    throw new PreviewDatabaseLifecycleError(
      "invalid_repository",
      "The repository must use the owner/name format."
    )
  }

  const branchNameFor = (pullRequestNumber: number) =>
    previewDatabaseBranchName(repository, pullRequestNumber)

  const cleanupBranch = async (
    branch: PreviewDatabaseBranch | undefined,
    gitBranch: string
  ): Promise<void> => {
    const variables = await environment.listVariables(gitBranch)

    for (const variable of variables) {
      if (managedVariableKeys.has(variable.key)) {
        await environment.deleteVariable(variable.id)
      }
    }

    if (branch !== undefined) {
      await database.deleteBranch(branch.id)
    }
  }

  return {
    async provision({ gitBranch, pullRequestNumber, revisionSha }) {
      assertPullRequestNumber(pullRequestNumber)
      assertRevisionSha(revisionSha)
      assertGitBranch(gitBranch)

      const branchName = branchNameFor(pullRequestNumber)
      const branches = await database.listBranches()
      let branch = branches.find((candidate) => candidate.name === branchName)

      if (branch === undefined) {
        const active = branches.filter(
          (candidate) => pullRequestNumberFromBranch(candidate.name, repository) !== undefined
        )
        const projectedCost = (active.length + 1) * policy.estimatedHourlyCostUsd

        if (active.length >= policy.maxActive || projectedCost > policy.maxHourlyCostUsd) {
          throw new PreviewDatabaseLifecycleError(
            "preview_database_limit",
            "Preview database capacity or cost policy would be exceeded."
          )
        }

        branch = await database.createBranch(branchName)
      }

      const connectionUri = await database.getConnectionUri(branch.id)
      await environment.upsertVariable({
        gitBranch,
        key: "DATABASE_URL",
        sensitive: true,
        value: connectionUri,
      })
      await environment.upsertVariable({
        gitBranch,
        key: "PREVIEW_DATABASE_REVISION_SHA",
        sensitive: false,
        value: revisionSha,
      })

      return { branchName, operation: "provisioned", pullRequestNumber, revisionSha }
    },

    async cleanup({ gitBranch, pullRequestNumber }) {
      assertPullRequestNumber(pullRequestNumber)
      assertGitBranch(gitBranch)
      const branchName = branchNameFor(pullRequestNumber)
      const branch = (await database.listBranches()).find(
        (candidate) => candidate.name === branchName
      )

      await cleanupBranch(branch, gitBranch)
      return { branchName, operation: "cleaned", pullRequestNumber }
    },

    async reconcile() {
      const deleted: number[] = []
      const retained: number[] = []
      const branches = await database.listBranches()
      const expiresBefore = now().getTime() - policy.ttlHours * 60 * 60 * 1000

      for (const branch of branches) {
        const pullRequestNumber = pullRequestNumberFromBranch(branch.name, repository)

        if (pullRequestNumber === undefined) {
          continue
        }

        const createdAt = Date.parse(branch.createdAt)
        const expired = !Number.isFinite(createdAt) || createdAt <= expiresBefore
        const pullRequest = await pullRequests.get(pullRequestNumber)

        if (pullRequest.open && !expired) {
          retained.push(pullRequestNumber)
          continue
        }

        await cleanupBranch(branch, pullRequest.gitBranch)
        deleted.push(pullRequestNumber)
      }

      return { deleted, operation: "reconciled", retained }
    },
  }
}
