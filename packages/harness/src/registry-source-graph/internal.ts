import type {
  RegistryItemDefinition,
  RegistryItemId,
  RegistryPackClosure,
  RegistrySourceGraphFinding,
  RegistrySourceGraphFindingCode,
  RegistrySourceInputs,
  RegistryWorkspaceId,
  RegistryWorkspaceManifestInput,
} from "./schema.js"

export type MutableFinding = RegistrySourceGraphFinding

export type WorkspaceRecord = {
  readonly classification: RegistrySourceInputs["classifications"][number] | null
  readonly id: RegistryWorkspaceId
  readonly input: RegistryWorkspaceManifestInput
}

export type ItemRecord = {
  readonly definition: RegistryItemDefinition
  readonly id: RegistryItemId
  readonly itemKind: "atomic" | "pack"
  readonly manifestPath: string
  readonly name: string
  owner: WorkspaceRecord | null
  readonly sourceOwnerCandidates: readonly WorkspaceRecord[]
}

export type PackClosureDraft = Omit<RegistryPackClosure, "qualification">

export const globallyInvalidatingFindingCodes = new Set<RegistrySourceGraphFindingCode>([
  "DISTRIBUTION_ITEM_DUPLICATE",
  "INCLUDE_CYCLE",
  "ITEM_NAME_DUPLICATE",
  "PROVENANCE_ITEM_DUPLICATE",
  "TARGET_PATH_ANCESTOR_COLLISION",
  "TARGET_PATH_CASE_COLLISION",
  "TARGET_PATH_COLLISION",
  "WORKSPACE_CLASSIFICATION_DUPLICATE",
  "WORKSPACE_NAME_DUPLICATE",
])
