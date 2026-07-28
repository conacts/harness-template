import { Schema } from "effect"

import type { RepositoryInvariantFindingCode } from "../repository-invariants/report.js"

export const REGISTRY_SOURCE_GRAPH_SCHEMA_VERSION = 1 as const

export type JsonPrimitive = boolean | number | string | null
export type JsonValue = JsonPrimitive | readonly JsonValue[] | { readonly [key: string]: JsonValue }

export type RegistryFileKind = "file" | "symlink"
export type RegistryItemKind = "atomic" | "pack"
export type RegistrySupportStatus = "reference-only" | "supported"
export type RegistryQualificationStatus = "candidate" | "deferred" | "not-eligible" | "qualified"
export type RegistryDependencyScope = "development-prerequisite" | "optional" | "peer" | "runtime"
export type RegistryEvidenceStatus = "missing" | "not-applicable" | "present"
export type RegistryLifecycleScriptName =
  | "install"
  | "postinstall"
  | "postprepare"
  | "preinstall"
  | "prepare"
  | "preprepare"

export type RegistryItemId = `item:${string}`
export type RegistryWorkspaceId = `workspace:${string}`
export type RegistryNpmId = `npm:${string}`
export type RegistryGraphNodeId = RegistryItemId | RegistryNpmId | RegistryWorkspaceId

export interface RegistryManifestFile {
  readonly content?: string
  readonly path: string
  readonly target?: string
  readonly type: string
}

/**
 * The supported shadcn registry item fields. The loader deliberately retains
 * hand-owned metadata while graph validation rejects fields that would mutate
 * a consumer outside the source-package contract.
 */
export interface RegistryItemDefinition {
  readonly author?: string
  readonly categories?: readonly string[]
  readonly css?: JsonValue
  readonly cssVars?: JsonValue
  readonly dependencies?: readonly string[]
  readonly description?: string
  readonly devDependencies?: readonly string[]
  readonly docs?: string
  readonly envVars?: Readonly<Record<string, string>>
  readonly extends?: string
  readonly files: readonly RegistryManifestFile[]
  readonly meta?: JsonValue
  readonly name: string
  readonly registryDependencies: readonly string[]
  readonly tailwind?: JsonValue
  readonly title?: string
  readonly type: string
}

export interface RegistryManifestInput {
  readonly fileKind: RegistryFileKind
  readonly homepage?: string
  readonly includePaths: readonly string[]
  readonly items: readonly RegistryItemDefinition[]
  readonly manifestPath: string
  readonly name?: string
  readonly schemaUrl?: string
}

export interface RegistryWorkspaceDependencyInput {
  readonly name: string
  readonly scope: RegistryDependencyScope
  readonly specifier: string
}

export interface RegistrySourceEntryInput {
  readonly kind: RegistryFileKind
  readonly path: string
}

export interface RegistrySourceImportInput {
  readonly path: string
  readonly sourceKind: "runtime" | "test"
  readonly specifier: string
}

export interface RegistrySurfaceEvidenceInput {
  readonly evidencePaths: readonly string[]
  readonly name: string
  readonly status: "missing" | "not-declared" | "present" | "unexpected-present" | "valid-absence"
}

export interface RegistryWorkspaceManifestInput {
  readonly dependencies: readonly RegistryWorkspaceDependencyInput[]
  readonly lifecycleScripts: readonly RegistryLifecycleScriptName[]
  readonly manifestPath: string
  readonly packageName: string
  readonly sourceEntries: readonly RegistrySourceEntryInput[]
  readonly sourceImports: readonly RegistrySourceImportInput[]
  readonly surfaces: readonly RegistrySurfaceEvidenceInput[]
  readonly workspacePath: string
}

export interface RegistryClassificationInput {
  readonly classificationStatus: "classified" | "excluded"
  readonly distributionRole?: string
  readonly implementationKind?: string
  readonly installationStatus?: string
  readonly intentionallyAbsentSurfaces: readonly string[]
  readonly maturity?: string
  readonly registryEligible: boolean
  readonly registryItemName?: string
  readonly requiredSurfaces: readonly string[]
  readonly workspacePath: string
}

export interface RegistryDistributionItemInput {
  readonly installedPath: string
  readonly itemName: string
  readonly sourcePath: string
}

export interface RegistryDistributionInput {
  readonly catalogVersion: string
  readonly license: string
  readonly registryItems: readonly RegistryDistributionItemInput[]
  readonly releaseTag: string
  readonly repository: string
  readonly schemaVersion: number
}

export interface RegistryCandidateInput {
  readonly issue?: string
  readonly itemName: string
  readonly qualification: "deferred" | "reference-only"
  readonly reason: string
}

export interface RegistryCandidatePolicyInput {
  readonly candidates: readonly RegistryCandidateInput[]
  readonly defaultQualification: "reference-only"
  readonly schemaVersion: number
}

export interface RegistryCandidateDisposition {
  readonly issue: string | null
  readonly qualification: "deferred" | "reference-only"
  readonly reason: string
}

export interface RegistryProvenanceInput {
  readonly catalogVersion: string
  readonly fileKind: RegistryFileKind
  readonly itemName: string
  readonly license: string
  readonly releaseTag: string
  readonly repository: string
  readonly schemaVersion: number
  readonly sourcePath: string
}

export interface RegistryInvariantFindingInput {
  readonly code: RepositoryInvariantFindingCode
  readonly workspacePath: string
}

export interface RegistrySourceInputs {
  readonly candidates: RegistryCandidatePolicyInput
  readonly classifications: readonly RegistryClassificationInput[]
  readonly distribution: RegistryDistributionInput
  readonly invariantFindings: readonly RegistryInvariantFindingInput[]
  readonly manifests: readonly RegistryManifestInput[]
  readonly provenances: readonly RegistryProvenanceInput[]
  readonly rootManifestPath: "registry.json"
  readonly workspaces: readonly RegistryWorkspaceManifestInput[]
}

export interface RegistryQualificationEvidence {
  readonly evidencePaths: readonly string[]
  readonly name: string
  readonly status: RegistryEvidenceStatus
}

export interface RegistryAtomicItemNode {
  readonly candidateDisposition: RegistryCandidateDisposition | null
  readonly definition: RegistryItemDefinition
  readonly evidence: readonly RegistryQualificationEvidence[]
  readonly id: RegistryItemId
  readonly itemKind: "atomic"
  readonly manifestPath: string
  readonly name: string
  readonly qualification: RegistryQualificationStatus
  readonly qualifiedByPackIds: readonly RegistryItemId[]
  readonly sourceOwnerId: RegistryWorkspaceId | null
  readonly support: RegistrySupportStatus
}

export interface RegistryPackItemNode {
  readonly candidateDisposition: RegistryCandidateDisposition | null
  readonly definition: RegistryItemDefinition
  readonly evidence: readonly RegistryQualificationEvidence[]
  readonly id: RegistryItemId
  readonly itemKind: "pack"
  readonly manifestPath: string
  readonly name: string
  readonly qualification: RegistryQualificationStatus
  readonly sourceOwnerId: null
  readonly support: RegistrySupportStatus
}

export type RegistryItemNode = RegistryAtomicItemNode | RegistryPackItemNode

export interface RegistryWorkspaceNode {
  readonly candidateDisposition: RegistryCandidateDisposition | null
  readonly classificationStatus: "classified" | "excluded" | "missing"
  readonly consumerPrerequisite: boolean
  readonly distributionRole: string | null
  readonly evidence: readonly RegistryQualificationEvidence[]
  readonly id: RegistryWorkspaceId
  readonly implementationKind: string | null
  readonly installationStatus: string | null
  readonly packageName: string
  readonly qualification: RegistryQualificationStatus
  readonly qualifiedByPackIds: readonly RegistryItemId[]
  readonly registryEligible: boolean
  readonly registryItemName: string | null
  readonly support: RegistrySupportStatus
  readonly workspacePath: string
}

export interface RegistryNpmNode {
  readonly id: RegistryNpmId
  readonly packageName: string
}

export interface RegistrySourceOwnerEdge {
  readonly from: RegistryItemId
  readonly id: string
  readonly kind: "source-owner"
  readonly to: RegistryWorkspaceId
}

export interface RegistryDependencyEdge {
  readonly address: string
  readonly from: RegistryItemId
  readonly id: string
  readonly kind: "registry-dependency"
  readonly scope: "atomic-runtime" | "pack-composition"
  readonly to: RegistryItemId
}

export interface RegistryWorkspaceDependencyEdge {
  readonly from: RegistryWorkspaceId
  readonly id: string
  readonly kind: "workspace-dependency"
  readonly scope: RegistryDependencyScope
  readonly specifier: string
  readonly to: RegistryWorkspaceId
}

export interface RegistryNpmDependencyEdge {
  readonly from: RegistryWorkspaceId
  readonly id: string
  readonly kind: "npm-dependency"
  readonly scope: Exclude<RegistryDependencyScope, "development-prerequisite"> | "development"
  readonly specifier: string
  readonly to: RegistryNpmId
}

export type RegistrySourceGraphEdge =
  | RegistryDependencyEdge
  | RegistryNpmDependencyEdge
  | RegistrySourceOwnerEdge
  | RegistryWorkspaceDependencyEdge

export interface RegistryFileClaim {
  readonly itemId: RegistryItemId
  readonly itemName: string
  readonly manifestPath: string
  readonly sourceKind: RegistryFileKind | "missing"
  readonly sourceOwnerId: RegistryWorkspaceId | null
  readonly sourcePath: string
  readonly targetPath: string
}

export interface RegistryConsumerPrerequisite {
  readonly packageName: string
  readonly requiredByWorkspaceIds: readonly RegistryWorkspaceId[]
  readonly workspaceId: RegistryWorkspaceId
  readonly workspacePath: string
}

export interface RegistryPackClosure {
  readonly consumerPrerequisiteWorkspaceIds: readonly RegistryWorkspaceId[]
  readonly directItemIds: readonly RegistryItemId[]
  readonly evidence: readonly RegistryQualificationEvidence[]
  readonly itemId: RegistryItemId
  readonly itemName: string
  readonly manifestPath: string
  readonly npmPackageIds: readonly RegistryNpmId[]
  readonly qualification: RegistryQualificationStatus
  readonly transitiveItemIds: readonly RegistryItemId[]
  readonly workspaceIds: readonly RegistryWorkspaceId[]
}

export const registrySourceGraphFindingCodes = [
  "CANDIDATE_DISPOSITION_INVALID",
  "CONSUMER_PREREQUISITE_INVALID",
  "DISTRIBUTION_ITEM_DUPLICATE",
  "INCLUDE_CYCLE",
  "INCLUDE_PATH_INVALID",
  "ITEM_DISTRIBUTION_MISSING",
  "ITEM_DISTRIBUTION_UNEXPECTED",
  "ITEM_KIND_INVALID",
  "ITEM_NAME_DUPLICATE",
  "ITEM_NPM_DEPENDENCY_UNDECLARED",
  "ITEM_SOURCE_OWNER_AMBIGUOUS",
  "ITEM_SOURCE_OWNER_MISSING",
  "PACK_CLOSURE_INCOMPLETE",
  "PACK_DEPENDENCY_CYCLE",
  "PACK_PROVENANCE_INVALID",
  "PROVENANCE_ITEM_DUPLICATE",
  "PROVENANCE_MISMATCH",
  "REGISTRY_DEPENDENCY_CYCLE",
  "REGISTRY_DEPENDENCY_DUPLICATE",
  "REGISTRY_DEPENDENCY_MISSING",
  "REGISTRY_DEPENDENCY_UNEXPECTED",
  "REGISTRY_DEPENDENCY_UNKNOWN",
  "REGISTRY_FILE_INVENTORY_DRIFT",
  "REGISTRY_FILE_CONTENT_FORBIDDEN",
  "REGISTRY_FILE_TYPE_INVALID",
  "REGISTRY_INSTALL_METADATA_FORBIDDEN",
  "REGISTRY_ITEM_ADDRESS_INVALID",
  "REPOSITORY_INVARIANT_VIOLATION",
  "SOURCE_FILE_MISSING",
  "SOURCE_PATH_FORBIDDEN",
  "SOURCE_PATH_COLLISION",
  "SOURCE_PATH_SYMLINK",
  "SOURCE_PATH_TRAVERSAL",
  "SOURCE_IMPORT_UNDECLARED",
  "TARGET_PATH_ANCESTOR_COLLISION",
  "TARGET_PATH_CASE_COLLISION",
  "TARGET_PATH_COLLISION",
  "TARGET_PATH_FORBIDDEN",
  "TARGET_PATH_TRAVERSAL",
  "WORKSPACE_CLASSIFICATION_DUPLICATE",
  "WORKSPACE_CLASSIFICATION_MISSING",
  "WORKSPACE_DEPENDENCY_DUPLICATE",
  "WORKSPACE_DEPENDENCY_NAME_INVALID",
  "WORKSPACE_DEPENDENCY_PROTOCOL_UNSAFE",
  "WORKSPACE_DEPENDENCY_UNKNOWN",
  "WORKSPACE_LIFECYCLE_SCRIPT_UNTESTED",
  "WORKSPACE_NAME_DUPLICATE",
  "WORKSPACE_REQUIRED_SURFACE_MISSING",
] as const

export type RegistrySourceGraphFindingCode = (typeof registrySourceGraphFindingCodes)[number]

export interface RegistrySourceGraphFinding {
  readonly code: RegistrySourceGraphFindingCode
  readonly itemId: RegistryItemId | null
  readonly message: string
  readonly path: string | null
  readonly relatedId: RegistryGraphNodeId | null
}

export interface RegistrySourceGraphReport {
  readonly catalog: {
    readonly catalogVersion: string
    readonly releaseTag: string
    readonly repository: string
  }
  readonly consumerPrerequisites: readonly RegistryConsumerPrerequisite[]
  readonly edges: readonly RegistrySourceGraphEdge[]
  readonly fileClaims: readonly RegistryFileClaim[]
  readonly findings: readonly RegistrySourceGraphFinding[]
  readonly nodes: {
    readonly items: readonly RegistryItemNode[]
    readonly npmPackages: readonly RegistryNpmNode[]
    readonly workspaces: readonly RegistryWorkspaceNode[]
  }
  readonly packs: readonly RegistryPackClosure[]
  readonly root: {
    readonly includedManifestPaths: readonly string[]
    readonly manifestPath: "registry.json"
  }
  readonly schemaVersion: typeof REGISTRY_SOURCE_GRAPH_SCHEMA_VERSION
  readonly summary: {
    readonly atomicItems: number
    readonly candidates: number
    readonly deferred: number
    readonly findings: number
    readonly npmPackages: number
    readonly packs: number
    readonly qualifiedPacks: number
    readonly workspaces: number
  }
}

export class RegistrySourceGraphError extends Schema.TaggedErrorClass<RegistrySourceGraphError>()(
  "RegistrySourceGraphError",
  {
    cause: Schema.Defect,
    code: Schema.Literals([
      "REGISTRY_SOURCE_DIRECTORY_READ_FAILED",
      "REGISTRY_SOURCE_FILE_READ_FAILED",
      "REGISTRY_SOURCE_JSON_PARSE_FAILED",
      "REGISTRY_SOURCE_PATH_UNSAFE",
      "REGISTRY_SOURCE_SCHEMA_DECODE_FAILED",
      "REGISTRY_SOURCE_STAT_FAILED",
    ]),
    filePath: Schema.NullOr(Schema.String),
    message: Schema.String.check(Schema.isNonEmpty()),
  }
) {
  constructor(args: {
    readonly cause?: unknown
    readonly code:
      | "REGISTRY_SOURCE_DIRECTORY_READ_FAILED"
      | "REGISTRY_SOURCE_FILE_READ_FAILED"
      | "REGISTRY_SOURCE_JSON_PARSE_FAILED"
      | "REGISTRY_SOURCE_PATH_UNSAFE"
      | "REGISTRY_SOURCE_SCHEMA_DECODE_FAILED"
      | "REGISTRY_SOURCE_STAT_FAILED"
    readonly filePath?: string | null
    readonly message: string
  }) {
    super({
      cause: args.cause ?? null,
      code: args.code,
      filePath: args.filePath ?? null,
      message: args.message,
    })
  }
}
