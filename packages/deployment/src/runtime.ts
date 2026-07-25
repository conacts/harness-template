export type DeploymentEnv = Readonly<Record<string, string | undefined>>

export type DeploymentRuntimeKind = "local" | "self-hosted" | "vercel"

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

export function isDeploymentRuntime(env: DeploymentEnv) {
  return getDeploymentRuntime(env).kind !== "local"
}

export function isVercelRuntime(env: DeploymentEnv) {
  return getDeploymentRuntime(env).kind === "vercel"
}

function hasVercelRuntimeMarkers(env: DeploymentEnv) {
  return Boolean(env.VERCEL || env.VERCEL_ENV || env.VERCEL_RELATED_PROJECTS || env.VERCEL_URL)
}
