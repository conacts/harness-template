import type { ActionDefinition } from "./packages/actions/src/action.js"
import { dashboardActionManifest } from "./packages/api/src/modules/dashboard/actions.js"
import { authActionManifest } from "./packages/auth/src/actions.js"
import { agentActionManifest } from "./packages/agents/src/actions.js"
import { aiActionManifest } from "./packages/ai/src/actions.js"
import { chatActionManifest } from "./packages/chat/src/actions.js"
import { connectorActionManifest } from "./packages/connectors/src/actions.js"
import { documentActionManifest } from "./packages/documents/src/actions.js"
import { evidenceActionManifest } from "./packages/evidence/src/actions.js"
import { exportActionManifest } from "./packages/exports/src/actions.js"
import { paymentsActionManifest } from "./packages/payments/src/actions.js"
import { workspaceActionManifest } from "./packages/workspaces/src/actions.js"
// Generator insertion point: action manifest imports.

export const actionManifest = [
  ...dashboardActionManifest,
  ...authActionManifest,
  ...workspaceActionManifest,
  ...aiActionManifest,
  ...documentActionManifest,
  ...connectorActionManifest,
  ...evidenceActionManifest,
  ...agentActionManifest,
  ...chatActionManifest,
  ...paymentsActionManifest,
  ...exportActionManifest,
  // Generator insertion point: action manifest entries.
] satisfies readonly ActionDefinition[]
export type KernelActionManifest = typeof actionManifest
