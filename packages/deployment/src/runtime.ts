export type DeploymentEnv = Readonly<Record<string, string | undefined>>

export const deploymentRuntimeKinds = ["local", "self-hosted", "vercel"] as const

export type DeploymentRuntimeKind = (typeof deploymentRuntimeKinds)[number]

export type DeploymentRuntime = {
  kind: DeploymentRuntimeKind
}

export function getDeploymentRuntime(env: DeploymentEnv): DeploymentRuntime {
  const configuredRuntime = env.DEPLOYMENT_RUNTIME?.trim()

  switch (configuredRuntime) {
    case "local":
    case "self-hosted":
    case "vercel":
      return { kind: configuredRuntime }
    case "":
    case undefined:
      return { kind: hasVercelRuntimeMarkers(env) ? "vercel" : "local" }
    default:
      throw new Error(
        `Invalid DEPLOYMENT_RUNTIME "${configuredRuntime}". Expected local, self-hosted, or vercel.`
      )
  }
}

export function getDeploymentRuntimeSetupHint(
  runtime: DeploymentRuntime,
  serviceName: string
): string {
  switch (runtime.kind) {
    case "local":
      return `Run \`pnpm runtime:setup\` before ${serviceName} build or dev commands.`
    case "self-hosted":
      return `Check the ${serviceName} self-hosted environment.`
    case "vercel":
      return `Check the ${serviceName} Vercel project env vars and related project settings for this deployment target.`
  }
}

function hasVercelRuntimeMarkers(env: DeploymentEnv) {
  return [env.VERCEL, env.VERCEL_ENV, env.VERCEL_RELATED_PROJECTS, env.VERCEL_URL].some(Boolean)
}
