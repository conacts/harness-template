import { Effect } from "effect"

import {
  deriveRegistrySourceGraph,
  getQualifiedRegistryPacks,
  getRegistryPackClosure,
  stringifyRegistrySourceGraph,
} from "./derive.js"
import { loadRegistrySourceInputsEffect, type LoadRegistrySourceInputsOptions } from "./source.js"

export const createRegistrySourceGraphEffect = Effect.fn("harness.registrySourceGraph.create")(
  function* (options: LoadRegistrySourceInputsOptions) {
    const inputs = yield* loadRegistrySourceInputsEffect(options)

    return deriveRegistrySourceGraph(inputs)
  }
)

export {
  deriveRegistrySourceGraph,
  getQualifiedRegistryPacks,
  getRegistryPackClosure,
  loadRegistrySourceInputsEffect,
  stringifyRegistrySourceGraph,
}
export type { LoadRegistrySourceInputsOptions }
export {
  isForbiddenRegistryInstallTarget,
  isForbiddenRegistrySourcePath,
  isGeneratedRegistrySourcePath,
  isRegistryPackProvenanceTarget,
  isSafeRegistryRelativePath,
  normalizeRegistryRelativePath,
  type RegistryInstallTargetSafetyOptions,
} from "./safety.js"
export {
  REGISTRY_SOURCE_GRAPH_SCHEMA_VERSION,
  RegistrySourceGraphError,
  registrySourceGraphFindingCodes,
  type JsonPrimitive,
  type JsonValue,
  type RegistryAtomicItemNode,
  type RegistryCandidateInput,
  type RegistryCandidateDisposition,
  type RegistryCandidatePolicyInput,
  type RegistryClassificationInput,
  type RegistryConsumerPrerequisite,
  type RegistryDependencyEdge,
  type RegistryDependencyScope,
  type RegistryDistributionInput,
  type RegistryDistributionItemInput,
  type RegistryEvidenceStatus,
  type RegistryFileClaim,
  type RegistryFileKind,
  type RegistryGraphNodeId,
  type RegistryInvariantFindingInput,
  type RegistryItemDefinition,
  type RegistryItemId,
  type RegistryItemKind,
  type RegistryItemNode,
  type RegistryLifecycleScriptName,
  type RegistryManifestFile,
  type RegistryManifestInput,
  type RegistryNpmDependencyEdge,
  type RegistryNpmId,
  type RegistryNpmNode,
  type RegistryPackClosure,
  type RegistryPackItemNode,
  type RegistryProvenanceInput,
  type RegistryQualificationEvidence,
  type RegistryQualificationStatus,
  type RegistrySourceEntryInput,
  type RegistrySourceGraphEdge,
  type RegistrySourceGraphFinding,
  type RegistrySourceGraphFindingCode,
  type RegistrySourceGraphReport,
  type RegistrySourceImportInput,
  type RegistrySourceInputs,
  type RegistrySourceOwnerEdge,
  type RegistrySupportStatus,
  type RegistrySurfaceEvidenceInput,
  type RegistryWorkspaceDependencyEdge,
  type RegistryWorkspaceDependencyInput,
  type RegistryWorkspaceId,
  type RegistryWorkspaceManifestInput,
  type RegistryWorkspaceNode,
} from "./schema.js"
