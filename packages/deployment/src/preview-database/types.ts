export type PreviewDatabaseBranch = {
  readonly createdAt: string
  readonly id: string
  readonly name: string
}

type PreviewEnvironmentVariable = {
  readonly id: string
  readonly key: string
}

export interface PreviewDatabaseProvider {
  createBranch(name: string): Promise<PreviewDatabaseBranch>
  deleteBranch(branchId: string): Promise<void>
  getConnectionUri(branchId: string): Promise<string>
  listBranches(): Promise<readonly PreviewDatabaseBranch[]>
}

export interface PreviewEnvironmentProvider {
  deleteVariable(variableId: string): Promise<void>
  listVariables(gitBranch: string): Promise<readonly PreviewEnvironmentVariable[]>
  upsertVariable(input: {
    readonly gitBranch: string
    readonly key: "DATABASE_URL" | "PREVIEW_DATABASE_REVISION_SHA"
    readonly sensitive: boolean
    readonly value: string
  }): Promise<void>
}

export interface PullRequestProvider {
  get(pullRequestNumber: number): Promise<{ readonly gitBranch: string; readonly open: boolean }>
}

export class PreviewDatabaseLifecycleError extends Error {
  readonly code: string
  readonly retryable: boolean

  constructor(code: string, message: string, retryable = false, cause?: unknown) {
    super(message, { cause })
    this.name = "PreviewDatabaseLifecycleError"
    this.code = code
    this.retryable = retryable
  }
}
