import { Effect } from "effect"

import type {
  ActionDefinition,
  ActionRegistry,
  ActionSurfaceReference,
  ActionToolSurfaceReference,
} from "@repo/actions"

import type {
  AccessActionKind,
  AccessActionMetadataReader,
  AccessActionMetadataRecord,
  AccessActionToolMetadata,
  AccessActionVisibility,
} from "./readers.js"

export type CreateActionRegistryAccessReaderOptions = {
  readonly registry: ActionRegistry
}

export function createActionRegistryAccessReader(
  options: CreateActionRegistryAccessReaderOptions
): AccessActionMetadataReader {
  return {
    getActionMetadataEffect: (input) =>
      options.registry.getActionEffect(input.actionId).pipe(
        Effect.map(actionDefinitionToAccessActionMetadata),
        Effect.catchTag("ActionNotFoundError", () => Effect.succeed(null))
      ),
  }
}

export function actionDefinitionToAccessActionMetadata(
  action: ActionDefinition
): AccessActionMetadataRecord {
  return {
    id: action.id,
    kind: actionKindToAccessActionKind(action.kind),
    owner: action.owner,
    requiredPermissions: action.requiredPermissions.map((requirement) => ({
      permissions: [...requirement.permissions],
      resource: requirement.resource,
    })),
    tool: resolveActionToolMetadata(action),
    trustedActorTypes: [...action.trustedActorTypes],
    visibility: actionVisibilityToAccessActionVisibility(action.visibility),
  }
}

function actionKindToAccessActionKind(kind: ActionDefinition["kind"]): AccessActionKind {
  switch (kind) {
    case "mutation":
    case "query":
    case "system":
    case "workflow":
      return kind
  }
}

function actionVisibilityToAccessActionVisibility(
  visibility: ActionDefinition["visibility"]
): AccessActionVisibility {
  switch (visibility) {
    case "internal":
    case "public":
      return visibility
  }
}

function resolveActionToolMetadata(action: ActionDefinition): AccessActionToolMetadata | null {
  const tool = action.tool ?? action.surfaces.find(isActionToolSurfaceReference)

  if (!tool) {
    return null
  }

  return {
    id: tool.id,
    toolName: tool.toolName,
  }
}

function isActionToolSurfaceReference(
  surface: ActionSurfaceReference
): surface is ActionToolSurfaceReference {
  return typeof surface === "object" && surface !== null && surface.type === "tool"
}
