import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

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

const repositoryRoot = fileURLToPath(new URL("..", import.meta.url))
const composeFile = "deploy/dokploy/compose.yml"
const testComposeFile = "deploy/dokploy/compose.test.yml"
const failureComposeFile = "deploy/dokploy/compose.migration-failure.test.yml"
const envFile = "deploy/dokploy/.env.example"
// oxlint-disable-next-line node/no-process-env -- this verification CLI is the process edge.
const processEnvironment: NodeJS.ProcessEnv = process.env
const skipBuild = process.argv.slice(2).includes("--no-build")

const run = (
  command: string,
  arguments_: ReadonlyArray<string>,
  options: RunOptions
): RunResult => {
  const result = spawnSync(command, arguments_, {
    cwd: repositoryRoot,
    encoding: "utf8",
    env: options.env,
    stdio: options.capture === true ? "pipe" : "inherit",
  })

  if (result.error) {
    throw result.error
  }

  const status = result.status ?? 1

  if (options.allowFailure !== true && status !== 0) {
    throw new Error(`${command} ${arguments_.join(" ")} exited with status ${status}.`)
  }

  return {
    status,
    stderr: options.capture === true ? result.stderr : "",
    stdout: options.capture === true ? result.stdout : "",
  }
}

const gitRevision = run("git", ["rev-parse", "HEAD"], {
  capture: true,
  env: processEnvironment,
}).stdout.trim()

if (!/^[0-9a-f]{40}$/.test(gitRevision)) {
  throw new Error("Expected git rev-parse HEAD to return a full Git SHA.")
}

const projectSuffix = `${process.pid}-${Date.now()}`
const successProject = `harness-template-dokploy-verify-${projectSuffix}`
const failureProject = `${successProject}-failure`
const verificationEnvironment: NodeJS.ProcessEnv = {
  ...processEnvironment,
  AI_MODE: "fake",
  BETTER_AUTH_SECRET: "disposable-auth-secret-at-least-32-characters",
  BETTER_AUTH_URL: "http://127.0.0.1:4101",
  DATABASE_URL: "postgresql://unused:unused@postgres.invalid:5432/unused",
  EMAIL_DELIVERY_MODE: "capture",
  INGRESS_RATE_LIMIT_IDENTITY_SECRET: "disposable-ingress-secret-at-least-32-characters",
  NEXT_PUBLIC_API_URL: "http://127.0.0.1:4101",
  NEXT_PUBLIC_APP_URL: "http://127.0.0.1:4100",
  NEXT_PUBLIC_WEB_URL: "http://127.0.0.1:4102",
  OCI_CREATED: new Date().toISOString(),
  OCI_REVISION: gitRevision,
  OCI_SOURCE: "https://github.com/conacts/harness-template",
  OCI_VERSION: "compose-verification",
  STAGING_BIND_ADDRESS: "127.0.0.1",
}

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

const compose = (
  project: string,
  arguments_: ReadonlyArray<string>,
  options: ComposeOptions = {}
): RunResult =>
  run("docker", [...composeArguments(project, options.extraFiles), ...arguments_], {
    allowFailure: options.allowFailure,
    capture: options.capture,
    env: verificationEnvironment,
  })

const cleanup = (project: string, extraFiles: ReadonlyArray<string> = []): void => {
  compose(project, ["down", "--remove-orphans", "--timeout", "5"], {
    allowFailure: true,
    extraFiles,
  })
}

const requireMigrationSuccess = (project: string): void => {
  const containerId = compose(project, ["ps", "--all", "--quiet", "migration"], {
    capture: true,
  }).stdout.trim()

  if (!containerId) {
    throw new Error("The migration container was not created.")
  }

  const exitCode = run("docker", ["inspect", "--format", "{{.State.ExitCode}}", containerId], {
    capture: true,
    env: verificationEnvironment,
  }).stdout.trim()

  if (exitCode !== "0") {
    throw new Error(`The migration container exited with status ${exitCode}.`)
  }

  const logs = compose(project, ["logs", "--no-color", "migration"], {
    capture: true,
  }).stdout

  if (!logs.includes("Database migrations are current.")) {
    throw new Error("The migration container did not report a current migration journal.")
  }
}

const requireHealthyOrigins = async (): Promise<void> => {
  const origins: ReadonlyArray<readonly [string, string]> = [
    ["app", "http://127.0.0.1:4100/"],
    ["api", "http://127.0.0.1:4101/ready"],
    ["web", "http://127.0.0.1:4102/"],
  ]

  for (const [name, url] of origins) {
    let lastFailure = "no response"

    for (let attempt = 1; attempt <= 20; attempt += 1) {
      try {
        const response = await fetch(url)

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
    }

    if (lastFailure) {
      throw new Error(`${name} did not become reachable: ${lastFailure}.`)
    }
  }
}

const requireOneRevision = (): void => {
  for (const name of ["migration", "api", "app", "web"]) {
    const image = `harness-template-${name}:${gitRevision}`
    const revision = run(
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
        env: verificationEnvironment,
      }
    ).stdout.trim()

    if (revision !== gitRevision) {
      const identifiedRevision = revision.length > 0 ? revision : "<empty>"

      throw new Error(`${image} identifies revision ${identifiedRevision}.`)
    }
  }
}

const main = async (): Promise<void> => {
  cleanup(successProject)
  cleanup(failureProject, [failureComposeFile])

  try {
    if (!skipBuild) {
      compose(successProject, ["build", "migration", "api", "app", "web"])
    }

    compose(successProject, ["up", "--detach", "--wait", "--no-build"])
    requireMigrationSuccess(successProject)
    await requireHealthyOrigins()
    requireOneRevision()

    compose(successProject, ["rm", "--force", "migration"])
    compose(successProject, ["up", "--detach", "--wait", "--no-build"])
    requireMigrationSuccess(successProject)
    await requireHealthyOrigins()

    const services = compose(successProject, ["ps", "--all", "--services"], {
      capture: true,
    })
      .stdout.trim()
      .split("\n")
      .filter((serviceName) => serviceName.length > 0)
      .sort()

    if (services.join(",") !== "api,app,migration,postgres-test,web") {
      throw new Error(`Unexpected services after repeated deployment: ${services.join(",")}`)
    }

    cleanup(successProject)

    const failedMigration = compose(
      failureProject,
      ["up", "--abort-on-container-failure", "--exit-code-from", "migration", "api"],
      {
        allowFailure: true,
        capture: true,
        extraFiles: [failureComposeFile],
      }
    )

    if (failedMigration.status === 0) {
      throw new Error("The forced migration failure unexpectedly succeeded.")
    }

    const apiContainerId = compose(failureProject, ["ps", "--all", "--quiet", "api"], {
      capture: true,
      extraFiles: [failureComposeFile],
    }).stdout.trim()

    if (apiContainerId.length > 0) {
      const apiRunning = run(
        "docker",
        ["inspect", "--format", "{{.State.Running}}", apiContainerId],
        {
          capture: true,
          env: verificationEnvironment,
        }
      ).stdout.trim()

      if (apiRunning === "true") {
        throw new Error("The API started after a forced migration failure.")
      }
    }

    console.log(
      JSON.stringify({
        forcedMigrationFailureBlockedApi: true,
        imagesBuilt: !skipBuild,
        repeatedDeploymentServiceCount: services.length,
        revision: gitRevision,
        status: "ok",
      })
    )
  } finally {
    cleanup(successProject)
    cleanup(failureProject, [failureComposeFile])
  }
}

void main()
