import type { ItemRecord, PackClosureDraft, WorkspaceRecord } from "./internal.js"
import type {
  RegistryCandidateInput,
  RegistryConsumerPrerequisite,
  RegistryItemId,
  RegistryNpmDependencyEdge,
  RegistryQualificationEvidence,
  RegistryQualificationStatus,
  RegistrySourceGraphEdge,
  RegistryWorkspaceDependencyEdge,
  RegistryWorkspaceId,
} from "./schema.js"
import { compareCodeUnits, unique } from "./utils.js"

export function buildPackClosureDraft(
  pack: ItemRecord,
  itemById: ReadonlyMap<RegistryItemId, ItemRecord>,
  adjacency: ReadonlyMap<RegistryItemId, readonly RegistryItemId[]>,
  edges: readonly RegistrySourceGraphEdge[],
  workspaceById: ReadonlyMap<RegistryWorkspaceId, WorkspaceRecord>
): PackClosureDraft {
  const directItemIds = [...(adjacency.get(pack.id) ?? [])].sort(compareCodeUnits)
  const transitive = new Set<RegistryItemId>()
  const pending = [...directItemIds]

  while (pending.length > 0) {
    const id = pending.shift()
    if (id === undefined || transitive.has(id) || id === pack.id) {
      continue
    }
    transitive.add(id)
    pending.push(...(adjacency.get(id) ?? []))
  }

  const transitiveItemIds = [...transitive].sort(compareCodeUnits)
  const workspaceIds = transitiveItemIds
    .flatMap((id) => {
      const owner = itemById.get(id)?.owner
      return owner === null || owner === undefined ? [] : [owner.id]
    })
    .filter(unique)
    .sort(compareCodeUnits)
  const consumerPrerequisiteIds = new Set<RegistryWorkspaceId>()
  const prerequisitePending = [...workspaceIds]

  while (prerequisitePending.length > 0) {
    const from = prerequisitePending.shift()
    if (from === undefined) {
      continue
    }
    for (const edge of edges) {
      if (edge.kind !== "workspace-dependency" || edge.from !== from) {
        continue
      }
      const target = workspaceById.get(edge.to)
      if (
        target !== undefined &&
        isConsumerPrerequisite(target) &&
        !consumerPrerequisiteIds.has(edge.to)
      ) {
        consumerPrerequisiteIds.add(edge.to)
        prerequisitePending.push(edge.to)
      }
    }
  }

  const consumerPrerequisiteWorkspaceIds = [...consumerPrerequisiteIds].sort(compareCodeUnits)
  const npmWorkspaceIds = [...workspaceIds, ...consumerPrerequisiteWorkspaceIds]
  const npmPackageIds = edges
    .filter(
      (edge): edge is RegistryNpmDependencyEdge =>
        edge.kind === "npm-dependency" && npmWorkspaceIds.includes(edge.from)
    )
    .map((edge) => edge.to)
    .filter(unique)
    .sort(compareCodeUnits)
  const closureItems = transitiveItemIds
    .map((id) => itemById.get(id))
    .filter((item): item is ItemRecord => item !== undefined)

  return {
    consumerPrerequisiteWorkspaceIds,
    directItemIds,
    evidence: packLifecycleEvidence(closureItems),
    itemId: pack.id,
    itemName: pack.name,
    manifestPath: pack.manifestPath,
    npmPackageIds,
    transitiveItemIds,
    workspaceIds,
  }
}

export function atomicEvidence(item: ItemRecord): readonly RegistryQualificationEvidence[] {
  return item.owner === null ? [] : workspaceEvidence(item.owner)
}

export function workspaceEvidence(
  workspace: WorkspaceRecord
): readonly RegistryQualificationEvidence[] {
  if (workspace.classification === null) {
    return []
  }
  const surfaces = new Map(workspace.input.surfaces.map((surface) => [surface.name, surface]))

  return [...workspace.classification.requiredSurfaces].sort(compareCodeUnits).map((name) => {
    const surface = surfaces.get(name)
    return {
      evidencePaths: [...(surface?.evidencePaths ?? [])].sort(compareCodeUnits),
      name,
      status:
        surface?.status === "present"
          ? "present"
          : surface?.status === "valid-absence"
            ? "not-applicable"
            : "missing",
    }
  })
}

function packLifecycleEvidence(
  closureItems: readonly ItemRecord[]
): readonly RegistryQualificationEvidence[] {
  const mappings = [
    ["authorization", ["access"]],
    ["action", ["actions"]],
    ["audit", ["audit"]],
    ["journey", ["journey"]],
  ] as const
  const evidence: RegistryQualificationEvidence[] = mappings.map(([name, surfaceNames]) =>
    lifecycleEvidence(name, closureItems, surfaceNames)
  )
  const sideEffectItems = closureItems.filter(
    (item) =>
      item.owner?.classification?.distributionRole === "provider-adapter" ||
      item.owner?.classification?.requiredSurfaces.some((surface) =>
        ["queue", "workflow"].includes(surface)
      ) === true
  )

  if (sideEffectItems.length === 0) {
    evidence.push({ evidencePaths: [], name: "side-effect", status: "not-applicable" })
  } else {
    const paths = sideEffectItems
      .flatMap(
        (item) =>
          item.owner?.input.surfaces
            .filter((surface) => ["queue", "workflow"].includes(surface.name))
            .flatMap((surface) => surface.evidencePaths) ?? []
      )
      .filter(unique)
      .sort(compareCodeUnits)
    evidence.push({
      evidencePaths: paths,
      name: "side-effect",
      status: paths.length > 0 ? "present" : "missing",
    })
  }

  return evidence.sort((left, right) => compareCodeUnits(left.name, right.name))
}

function lifecycleEvidence(
  name: string,
  closureItems: readonly ItemRecord[],
  surfaceNames: readonly string[]
): RegistryQualificationEvidence {
  const required = closureItems.filter(
    (item) =>
      item.owner?.classification?.requiredSurfaces.some((surface) =>
        surfaceNames.includes(surface)
      ) === true
  )
  if (required.length === 0) {
    return { evidencePaths: [], name, status: "not-applicable" }
  }
  const paths = required
    .flatMap(
      (item) =>
        item.owner?.input.surfaces
          .filter((surface) => surfaceNames.includes(surface.name))
          .flatMap((surface) => surface.evidencePaths) ?? []
    )
    .filter(unique)
    .sort(compareCodeUnits)

  return {
    evidencePaths: paths,
    name,
    status: paths.length > 0 ? "present" : "missing",
  }
}

export function packEvidenceForItem(
  itemIdValue: RegistryItemId,
  packs: readonly PackClosureDraft[]
): readonly RegistryQualificationEvidence[] {
  return packs.find((pack) => pack.itemId === itemIdValue)?.evidence ?? []
}

export function qualificationForItem(
  item: ItemRecord,
  qualifiedPackIds: ReadonlySet<RegistryItemId>,
  qualifiedAtomicIds: ReadonlySet<RegistryItemId>,
  candidates: ReadonlyMap<string, RegistryCandidateInput>
): RegistryQualificationStatus {
  if (qualifiedPackIds.has(item.id) || qualifiedAtomicIds.has(item.id)) {
    return "qualified"
  }
  return candidates.get(item.name)?.qualification === "deferred" ? "deferred" : "candidate"
}

export function deriveConsumerPrerequisites(
  packs:
    | readonly PackClosureDraft[]
    | readonly (PackClosureDraft & {
        readonly qualification: RegistryQualificationStatus
      })[],
  edges: readonly RegistrySourceGraphEdge[],
  workspaceByName: ReadonlyMap<string, WorkspaceRecord>
): RegistryConsumerPrerequisite[] {
  const workspaceById = new Map(
    [...workspaceByName.values()].map((workspace) => [workspace.id, workspace])
  )
  const requiredBy = new Map<RegistryWorkspaceId, Set<RegistryWorkspaceId>>()

  for (const pack of packs) {
    if (!("qualification" in pack) || pack.qualification !== "qualified") {
      continue
    }
    const closureWorkspaceIds = new Set([
      ...pack.workspaceIds,
      ...pack.consumerPrerequisiteWorkspaceIds,
    ])
    for (const prerequisiteId of pack.consumerPrerequisiteWorkspaceIds) {
      const owners = edges
        .filter(
          (edge): edge is RegistryWorkspaceDependencyEdge =>
            edge.kind === "workspace-dependency" &&
            edge.to === prerequisiteId &&
            closureWorkspaceIds.has(edge.from)
        )
        .map((edge) => edge.from)
      const current = requiredBy.get(prerequisiteId) ?? new Set<RegistryWorkspaceId>()
      owners.forEach((owner) => current.add(owner))
      requiredBy.set(prerequisiteId, current)
    }
  }

  return [...requiredBy.entries()]
    .flatMap(([id, owners]): RegistryConsumerPrerequisite[] => {
      const workspace = workspaceById.get(id)
      return workspace === undefined
        ? []
        : [
            {
              packageName: workspace.input.packageName,
              requiredByWorkspaceIds: [...owners].sort(compareCodeUnits),
              workspaceId: id,
              workspacePath: workspace.input.workspacePath,
            },
          ]
    })
    .sort((left, right) => compareCodeUnits(left.workspaceId, right.workspaceId))
}

export function collectInstallRelevantWorkspaceIds(
  items: readonly ItemRecord[],
  workspaceByName: ReadonlyMap<string, WorkspaceRecord>
): ReadonlySet<RegistryWorkspaceId> {
  const relevant = new Set<RegistryWorkspaceId>()
  const pending = items.flatMap((item) =>
    item.itemKind === "atomic" && item.owner !== null ? [item.owner] : []
  )

  while (pending.length > 0) {
    const workspace = pending.shift()
    if (workspace === undefined || relevant.has(workspace.id)) {
      continue
    }
    relevant.add(workspace.id)
    for (const dependency of workspace.input.dependencies) {
      if (!dependency.name.startsWith("@repo/")) {
        continue
      }
      const target = workspaceByName.get(dependency.name)
      if (target !== undefined) {
        pending.push(target)
      }
    }
  }

  return relevant
}

export function isConsumerPrerequisite(workspace: WorkspaceRecord): boolean {
  return (
    workspace.classification?.classificationStatus === "classified" &&
    workspace.classification.implementationKind === "configuration" &&
    workspace.classification.installationStatus === "core" &&
    !workspace.classification.registryEligible
  )
}
