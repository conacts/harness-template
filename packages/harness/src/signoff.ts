import { spawn, spawnSync } from "node:child_process"

import { Effect, Exit } from "effect"

import { HarnessChildProcessError, HarnessCommandError } from "./errors.js"
import { createSignoffTimingSession, type SignoffTimingDependencies } from "./signoff-timing.js"

export const SIGNOFF_EXTENSION_REPOSITORY = "basecamp/gh-signoff"
export const SIGNOFF_EXTENSION_REVISION = "e8bec4839cf7e01727fd5d53fd66d6f401f4105e"
export const SIGNOFF_EXTENSION_VERSION = "0.2.1"
export const SIGNOFF_CONTEXT = "ci"
export const SIGNOFF_STATUS_CONTEXT = `signoff/${SIGNOFF_CONTEXT}`

export type SignoffCommandSpec = {
  readonly args: readonly string[]
  readonly command: string
  readonly cwd: string
  readonly env: NodeJS.ProcessEnv
}

export type SignoffCommandOutcome = {
  readonly exitCode: number
  readonly stderr: string
  readonly stdout: string
}

export type SignoffCommandRunner = {
  readonly capture: (
    spec: SignoffCommandSpec
  ) => Effect.Effect<SignoffCommandOutcome, HarnessCommandError>
  readonly inherit: (
    spec: SignoffCommandSpec
  ) => Effect.Effect<{ readonly exitCode: number }, HarnessChildProcessError>
}

export type SignoffExtensionReport = {
  readonly installed: boolean
  readonly pinned: boolean
  readonly repository: string | null
  readonly revision: string | null
  readonly version: string | null
}

export type SignoffFailure = {
  readonly code: string
  readonly message: string
}

export type SignoffSetupReport = {
  readonly command: "signoff:setup"
  readonly extension: SignoffExtensionReport
  readonly failure: SignoffFailure | null
  readonly mode: "check" | "install"
  readonly ok: boolean
}

export type SignoffCiReport = {
  readonly branch: string | null
  readonly checkedHead: string | null
  readonly command: "signoff:ci"
  readonly context: typeof SIGNOFF_STATUS_CONTEXT
  readonly defaultBranch: string | null
  readonly extension: SignoffExtensionReport
  readonly failure: SignoffFailure | null
  readonly ok: boolean
  readonly phase: "preflight" | "checks" | "publish" | "verify" | "complete"
  readonly pushedHead: string | null
  readonly status: "error" | "failure" | "missing" | "pending" | "success"
}

export type SignoffStatusReport = {
  readonly branch: string | null
  readonly command: "signoff:status"
  readonly context: typeof SIGNOFF_STATUS_CONTEXT
  readonly extension: SignoffExtensionReport
  readonly failure: SignoffFailure | null
  readonly head: string | null
  readonly ok: boolean
  readonly status: "error" | "failure" | "missing" | "pending" | "success"
}

export type SignoffEffectError = HarnessChildProcessError | HarnessCommandError

type SignoffOptions = {
  readonly cwd: string
  readonly env: NodeJS.ProcessEnv
  readonly timing?: SignoffTimingDependencies
}

const emptyExtensionReport: SignoffExtensionReport = {
  installed: false,
  pinned: false,
  repository: null,
  revision: null,
  version: null,
}

export function createLiveSignoffCommandRunner(): SignoffCommandRunner {
  return {
    capture: Effect.fn("harness.signoff.command.capture")(function* (spec) {
      return yield* Effect.try({
        try: () => {
          const result = spawnSync(spec.command, [...spec.args], {
            cwd: spec.cwd,
            encoding: "utf8",
            env: spec.env,
            shell: process.platform === "win32",
            stdio: ["ignore", "pipe", "pipe"],
          })

          if (result.error) {
            throw result.error
          }

          return {
            exitCode: result.status ?? 1,
            stderr: result.stderr,
            stdout: result.stdout,
          }
        },
        catch: (cause) =>
          new HarnessCommandError({
            cause,
            command: [spec.command, ...spec.args].join(" "),
          }),
      })
    }),
    inherit: Effect.fn("harness.signoff.command.inherit")(function* (spec) {
      return yield* Effect.tryPromise({
        try: () =>
          new Promise<{ readonly exitCode: number }>((resolve, reject) => {
            const child = spawn(spec.command, [...spec.args], {
              cwd: spec.cwd,
              env: spec.env,
              shell: process.platform === "win32",
              stdio: "inherit",
            })

            child.on("error", reject)
            child.on("exit", (code, signal) => {
              resolve({ exitCode: signal ? 1 : (code ?? 1) })
            })
          }),
        catch: (cause) =>
          new HarnessChildProcessError({
            cause,
            command: [spec.command, ...spec.args].join(" "),
          }),
      })
    }),
  }
}

export const setupSignoffEffect = Effect.fn("harness.signoff.setup")(function* (
  options: SignoffOptions & { readonly check: boolean },
  runner: SignoffCommandRunner = createLiveSignoffCommandRunner()
) {
  const mode = options.check ? "check" : "install"
  const current = yield* inspectSignoffExtensionEffect(options, runner)

  if (current.pinned) {
    return setupReport(mode, current)
  }

  if (options.check) {
    return setupReport(mode, current, {
      code: "extension-not-pinned",
      message: `Install the reviewed extension revision with \`pnpm signoff:setup\`.`,
    })
  }

  if (current.installed && current.repository !== SIGNOFF_EXTENSION_REPOSITORY) {
    return setupReport(mode, current, {
      code: "extension-repository-mismatch",
      message: "Refusing to replace an installed gh signoff command from an unexpected repository.",
    })
  }

  if (current.installed) {
    const remove = yield* runner.capture({
      args: ["extension", "remove", "signoff"],
      command: "gh",
      cwd: options.cwd,
      env: options.env,
    })

    if (remove.exitCode !== 0) {
      return setupReport(mode, current, {
        code: "extension-remove-failed",
        message: "GitHub CLI could not remove the outdated basecamp/gh-signoff extension.",
      })
    }
  }

  const install = yield* runner.capture({
    args: [
      "extension",
      "install",
      SIGNOFF_EXTENSION_REPOSITORY,
      "--pin",
      SIGNOFF_EXTENSION_REVISION,
    ],
    command: "gh",
    cwd: options.cwd,
    env: options.env,
  })

  if (install.exitCode !== 0) {
    return setupReport(mode, current, {
      code: "extension-install-failed",
      message: "GitHub CLI could not install the reviewed gh-signoff revision.",
    })
  }

  const installed = yield* inspectSignoffExtensionEffect(options, runner)

  return installed.pinned
    ? setupReport(mode, installed)
    : setupReport(mode, installed, {
        code: "extension-verification-failed",
        message:
          "gh-signoff was installed, but its repository, revision, or version did not match.",
      })
})

export const runSignoffCiEffect = Effect.fn("harness.signoff.ci")(
  (options: SignoffOptions, runner: SignoffCommandRunner = createLiveSignoffCommandRunner()) =>
    Effect.suspend(() => {
      const timing = createSignoffTimingSession(options.cwd, options.timing)
      const timingState = { commit: null as string | null }

      return Effect.onExit(
        runSignoffCiOperationEffect(options, runner, timing, timingState),
        (exit) =>
          Effect.sync(() => {
            const report = Exit.isSuccess(exit) ? exit.value : null
            timing.finish({
              commit: report?.checkedHead ?? timingState.commit,
              ok: report?.ok ?? false,
            })
          })
      )
    })
)

const runSignoffCiOperationEffect = Effect.fn("harness.signoff.ci.operation")(function* (
  options: SignoffOptions,
  runner: SignoffCommandRunner,
  timing: ReturnType<typeof createSignoffTimingSession>,
  timingState: { commit: string | null }
) {
  const finish = (report: SignoffCiReport): SignoffCiReport => report
  const repoRootResult = yield* capture(runner, options, "git", ["rev-parse", "--show-toplevel"])
  const repoRoot = repoRootResult.stdout.trim()

  if (repoRootResult.exitCode !== 0 || repoRoot.length === 0) {
    return finish(
      ciFailure(emptyExtensionReport, {
        code: "not-a-git-repository",
        message: "Run signoff from inside a Git repository.",
      })
    )
  }

  timing.setOutputCwd(repoRoot)

  const commandOptions = { ...options, cwd: repoRoot }
  const timingHeadResult = yield* capture(runner, commandOptions, "git", ["rev-parse", "HEAD"])
  timingState.commit =
    timingHeadResult.exitCode === 0 ? timingHeadResult.stdout.trim() || null : null
  const extension = yield* inspectSignoffExtensionEffect(commandOptions, runner)

  if (!extension.pinned) {
    return finish(
      ciFailure(extension, {
        code: "extension-not-pinned",
        message: "Run `pnpm signoff:setup` before signing off.",
      })
    )
  }

  const auth = yield* capture(runner, commandOptions, "gh", ["auth", "status"])

  if (auth.exitCode !== 0) {
    return finish(
      ciFailure(extension, {
        code: "github-auth-missing",
        message: "Authenticate GitHub CLI before signing off.",
      })
    )
  }

  const branchResult = yield* capture(runner, commandOptions, "git", [
    "rev-parse",
    "--abbrev-ref",
    "HEAD",
  ])
  const branch = branchResult.stdout.trim()

  if (branchResult.exitCode !== 0 || branch.length === 0 || branch === "HEAD") {
    return finish(
      ciFailure(extension, {
        code: "detached-head",
        message: "Signoff requires a named pull-request branch.",
      })
    )
  }

  const defaultBranchResult = yield* capture(runner, commandOptions, "gh", [
    "repo",
    "view",
    "--json",
    "defaultBranchRef",
    "--jq",
    ".defaultBranchRef.name",
  ])
  const defaultBranch = defaultBranchResult.stdout.trim()

  if (defaultBranchResult.exitCode !== 0 || defaultBranch.length === 0) {
    return finish(
      ciFailure(
        extension,
        {
          code: "default-branch-unavailable",
          message: "Could not resolve the GitHub repository default branch.",
        },
        { branch }
      )
    )
  }

  if (branch === defaultBranch) {
    return finish(
      ciFailure(
        extension,
        {
          code: "default-branch-refused",
          message: "Signoff is for pushed pull-request branches, not the default branch.",
        },
        { branch, defaultBranch }
      )
    )
  }

  const dirtyResult = yield* capture(runner, commandOptions, "git", ["status", "--porcelain"])

  if (dirtyResult.exitCode !== 0 || dirtyResult.stdout.trim().length > 0) {
    return finish(
      ciFailure(
        extension,
        {
          code: "dirty-worktree",
          message: "Commit or remove all worktree changes before signing off.",
        },
        { branch, defaultBranch }
      )
    )
  }

  const headResult = yield* capture(runner, commandOptions, "git", ["rev-parse", "HEAD"])
  const checkedHead = headResult.stdout.trim()

  if (headResult.exitCode !== 0 || checkedHead.length === 0) {
    return finish(
      ciFailure(
        extension,
        {
          code: "head-unavailable",
          message: "Could not resolve the current commit.",
        },
        { branch, defaultBranch }
      )
    )
  }

  const pushedHeadResult = yield* capture(runner, commandOptions, "git", ["rev-parse", "@{push}"])
  const pushedHead = pushedHeadResult.stdout.trim()

  if (pushedHeadResult.exitCode !== 0 || pushedHead.length === 0) {
    return finish(
      ciFailure(
        extension,
        {
          code: "push-branch-missing",
          message: "Push the branch and configure its push remote before signing off.",
        },
        { branch, checkedHead, defaultBranch }
      )
    )
  }

  if (checkedHead !== pushedHead) {
    return finish(
      ciFailure(
        extension,
        {
          code: "head-not-pushed",
          message: "Push the exact current commit before signing off.",
        },
        { branch, checkedHead, defaultBranch, pushedHead }
      )
    )
  }

  timing.transition("checks")
  const checks = yield* runner.inherit({
    args: ["ci:pr"],
    command: "pnpm",
    cwd: repoRoot,
    env: options.env,
  })

  if (checks.exitCode !== 0) {
    return finish(
      ciFailure(
        extension,
        {
          code: "checks-failed",
          message: "The canonical `pnpm ci:pr` gate failed; no signoff was published.",
        },
        { branch, checkedHead, defaultBranch, phase: "checks", pushedHead }
      )
    )
  }

  timing.transition("repository-readback")
  const postCheck = yield* readPostCheckStateEffect(commandOptions, runner)

  if (
    !postCheck.ok ||
    postCheck.branch !== branch ||
    postCheck.head !== checkedHead ||
    postCheck.pushedHead !== checkedHead
  ) {
    return finish(
      ciFailure(
        extension,
        {
          code: "repository-changed-during-checks",
          message:
            "The branch, commit, push target, or worktree changed during checks; run signoff again.",
        },
        { branch, checkedHead, defaultBranch, phase: "verify", pushedHead }
      )
    )
  }

  timing.transition("publish")
  const publish = yield* runner.inherit({
    args: ["signoff", SIGNOFF_CONTEXT],
    command: "gh",
    cwd: repoRoot,
    env: options.env,
  })

  if (publish.exitCode !== 0) {
    return finish(
      ciFailure(
        extension,
        {
          code: "publish-failed",
          message: "Checks passed, but GitHub did not accept the signoff status.",
        },
        { branch, checkedHead, defaultBranch, phase: "publish", pushedHead }
      )
    )
  }

  timing.transition("status-readback")
  const status = yield* readSignoffStatusEffect(commandOptions, runner, checkedHead)

  if (status !== "success") {
    return finish(
      ciFailure(
        extension,
        {
          code: "status-verification-failed",
          message: "GitHub did not report a successful signoff/ci status for the checked commit.",
        },
        { branch, checkedHead, defaultBranch, phase: "verify", pushedHead, status }
      )
    )
  }

  return finish({
    branch,
    checkedHead,
    command: "signoff:ci",
    context: SIGNOFF_STATUS_CONTEXT,
    defaultBranch,
    extension,
    failure: null,
    ok: true,
    phase: "complete",
    pushedHead,
    status,
  } satisfies SignoffCiReport)
})

export const readCurrentSignoffStatusEffect = Effect.fn("harness.signoff.status")(function* (
  options: SignoffOptions,
  runner: SignoffCommandRunner = createLiveSignoffCommandRunner()
) {
  const repoRootResult = yield* capture(runner, options, "git", ["rev-parse", "--show-toplevel"])
  const repoRoot = repoRootResult.stdout.trim()

  if (repoRootResult.exitCode !== 0 || repoRoot.length === 0) {
    return statusFailure(emptyExtensionReport, {
      code: "not-a-git-repository",
      message: "Run signoff status from inside a Git repository.",
    })
  }

  const commandOptions = { ...options, cwd: repoRoot }
  const extension = yield* inspectSignoffExtensionEffect(commandOptions, runner)

  if (!extension.pinned) {
    return statusFailure(extension, {
      code: "extension-not-pinned",
      message: "Run `pnpm signoff:setup` before checking status.",
    })
  }

  const branchResult = yield* capture(runner, commandOptions, "git", [
    "rev-parse",
    "--abbrev-ref",
    "HEAD",
  ])
  const headResult = yield* capture(runner, commandOptions, "git", ["rev-parse", "HEAD"])
  const branch = branchResult.stdout.trim()
  const head = headResult.stdout.trim()

  if (branchResult.exitCode !== 0 || headResult.exitCode !== 0 || head.length === 0) {
    return statusFailure(extension, {
      code: "git-state-unavailable",
      message: "Could not resolve the current branch and commit.",
    })
  }

  const status = yield* readSignoffStatusEffect(commandOptions, runner, head)

  return {
    branch: branch === "HEAD" ? null : branch,
    command: "signoff:status",
    context: SIGNOFF_STATUS_CONTEXT,
    extension,
    failure:
      status === "success"
        ? null
        : {
            code: "signoff-not-successful",
            message: "The current commit does not have a successful signoff/ci status.",
          },
    head,
    ok: status === "success",
    status,
  } satisfies SignoffStatusReport
})

const inspectSignoffExtensionEffect = Effect.fn("harness.signoff.extension.inspect")(function* (
  options: SignoffOptions,
  runner: SignoffCommandRunner
) {
  const list = yield* capture(runner, options, "gh", ["extension", "list"])

  if (list.exitCode !== 0) {
    return emptyExtensionReport
  }

  const extensionLine = list.stdout
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.startsWith("gh signoff"))

  if (extensionLine === undefined || extensionLine.length === 0) {
    return emptyExtensionReport
  }

  const columns = extensionLine.split(/\s+/)
  const repository = columns[2] ?? null
  const revision = columns[3] ?? null
  const revisionMatches =
    revision !== null &&
    revision.length >= 8 &&
    (revision === SIGNOFF_EXTENSION_REVISION || SIGNOFF_EXTENSION_REVISION.startsWith(revision))

  if (repository !== SIGNOFF_EXTENSION_REPOSITORY || !revisionMatches) {
    return {
      installed: true,
      pinned: false,
      repository,
      revision,
      version: null,
    } satisfies SignoffExtensionReport
  }

  const versionResult = yield* capture(runner, options, "gh", ["signoff", "version"])
  const version =
    versionResult.exitCode === 0
      ? versionResult.stdout.trim().replace(/^gh-signoff\s+/, "") || null
      : null

  return {
    installed: true,
    pinned: version === SIGNOFF_EXTENSION_VERSION,
    repository,
    revision,
    version,
  } satisfies SignoffExtensionReport
})

const readPostCheckStateEffect = Effect.fn("harness.signoff.postCheckState")(function* (
  options: SignoffOptions,
  runner: SignoffCommandRunner
) {
  const dirty = yield* capture(runner, options, "git", ["status", "--porcelain"])
  const branch = yield* capture(runner, options, "git", ["rev-parse", "--abbrev-ref", "HEAD"])
  const head = yield* capture(runner, options, "git", ["rev-parse", "HEAD"])
  const pushedHead = yield* capture(runner, options, "git", ["rev-parse", "@{push}"])

  return {
    branch: branch.stdout.trim(),
    head: head.stdout.trim(),
    ok:
      dirty.exitCode === 0 &&
      dirty.stdout.trim().length === 0 &&
      branch.exitCode === 0 &&
      head.exitCode === 0 &&
      pushedHead.exitCode === 0,
    pushedHead: pushedHead.stdout.trim(),
  }
})

const readSignoffStatusEffect = Effect.fn("harness.signoff.status.read")(function* (
  options: SignoffOptions,
  runner: SignoffCommandRunner,
  head: string
) {
  const result = yield* capture(runner, options, "gh", [
    "api",
    `repos/:owner/:repo/commits/${head}/statuses`,
    "--jq",
    `map(select(.context == "${SIGNOFF_STATUS_CONTEXT}")) | sort_by(.created_at) | reverse | .[0].state // "missing"`,
  ])

  if (result.exitCode !== 0) {
    return "error" as const
  }

  const state = result.stdout.trim()

  if (state === "success" || state === "failure" || state === "pending" || state === "error") {
    return state
  }

  return "missing" as const
})

function capture(
  runner: SignoffCommandRunner,
  options: SignoffOptions,
  command: string,
  args: readonly string[]
) {
  return runner.capture({ args, command, cwd: options.cwd, env: options.env })
}

function setupReport(
  mode: SignoffSetupReport["mode"],
  extension: SignoffExtensionReport,
  failure: SignoffFailure | null = null
): SignoffSetupReport {
  return {
    command: "signoff:setup",
    extension,
    failure,
    mode,
    ok: failure === null,
  }
}

function ciFailure(
  extension: SignoffExtensionReport,
  failure: SignoffFailure,
  state: Partial<
    Pick<
      SignoffCiReport,
      "branch" | "checkedHead" | "defaultBranch" | "phase" | "pushedHead" | "status"
    >
  > = {}
): SignoffCiReport {
  return {
    branch: state.branch ?? null,
    checkedHead: state.checkedHead ?? null,
    command: "signoff:ci",
    context: SIGNOFF_STATUS_CONTEXT,
    defaultBranch: state.defaultBranch ?? null,
    extension,
    failure,
    ok: false,
    phase: state.phase ?? "preflight",
    pushedHead: state.pushedHead ?? null,
    status: state.status ?? "missing",
  }
}

function statusFailure(
  extension: SignoffExtensionReport,
  failure: SignoffFailure
): SignoffStatusReport {
  return {
    branch: null,
    command: "signoff:status",
    context: SIGNOFF_STATUS_CONTEXT,
    extension,
    failure,
    head: null,
    ok: false,
    status: "error",
  }
}
