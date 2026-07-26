export {
  resolveRelatedProjectUrl,
  resolveRelatedProjectUrls,
  resolveVercelSelfUrl,
  toVercelHttpsUrl,
  type ResolveRelatedProjectUrlOptions,
  type ResolveVercelSelfUrlOptions,
} from "./vercel.js"
export {
  deploymentRuntimeKinds,
  getDeploymentRuntime,
  getDeploymentRuntimeSetupHint,
  type DeploymentEnv,
  type DeploymentRuntime,
  type DeploymentRuntimeKind,
} from "./runtime.js"
export { isHttpUrl } from "./url.js"
