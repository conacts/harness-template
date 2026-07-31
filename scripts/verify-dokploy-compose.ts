import { spawn, spawnSync, type ChildProcess } from "node:child_process"
import { fileURLToPath } from "node:url"

import {
  dokployVerificationHealthUrl,
  dokployVerificationOrigin,
  dokployVerificationServices,
  requireDokployForcedMigrationExit,
  reserveDokployVerificationPorts,
  type DokployVerificationPorts,
} from "../packages/deployment/src/dokploy-compose-verification.js"

type RunOptions = {
  readonly allowFailure?: boolean
  readonly capture?: boolean
  readonly env: NodeJS.ProcessEnv
}

type RunResult = {
  readonly status: number
  readonly stderr: string
  readonly stdout: string
}

type ComposeOptions = Omit<RunOptions, "env"> & {
  readonly extraFiles?: ReadonlyArray<string>
}

type VerificationContext = {
  readonly environment: NodeJS.ProcessEnv
  readonly images: ReadonlyArray<string>
  readonly ports: DokployVerificationPorts
  readonly revision: string
}

const repositoryRoot = fileURLToPath(new URL("..", import.meta.url))
const composeFile = "deploy/dokploy/compose.yml"
const testComposeFile = "deploy/dokploy/compose.test.yml"
const failureComposeFile = "deploy/dokploy/compose.migration-failure.test.yml"
const envFile = "deploy/dokploy/.env.example"
const commandOutputLimit = 64 * 1024 * 1024
const httpRequestTimeoutMilliseconds = 2_000
const terminationChildTimeoutMilliseconds = 10_000
const terminationExitCodes = {
  SIGINT: 130,
  SIGTERM: 143,
} as const
type TerminationSignal = keyof typeof terminationExitCodes
// oxlint-disable-next-line node/no-process-env -- this verification CLI is the process edge.
const processEnvironment: NodeJS.ProcessEnv = process.env
const unknownGitRevision = "unknown"
let activeChild: ChildProcess | undefined
let activeTerminationCleanup: (() => void) | undefined
let failureReceiptEmitted = false
let reportedGitRevision = unknownGitRevision
let terminationSignal: TerminationSignal | undefined

const emitFailureReceipt = (): void => {
  if (failureReceiptEmitted) {
    return
  }

  failureReceiptEmitted = true
  console.log(
    JSON.stringify({
      error: {
        code: "compose-verification-failed",
        message: "Dokploy Compose verification failed.",
      },
      revision: reportedGitRevision,
      status: "failed",
    })
  )
}

const throwIfTerminationRequested = (): void => {
  if (terminationSignal !== undefined) {
    throw new Error(`Dokploy Compose verification received ${terminationSignal}.`)
  }
}

const requestTermination = (signal: TerminationSignal): void => {
  if (terminationSignal !== undefined) {
    return
  }

  terminationSignal = signal
  const terminatingChild = activeChild
  if (terminatingChild === undefined) {
    activeTerminationCleanup?.()
  } else {
    const cleanupAfterChildClose = activeTerminationCleanup
    const forceKillTimeout = setTimeout(() => {
      terminatingChild.kill("SIGKILL")
    }, terminationChildTimeoutMilliseconds)
    terminatingChild.once("close", () => {
      clearTimeout(forceKillTimeout)
      cleanupAfterChildClose?.()
    })

    if (!terminatingChild.kill(signal)) {
      clearTimeout(forceKillTimeout)
      cleanupAfterChildClose?.()
    }
  }
  emitFailureReceipt()
  process.exitCode = terminationExitCodes[signal]
}

process.once("SIGINT", () => {
  requestTermination("SIGINT")
})
process.once("SIGTERM", () => {
  requestTermination("SIGTERM")
})

const run = (
  command: string,
  arguments_: ReadonlyArray<string>,
  options: RunOptions
): Promise<RunResult> =>
  new Promise((resolve, reject) => {
    const capture = options.capture === true
    const child = spawn(command, [...arguments_], {
      cwd: repositoryRoot,
      env: options.env,
      stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
    })
    let outputLength = 0
    let outputLimitExceeded = false
    let settled = false
    let stderr = ""
    let stdout = ""
    activeChild = child

    const clearActiveChild = (): void => {
      if (activeChild === child) {
        activeChild = undefined
      }
    }
    const rejectOnce = (error: Error): void => {
      if (settled) {
        return
      }

      settled = true
      clearActiveChild()
      reject(error)
    }
    const captureOutput = (stream: "stderr" | "stdout", chunk: Buffer): void => {
      outputLength += chunk.length

      if (outputLength > commandOutputLimit) {
        outputLimitExceeded = true
        child.kill("SIGKILL")
        return
      }

      if (stream === "stderr") {
        stderr += chunk.toString("utf8")
      } else {
        stdout += chunk.toString("utf8")
      }
    }

    child.stdout?.on("data", (chunk: Buffer) => {
      captureOutput("stdout", chunk)
    })
    child.stderr?.on("data", (chunk: Buffer) => {
      captureOutput("stderr", chunk)
    })
    child.once("error", rejectOnce)
    child.once("close", (status) => {
      if (settled) {
        return
      }

      if (outputLimitExceeded) {
        rejectOnce(new Error(`${command} exceeded the verifier command output limit.`))
        return
      }

      const resolvedStatus = status ?? 1

      if (options.allowFailure !== true && resolvedStatus !== 0) {
        rejectOnce(
          new Error(`${command} ${arguments_.join(" ")} exited with status ${resolvedStatus}.`)
        )
        return
      }

      settled = true
      clearActiveChild()
      resolve({
        status: resolvedStatus,
        stderr: capture ? stderr : "",
        stdout: capture ? stdout : "",
      })
    })
  })

const readGitRevision = async (): Promise<string> => {
  const revision = (
    await run("git", ["rev-parse", "HEAD"], {
      capture: true,
      env: processEnvironment,
    })
  ).stdout.trim()

  if (!/^[0-9a-f]{40}$/.test(revision)) {
    throw new Error("Expected git rev-parse HEAD to return a full Git SHA.")
  }

  return revision
}

const projectSuffix = `${process.pid}-${Date.now()}`
const successProject = `harness-template-dokploy-verify-${projectSuffix}`
const failureProject = `${successProject}-failure`

const composeArguments = (
  project: string,
  extraFiles: ReadonlyArray<string> = []
): Array<string> => [
  "compose",
  "--project-name",
  project,
  "--env-file",
  envFile,
  "--file",
  composeFile,
  "--file",
  testComposeFile,
  ...extraFiles.flatMap((file) => ["--file", file]),
]

const runBoundedTerminationCommand = (
  arguments_: ReadonlyArray<string>,
  environment: NodeJS.ProcessEnv
): void => {
  spawnSync("docker", [...arguments_], {
    cwd: repositoryRoot,
    encoding: "utf8",
    env: environment,
    killSignal: "SIGKILL",
    maxBuffer: commandOutputLimit,
    stdio: "pipe",
    timeout: 10_000,
  })
}

const compose = (
  context: VerificationContext,
  project: string,
  arguments_: ReadonlyArray<string>,
  options: ComposeOptions = {}
): Promise<RunResult> =>
  run("docker", [...composeArguments(project, options.extraFiles), ...arguments_], {
    allowFailure: options.allowFailure,
    capture: options.capture ?? true,
    env: context.environment,
  })

const cleanup = (
  context: VerificationContext,
  project: string,
  extraFiles: ReadonlyArray<string> = []
): Promise<RunResult> =>
  compose(context, project, ["down", "--remove-orphans", "--timeout", "5"], {
    allowFailure: true,
    extraFiles,
  })

const requireSuccessfulCleanup = (results: ReadonlyArray<RunResult>): void => {
  if (results.some((result) => result.status !== 0)) {
    throw new Error("Dokploy Compose project cleanup failed.")
  }
}

const removeVerificationImages = (context: VerificationContext): Promise<RunResult> =>
  run("docker", ["image", "rm", "--force", ...context.images], {
    allowFailure: true,
    capture: true,
    env: context.environment,
  })

const requireCleanSourceTree = async (): Promise<void> => {
  const sourceStatus = (
    await run("git", ["status", "--porcelain=v1", "--untracked-files=all"], {
      capture: true,
      env: processEnvironment,
    })
  ).stdout.trim()

  if (sourceStatus.length > 0) {
    throw new Error("The repository source tree differs from the identified Git revision.")
  }
}

const requireMigrationSuccess = async (
  context: VerificationContext,
  project: string
): Promise<void> => {
  const containerId = (
    await compose(context, project, ["ps", "--all", "--quiet", "migration"], {
      capture: true,
    })
  ).stdout.trim()

  if (!containerId) {
    throw new Error("The migration container was not created.")
  }

  const exitCode = (
    await run("docker", ["inspect", "--format", "{{.State.ExitCode}}", containerId], {
      capture: true,
      env: context.environment,
    })
  ).stdout.trim()

  if (exitCode !== "0") {
    throw new Error(`The migration container exited with status ${exitCode}.`)
  }

  const logs = (
    await compose(context, project, ["logs", "--no-color", "migration"], {
      capture: true,
    })
  ).stdout

  if (!logs.includes("Database migrations are current.")) {
    throw new Error("The migration container did not report a current migration journal.")
  }
}

const requirePublishedPorts = async (
  context: VerificationContext,
  project: string
): Promise<void> => {
  for (const service of dokployVerificationServices) {
    const publishedAddress = (
      await compose(
        context,
        project,
        ["port", "--protocol", "tcp", service.name, String(service.targetPort)],
        { capture: true }
      )
    ).stdout.trim()
    const expectedAddress = `127.0.0.1:${context.ports[service.name]}`

    if (publishedAddress !== expectedAddress) {
      throw new Error(
        `${service.name} published ${publishedAddress || "<empty>"} instead of ${expectedAddress}.`
      )
    }
  }
}

const requireHealthyOrigins = async (context: VerificationContext): Promise<void> => {
  for (const service of dokployVerificationServices) {
    const url = dokployVerificationHealthUrl(service, context.ports)
    let lastFailure = "no response"

    for (let attempt = 1; attempt <= 20; attempt += 1) {
      throwIfTerminationRequested()

      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(httpRequestTimeoutMilliseconds),
        })

        if (response.ok) {
          lastFailure = ""
          break
        }

        lastFailure = `HTTP ${response.status}`
      } catch (error) {
        lastFailure = error instanceof Error ? error.message : "unknown request error"
      }

      await new Promise<void>((resolve) => {
        setTimeout(resolve, 500)
      })
      throwIfTerminationRequested()
    }

    if (lastFailure) {
      throw new Error(`${service.name} did not become reachable: ${lastFailure}.`)
    }
  }
}

const requireAppApiRoute = async (context: VerificationContext): Promise<void> => {
  const app = dokployVerificationServices[0]
  const url = new URL("/api/auth/get-session", dokployVerificationOrigin(app, context.ports))
  const response = await fetch(url, {
    signal: AbortSignal.timeout(httpRequestTimeoutMilliseconds),
  })

  if (!response.ok) {
    throw new Error(`The app API rewrite returned HTTP ${response.status}.`)
  }
}

const requireOneRevision = async (context: VerificationContext): Promise<void> => {
  for (const image of context.images) {
    const revision = (
      await run(
        "docker",
        [
          "image",
          "inspect",
          "--format",
          '{{index .Config.Labels "org.opencontainers.image.revision"}}',
          image,
        ],
        {
          capture: true,
          env: context.environment,
        }
      )
    ).stdout.trim()

    if (revision !== context.revision) {
      const identifiedRevision = revision.length > 0 ? revision : "<empty>"

      throw new Error(`${image} identifies revision ${identifiedRevision}.`)
    }
  }
}

const main = async (): Promise<void> => {
  const gitRevision = await readGitRevision()
  reportedGitRevision = gitRevision
  await requireCleanSourceTree()
  throwIfTerminationRequested()

  const portReservation = await reserveDokployVerificationPorts()

  if (terminationSignal !== undefined) {
    await portReservation.release()
    throwIfTerminationRequested()
  }

  const verificationImages = ["migration", "api", "app", "web"].map(
    (name) => `harness-template-${name}:${gitRevision}-${projectSuffix}`
  )
  let imagesBuilt = false
  let repeatedDeploymentServiceCount = 0
  const context: VerificationContext = {
    environment: {
      ...processEnvironment,
      AI_MODE: "fake",
      BETTER_AUTH_SECRET: "disposable-auth-secret-at-least-32-characters",
      BETTER_AUTH_URL: dokployVerificationOrigin(
        dokployVerificationServices[1],
        portReservation.ports
      ),
      DATABASE_URL: "postgresql://unused:unused@postgres.invalid:5432/unused",
      DOKPLOY_VERIFY_API_PORT: String(portReservation.ports.api),
      DOKPLOY_VERIFY_APP_PORT: String(portReservation.ports.app),
      DOKPLOY_VERIFY_RUN_ID: projectSuffix,
      DOKPLOY_VERIFY_WEB_PORT: String(portReservation.ports.web),
      EMAIL_DELIVERY_MODE: "capture",
      INGRESS_RATE_LIMIT_IDENTITY_SECRET: "disposable-ingress-secret-at-least-32-characters",
      NEXT_PUBLIC_API_URL: dokployVerificationOrigin(
        dokployVerificationServices[1],
        portReservation.ports
      ),
      NEXT_PUBLIC_APP_URL: dokployVerificationOrigin(
        dokployVerificationServices[0],
        portReservation.ports
      ),
      NEXT_PUBLIC_WEB_URL: dokployVerificationOrigin(
        dokployVerificationServices[2],
        portReservation.ports
      ),
      OCI_CREATED: new Date().toISOString(),
      OCI_REVISION: gitRevision,
      OCI_SOURCE: "https://github.com/conacts/harness-template",
      OCI_VERSION: "compose-verification",
      STAGING_BIND_ADDRESS: "127.0.0.1",
    },
    images: verificationImages,
    ports: portReservation.ports,
    revision: gitRevision,
  }
  let cleanupPromise: Promise<void> | undefined
  let terminationCleanupCompleted = false
  const cleanupAfterTermination = (): void => {
    if (terminationCleanupCompleted) {
      return
    }

    terminationCleanupCompleted = true
    runBoundedTerminationCommand(
      [...composeArguments(successProject), "down", "--remove-orphans", "--timeout", "5"],
      context.environment
    )
    runBoundedTerminationCommand(
      [
        ...composeArguments(failureProject, [failureComposeFile]),
        "down",
        "--remove-orphans",
        "--timeout",
        "5",
      ],
      context.environment
    )
    runBoundedTerminationCommand(["image", "rm", "--force", ...context.images], context.environment)
  }
  const cleanupVerification = (): Promise<void> => {
    cleanupPromise ??= (async () => {
      if (!terminationCleanupCompleted) {
        const cleanupResults = [
          await cleanup(context, successProject),
          await cleanup(context, failureProject, [failureComposeFile]),
        ]
        const imageCleanupResult = await removeVerificationImages(context)
        requireSuccessfulCleanup(cleanupResults)

        if (imagesBuilt && imageCleanupResult.status !== 0) {
          throw new Error("Dokploy Compose image cleanup failed.")
        }
      }
      await portReservation.release()
    })()

    return cleanupPromise
  }
  activeTerminationCleanup = cleanupAfterTermination

  try {
    requireSuccessfulCleanup([
      await cleanup(context, successProject),
      await cleanup(context, failureProject, [failureComposeFile]),
    ])

    await compose(context, successProject, ["build", "migration", "api", "app", "web"])
    imagesBuilt = true

    await portReservation.release()
    throwIfTerminationRequested()

    await compose(context, successProject, ["up", "--detach", "--wait", "--no-build"])
    await requirePublishedPorts(context, successProject)
    await requireMigrationSuccess(context, successProject)
    await requireHealthyOrigins(context)
    throwIfTerminationRequested()
    await requireAppApiRoute(context)
    throwIfTerminationRequested()
    await requireOneRevision(context)

    await compose(context, successProject, ["rm", "--force", "migration"])
    await compose(context, successProject, ["up", "--detach", "--wait", "--no-build"])
    await requirePublishedPorts(context, successProject)
    await requireMigrationSuccess(context, successProject)
    await requireHealthyOrigins(context)
    throwIfTerminationRequested()
    await requireAppApiRoute(context)
    throwIfTerminationRequested()

    const services = (
      await compose(context, successProject, ["ps", "--all", "--services"], {
        capture: true,
      })
    ).stdout
      .trim()
      .split("\n")
      .filter((serviceName) => serviceName.length > 0)
      .sort()

    if (services.join(",") !== "api,app,migration,postgres-test,web") {
      throw new Error(`Unexpected services after repeated deployment: ${services.join(",")}`)
    }

    requireSuccessfulCleanup([await cleanup(context, successProject)])

    const failedMigration = await compose(
      context,
      failureProject,
      ["up", "--abort-on-container-failure", "--exit-code-from", "migration", "api"],
      {
        allowFailure: true,
        capture: true,
        extraFiles: [failureComposeFile],
      }
    )

    const migrationContainerId = (
      await compose(context, failureProject, ["ps", "--all", "--quiet", "migration"], {
        capture: true,
        extraFiles: [failureComposeFile],
      })
    ).stdout.trim()
    const migrationExitCode =
      migrationContainerId.length > 0
        ? (
            await run(
              "docker",
              ["inspect", "--format", "{{.State.ExitCode}}", migrationContainerId],
              {
                capture: true,
                env: context.environment,
              }
            )
          ).stdout.trim()
        : ""

    requireDokployForcedMigrationExit({
      composeStatus: failedMigration.status,
      containerExitCode: migrationExitCode,
      containerId: migrationContainerId,
    })

    const apiContainerId = (
      await compose(context, failureProject, ["ps", "--all", "--quiet", "api"], {
        capture: true,
        extraFiles: [failureComposeFile],
      })
    ).stdout.trim()

    if (apiContainerId.length > 0) {
      const apiRunning = (
        await run("docker", ["inspect", "--format", "{{.State.Running}}", apiContainerId], {
          capture: true,
          env: context.environment,
        })
      ).stdout.trim()

      if (apiRunning === "true") {
        throw new Error("The API started after a forced migration failure.")
      }
    }
    repeatedDeploymentServiceCount = services.length
  } finally {
    try {
      await cleanupVerification()
    } finally {
      if (activeTerminationCleanup === cleanupAfterTermination) {
        activeTerminationCleanup = undefined
      }
    }
  }

  throwIfTerminationRequested()

  console.log(
    JSON.stringify({
      forcedMigrationFailureBlockedApi: true,
      imagesBuilt: true,
      repeatedDeploymentServiceCount,
      revision: context.revision,
      status: "ok",
    })
  )
}

void main().catch(() => {
  emitFailureReceipt()
  process.exitCode = terminationSignal === undefined ? 1 : terminationExitCodes[terminationSignal]
})
