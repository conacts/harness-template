import {
  deriveFileClaims,
  validateDistributionAndProvenance,
  validateFileClaimCollisions,
} from "./file-validation.js"
import {
  globallyInvalidatingFindingCodes,
  type ItemRecord,
  type MutableFinding,
  type WorkspaceRecord,
} from "./internal.js"
import {
  atomicEvidence,
  buildPackClosureDraft,
  collectInstallRelevantWorkspaceIds,
  deriveConsumerPrerequisites,
  isConsumerPrerequisite,
  packEvidenceForItem,
  qualificationForItem,
  workspaceEvidence,
} from "./qualification.js"
import { isSafeRegistryRelativePath } from "./safety.js"
import {
  REGISTRY_SOURCE_GRAPH_SCHEMA_VERSION,
  type RegistryAtomicItemNode,
  type RegistryDependencyEdge,
  type RegistryItemId,
  type RegistryItemNode,
  type RegistryNpmDependencyEdge,
  type RegistryNpmNode,
  type RegistryPackClosure,
  type RegistryPackItemNode,
  type RegistryQualificationStatus,
  type RegistrySourceGraphEdge,
  type RegistrySourceGraphReport,
  type RegistrySourceInputs,
  type RegistrySourceOwnerEdge,
  type RegistrySupportStatus,
  type RegistryWorkspaceDependencyEdge,
  type RegistryWorkspaceId,
  type RegistryWorkspaceNode,
} from "./schema.js"
import {
  validateAtomicInventory,
  validateAtomicRegistryClosure,
  validateCandidateDispositions,
  validateIncludes,
  validateInstallMetadata,
  registryItemDependencyForReport,
  validateRegistryCycles,
  validateRequiredSurfaces,
  registryDependencySpecifierForReport,
  validateSourceImports,
  validateWorkspaceDependencies,
  validateWorkspaceLifecycleScripts,
} from "./validation.js"
import {
  canonicalizeDefinition,
  compareCodeUnits,
  compareEdges,
  compareFileClaims,
  compareFindings,
  finding,
  groupBy,
  itemId,
  npmId,
  parseRegistryDependencyAddress,
  registryRepositoryAddress,
  workspaceId,
} from "./utils.js"

export function deriveRegistrySourceGraph(inputs: RegistrySourceInputs): RegistrySourceGraphReport {
  const findings: MutableFinding[] = []
  const reportedRepository = registryRepositoryForReport(inputs.distribution.repository)
  const repositoryAddress = registryRepositoryAddress(reportedRepository)
  const manifests = [...inputs.manifests].sort((left, right) =>
    compareCodeUnits(left.manifestPath, right.manifestPath)
  )
  const manifestByPath = new Map(manifests.map((manifest) => [manifest.manifestPath, manifest]))

  validateIncludes(manifests, manifestByPath, findings)

  const classificationGroups = groupBy(inputs.classifications, (entry) => entry.workspacePath)
  validateClassificationOwnership(inputs, classificationGroups, findings)
  const workspaces = deriveWorkspaceRecords(inputs, classificationGroups, findings)
  const workspaceByName = new Map(
    workspaces.map((workspace) => [workspace.input.packageName, workspace])
  )
  const workspaceByPath = new Map(
    workspaces.map((workspace) => [workspace.input.workspacePath, workspace])
  )

  validateCandidateDispositions(inputs, workspaceByPath, findings)

  const itemRecords = deriveItemRecords(manifests, workspaces, findings)
  const itemByName = new Map(itemRecords.map((item) => [item.name, item]))
  const itemById = new Map(itemRecords.map((item) => [item.id, item]))
  const { actualRegistryTargetsByItem, edges, npmNames, registryAdjacency } = deriveGraphEdges(
    repositoryAddress,
    itemRecords,
    itemByName,
    workspaces,
    workspaceByName,
    findings
  )

  validateAtomicRegistryClosure(
    itemRecords,
    itemByName,
    workspaceByName,
    actualRegistryTargetsByItem,
    findings
  )
  validateRegistryCycles(itemRecords, registryAdjacency, findings)

  const fileClaims = deriveFileClaims(inputs, itemRecords, findings)
  validateDistributionAndProvenance(inputs, itemRecords, fileClaims, findings)
  validateFileClaimCollisions(fileClaims, findings)

  for (const item of itemRecords) {
    validateInstallMetadata(item, findings)
    if (item.itemKind === "atomic" && item.owner !== null) {
      validateAtomicInventory(item, fileClaims, findings)
      validateRequiredSurfaces(item, findings)
    }
  }

  const workspaceById = new Map(workspaces.map((workspace) => [workspace.id, workspace]))
  const packDrafts = itemRecords
    .filter((item) => item.itemKind === "pack")
    .map((pack) => buildPackClosureDraft(pack, itemById, registryAdjacency, edges, workspaceById))
  const candidateByName = new Map(
    inputs.candidates.candidates.map((candidate) => [candidate.itemName, candidate])
  )
  const qualifiedPackIds = qualifyPacks(
    packDrafts,
    itemById,
    workspaceById,
    candidateByName,
    findings
  )
  const qualifiedAtomicIds = new Set<RegistryItemId>()

  for (const pack of packDrafts) {
    if (!qualifiedPackIds.has(pack.itemId)) {
      continue
    }
    for (const id of pack.transitiveItemIds) {
      if (itemById.get(id)?.itemKind === "atomic") {
        qualifiedAtomicIds.add(id)
      }
    }
  }

  const itemNodes = itemRecords.map((item): RegistryItemNode => {
    const qualification = qualificationForItem(
      item,
      qualifiedPackIds,
      qualifiedAtomicIds,
      candidateByName
    )
    const candidate = candidateByName.get(item.name)
    const support: RegistrySupportStatus =
      qualification === "qualified" ? "supported" : "reference-only"
    const common = {
      candidateDisposition:
        candidate === undefined
          ? null
          : {
              issue: candidate.issue ?? null,
              qualification: candidate.qualification,
              reason: candidate.reason,
            },
      definition: {
        ...item.definition,
        ...(item.definition.author === undefined ? {} : { author: "[REDACTED]" }),
        ...(item.definition.categories === undefined ? {} : { categories: ["[REDACTED]"] }),
        ...(item.definition.css === undefined ? {} : { css: "[REDACTED]" }),
        ...(item.definition.cssVars === undefined ? {} : { cssVars: "[REDACTED]" }),
        ...(item.definition.dependencies === undefined
          ? {}
          : {
              dependencies: item.definition.dependencies.map(registryItemDependencyForReport),
            }),
        ...(item.definition.description === undefined ? {} : { description: "[REDACTED]" }),
        ...(item.definition.devDependencies === undefined
          ? {}
          : {
              devDependencies: item.definition.devDependencies.map(registryItemDependencyForReport),
            }),
        ...(item.definition.docs === undefined ? {} : { docs: "[REDACTED]" }),
        ...(item.definition.extends === undefined ? {} : { extends: "[REDACTED]" }),
        ...(item.definition.meta === undefined ? {} : { meta: "[REDACTED]" }),
        registryDependencies: item.definition.registryDependencies.map((address) =>
          registryDependencyAddressForReport(address, repositoryAddress)
        ),
        ...(item.definition.title === undefined ? {} : { title: "[REDACTED]" }),
      },
      evidence:
        item.itemKind === "atomic"
          ? atomicEvidence(item)
          : packEvidenceForItem(item.id, packDrafts),
      id: item.id,
      manifestPath: item.manifestPath,
      name: item.name,
      qualification,
      support,
    }

    return item.itemKind === "atomic"
      ? ({
          ...common,
          itemKind: "atomic",
          qualifiedByPackIds: qualifyingPackIds(item.id, packDrafts, qualifiedPackIds),
          sourceOwnerId: item.owner?.id ?? null,
        } satisfies RegistryAtomicItemNode)
      : ({
          ...common,
          itemKind: "pack",
          sourceOwnerId: null,
        } satisfies RegistryPackItemNode)
  })

  const workspaceNodes = workspaces.map((workspace): RegistryWorkspaceNode => {
    const registryItemName = workspace.classification?.registryItemName
    const item = registryItemName === undefined ? undefined : itemByName.get(registryItemName)
    const candidate =
      registryItemName === undefined ? undefined : candidateByName.get(registryItemName)
    const qualification: RegistryQualificationStatus =
      item !== undefined && qualifiedAtomicIds.has(item.id)
        ? "qualified"
        : candidate?.qualification === "deferred"
          ? "deferred"
          : workspace.classification?.registryEligible === true
            ? "candidate"
            : "not-eligible"

    return {
      candidateDisposition:
        candidate === undefined
          ? null
          : {
              issue: candidate.issue ?? null,
              qualification: candidate.qualification,
              reason: candidate.reason,
            },
      classificationStatus: workspace.classification?.classificationStatus ?? "missing",
      consumerPrerequisite: isConsumerPrerequisite(workspace),
      distributionRole: workspace.classification?.distributionRole ?? null,
      evidence: workspaceEvidence(workspace),
      id: workspace.id,
      implementationKind: workspace.classification?.implementationKind ?? null,
      installationStatus: workspace.classification?.installationStatus ?? null,
      packageName: workspace.input.packageName,
      qualification,
      qualifiedByPackIds:
        item === undefined ? [] : qualifyingPackIds(item.id, packDrafts, qualifiedPackIds),
      registryEligible: workspace.classification?.registryEligible ?? false,
      registryItemName: registryItemName ?? null,
      support: qualification === "qualified" ? "supported" : "reference-only",
      workspacePath: workspace.input.workspacePath,
    }
  })
  const packs: RegistryPackClosure[] = packDrafts.map((pack) => ({
    ...pack,
    qualification: qualifiedPackIds.has(pack.itemId) ? "qualified" : "candidate",
  }))
  const consumerPrerequisites = deriveConsumerPrerequisites(packs, edges, workspaceByName)
  const npmPackages: RegistryNpmNode[] = [...npmNames]
    .sort(compareCodeUnits)
    .map((packageName) => ({ id: npmId(packageName), packageName }))

  findings.sort(compareFindings)
  edges.sort(compareEdges)
  fileClaims.sort(compareFileClaims)
  itemNodes.sort((left, right) => compareCodeUnits(left.id, right.id))
  workspaceNodes.sort((left, right) => compareCodeUnits(left.id, right.id))
  packs.sort((left, right) => compareCodeUnits(left.itemId, right.itemId))

  return {
    catalog: {
      catalogVersion: inputs.distribution.catalogVersion,
      releaseTag: inputs.distribution.releaseTag,
      repository: reportedRepository,
    },
    consumerPrerequisites,
    edges,
    fileClaims,
    findings,
    nodes: { items: itemNodes, npmPackages, workspaces: workspaceNodes },
    packs,
    root: {
      includedManifestPaths: manifests
        .map((manifest) => manifest.manifestPath)
        .filter((manifestPath) => manifestPath !== inputs.rootManifestPath)
        .sort(compareCodeUnits),
      manifestPath: inputs.rootManifestPath,
    },
    schemaVersion: REGISTRY_SOURCE_GRAPH_SCHEMA_VERSION,
    summary: {
      atomicItems: itemNodes.filter((item) => item.itemKind === "atomic").length,
      candidates: workspaceNodes.filter((workspace) => workspace.qualification === "candidate")
        .length,
      deferred: workspaceNodes.filter((workspace) => workspace.qualification === "deferred").length,
      findings: findings.length,
      npmPackages: npmPackages.length,
      packs: packs.length,
      qualifiedPacks: qualifiedPackIds.size,
      workspaces: workspaceNodes.length,
    },
  }
}

export function getQualifiedRegistryPacks(
  report: RegistrySourceGraphReport
): readonly RegistryPackClosure[] {
  return report.packs.filter((pack) => pack.qualification === "qualified")
}

export function getRegistryPackClosure(
  report: RegistrySourceGraphReport,
  packName: string
): RegistryPackClosure | undefined {
  return report.packs.find((pack) => pack.itemName === packName || pack.itemId === itemId(packName))
}

export function stringifyRegistrySourceGraph(
  report: RegistrySourceGraphReport,
  options: { readonly pretty?: boolean } = {}
): string {
  return `${JSON.stringify(report, null, options.pretty === true ? 2 : undefined)}\n`
}

function validateClassificationOwnership(
  inputs: RegistrySourceInputs,
  classificationGroups: ReadonlyMap<string, RegistrySourceInputs["classifications"][number][]>,
  findings: MutableFinding[]
): void {
  for (const [workspacePath, entries] of classificationGroups) {
    if (!isSafeRegistryRelativePath(workspacePath)) {
      findings.push(
        finding(
          "SOURCE_PATH_TRAVERSAL",
          `Workspace classification path is unsafe: ${workspacePath}.`,
          workspacePath
        )
      )
    }
    if (entries.length > 1) {
      findings.push(
        finding(
          "WORKSPACE_CLASSIFICATION_DUPLICATE",
          `Workspace classification is declared ${entries.length} times.`,
          workspacePath
        )
      )
    }
  }
  const prospectiveOwners = groupBy(
    inputs.classifications.filter(
      (
        entry
      ): entry is RegistrySourceInputs["classifications"][number] & {
        readonly registryItemName: string
      } => entry.registryEligible && entry.registryItemName !== undefined
    ),
    (entry) => entry.registryItemName
  )
  for (const [name, entries] of prospectiveOwners) {
    if (entries.length > 1) {
      findings.push(
        finding(
          "ITEM_SOURCE_OWNER_AMBIGUOUS",
          `Prospective registry item ${name} is assigned to multiple classified workspaces.`,
          entries[0]?.workspacePath ?? null,
          itemId(name)
        )
      )
    }
  }
}

function deriveWorkspaceRecords(
  inputs: RegistrySourceInputs,
  classificationGroups: ReadonlyMap<string, RegistrySourceInputs["classifications"][number][]>,
  findings: MutableFinding[]
): WorkspaceRecord[] {
  const workspaceGroups = groupBy(inputs.workspaces, (workspace) => workspace.packageName)
  for (const [packageName, entries] of workspaceGroups) {
    if (entries.length > 1) {
      findings.push(
        finding(
          "WORKSPACE_NAME_DUPLICATE",
          `Workspace package name ${packageName} is declared ${entries.length} times.`,
          entries[0]?.manifestPath ?? null,
          null,
          workspaceId(packageName)
        )
      )
    }
  }

  return [...workspaceGroups.values()]
    .flatMap((entries): WorkspaceRecord[] => {
      const input = [...entries].sort((left, right) =>
        compareCodeUnits(left.workspacePath, right.workspacePath)
      )[0]
      if (input === undefined) {
        return []
      }
      const classification = classificationGroups.get(input.workspacePath)?.[0] ?? null
      if (classification === null) {
        findings.push(
          finding(
            "WORKSPACE_CLASSIFICATION_MISSING",
            `Workspace ${input.packageName} has no repository classification.`,
            input.workspacePath,
            null,
            workspaceId(input.packageName)
          )
        )
      }
      return [{ classification, id: workspaceId(input.packageName), input }]
    })
    .sort((left, right) => compareCodeUnits(left.id, right.id))
}

function deriveItemRecords(
  manifests: RegistrySourceInputs["manifests"],
  workspaces: readonly WorkspaceRecord[],
  findings: MutableFinding[]
): ItemRecord[] {
  const itemGroups = groupBy(
    manifests.flatMap((manifest) =>
      manifest.items.map((definition) => ({
        definition: canonicalizeDefinition(definition),
        manifestPath: manifest.manifestPath,
      }))
    ),
    (entry) => entry.definition.name
  )
  for (const [name, entries] of itemGroups) {
    if (entries.length > 1) {
      findings.push(
        finding(
          "ITEM_NAME_DUPLICATE",
          `Registry item ${name} is declared ${entries.length} times.`,
          entries[0]?.manifestPath ?? null,
          itemId(name)
        )
      )
    }
  }

  return [...itemGroups.entries()]
    .flatMap(([name, entries]): ItemRecord[] => {
      const entry = [...entries].sort((left, right) =>
        compareCodeUnits(left.manifestPath, right.manifestPath)
      )[0]
      if (entry === undefined) {
        return []
      }
      const nameSaysPack = name.startsWith("pack-")
      const pathSaysPack = entry.manifestPath.startsWith("registry/packs/")
      const itemKind = nameSaysPack || pathSaysPack ? "pack" : "atomic"
      const ownerCandidates =
        itemKind === "atomic"
          ? workspaces.filter((workspace) => workspace.classification?.registryItemName === name)
          : []
      const record: ItemRecord = {
        definition: entry.definition,
        id: itemId(name),
        itemKind,
        manifestPath: entry.manifestPath,
        name,
        owner: ownerCandidates.length === 1 ? (ownerCandidates[0] ?? null) : null,
        sourceOwnerCandidates: ownerCandidates,
      }

      if (nameSaysPack !== pathSaysPack || entry.definition.type !== "registry:item") {
        findings.push(
          finding(
            "ITEM_KIND_INVALID",
            `Registry item ${name} must use registry:item and agree with its atomic or pack source location.`,
            entry.manifestPath,
            record.id
          )
        )
      }
      validateItemOwner(record, findings)
      return [record]
    })
    .sort((left, right) => compareCodeUnits(left.id, right.id))
}

function validateItemOwner(item: ItemRecord, findings: MutableFinding[]): void {
  if (item.itemKind !== "atomic") {
    return
  }
  if (item.sourceOwnerCandidates.length === 0) {
    findings.push(
      finding(
        "ITEM_SOURCE_OWNER_MISSING",
        `Atomic registry item ${item.name} has no classified workspace owner.`,
        item.manifestPath,
        item.id
      )
    )
  } else if (item.sourceOwnerCandidates.length > 1) {
    findings.push(
      finding(
        "ITEM_SOURCE_OWNER_AMBIGUOUS",
        `Atomic registry item ${item.name} maps to multiple workspace owners.`,
        item.manifestPath,
        item.id
      )
    )
  } else if (
    item.owner !== null &&
    item.manifestPath !== `${item.owner.input.workspacePath}/registry.json`
  ) {
    findings.push(
      finding(
        "ITEM_SOURCE_OWNER_AMBIGUOUS",
        `Atomic registry item ${item.name} must be declared by ${item.owner.input.workspacePath}/registry.json.`,
        item.manifestPath,
        item.id,
        item.owner.id
      )
    )
  }
}

function registryDependencyAddressForReport(address: string, repositoryAddress: string): string {
  return parseRegistryDependencyAddress(address, repositoryAddress) === null
    ? "[REDACTED]"
    : address
}

function registryRepositoryForReport(repository: string): string {
  try {
    const parsed = new URL(repository)
    if (parsed.username === "" && parsed.password === "") {
      return repository
    }

    parsed.username = ""
    parsed.password = ""
    return parsed.toString().replace(/\/$/, "")
  } catch {
    return "[REDACTED]"
  }
}

function deriveGraphEdges(
  repositoryAddress: string,
  items: readonly ItemRecord[],
  itemByName: ReadonlyMap<string, ItemRecord>,
  workspaces: readonly WorkspaceRecord[],
  workspaceByName: ReadonlyMap<string, WorkspaceRecord>,
  findings: MutableFinding[]
): {
  readonly actualRegistryTargetsByItem: ReadonlyMap<RegistryItemId, ReadonlySet<RegistryItemId>>
  readonly edges: RegistrySourceGraphEdge[]
  readonly npmNames: ReadonlySet<string>
  readonly registryAdjacency: ReadonlyMap<RegistryItemId, readonly RegistryItemId[]>
} {
  const edges: RegistrySourceGraphEdge[] = items.flatMap((item) =>
    item.owner === null
      ? []
      : [
          {
            from: item.id,
            id: `source-owner:${item.id}->${item.owner.id}`,
            kind: "source-owner",
            to: item.owner.id,
          } satisfies RegistrySourceOwnerEdge,
        ]
  )
  const actualRegistryTargetsByItem = new Map<RegistryItemId, Set<RegistryItemId>>()
  const registryAdjacency = new Map<RegistryItemId, RegistryItemId[]>()

  for (const item of items) {
    const targets = new Set<RegistryItemId>()
    const seenAddresses = new Set<string>()
    for (const address of item.definition.registryDependencies) {
      const dependencyName = parseRegistryDependencyAddress(address, repositoryAddress)
      const reportedAddress = registryDependencyAddressForReport(address, repositoryAddress)
      if (seenAddresses.has(address)) {
        findings.push(
          finding(
            "REGISTRY_DEPENDENCY_DUPLICATE",
            `${item.name} declares registry dependency ${reportedAddress} more than once.`,
            item.manifestPath,
            item.id
          )
        )
        continue
      }
      seenAddresses.add(address)
      if (dependencyName === null) {
        findings.push(
          finding(
            "REGISTRY_ITEM_ADDRESS_INVALID",
            `Registry dependency ${reportedAddress} is not a canonical ${repositoryAddress}/<item> address.`,
            item.manifestPath,
            item.id
          )
        )
        continue
      }
      const dependency = itemByName.get(dependencyName)
      if (dependency === undefined) {
        findings.push(
          finding(
            "REGISTRY_DEPENDENCY_UNKNOWN",
            `Registry dependency ${address} does not resolve to a root-included item.`,
            item.manifestPath,
            item.id,
            itemId(dependencyName)
          )
        )
        continue
      }
      targets.add(dependency.id)
      edges.push({
        address,
        from: item.id,
        id: `registry-dependency:${item.id}->${dependency.id}`,
        kind: "registry-dependency",
        scope: item.itemKind === "pack" ? "pack-composition" : "atomic-runtime",
        to: dependency.id,
      } satisfies RegistryDependencyEdge)
    }
    actualRegistryTargetsByItem.set(item.id, targets)
    registryAdjacency.set(item.id, [...targets].sort(compareCodeUnits))
  }

  const npmNames = new Set<string>()
  const validationWorkspaceIds = collectInstallRelevantWorkspaceIds(items, workspaceByName)
  for (const workspace of workspaces) {
    if (validationWorkspaceIds.has(workspace.id)) {
      validateWorkspaceDependencies(workspace, workspaceByName, findings)
      validateWorkspaceLifecycleScripts(workspace, findings)
      validateSourceImports(workspace, findings)
    }
    for (const dependency of workspace.input.dependencies) {
      const targetWorkspace = workspaceByName.get(dependency.name)
      if (dependency.name.startsWith("@repo/")) {
        if (targetWorkspace === undefined) {
          if (validationWorkspaceIds.has(workspace.id)) {
            findings.push(
              finding(
                "WORKSPACE_DEPENDENCY_UNKNOWN",
                `${workspace.input.packageName} depends on unknown workspace ${dependency.name}.`,
                workspace.input.manifestPath,
                null,
                workspaceId(dependency.name)
              )
            )
          }
          continue
        }
        edges.push({
          from: workspace.id,
          id: `workspace-dependency:${workspace.id}->${targetWorkspace.id}:${dependency.scope}`,
          kind: "workspace-dependency",
          scope: dependency.scope,
          specifier: registryDependencySpecifierForReport(dependency.name, dependency.specifier),
          to: targetWorkspace.id,
        } satisfies RegistryWorkspaceDependencyEdge)
      } else {
        npmNames.add(dependency.name)
        edges.push({
          from: workspace.id,
          id: `npm-dependency:${workspace.id}->${npmId(dependency.name)}:${dependency.scope}`,
          kind: "npm-dependency",
          scope: dependency.scope === "development-prerequisite" ? "development" : dependency.scope,
          specifier: registryDependencySpecifierForReport(dependency.name, dependency.specifier),
          to: npmId(dependency.name),
        } satisfies RegistryNpmDependencyEdge)
      }
    }
  }

  return { actualRegistryTargetsByItem, edges, npmNames, registryAdjacency }
}

function qualifyPacks(
  packs: readonly Omit<RegistryPackClosure, "qualification">[],
  itemById: ReadonlyMap<RegistryItemId, ItemRecord>,
  workspaceById: ReadonlyMap<RegistryWorkspaceId, WorkspaceRecord>,
  candidates: ReadonlyMap<string, RegistrySourceInputs["candidates"]["candidates"][number]>,
  findings: MutableFinding[]
): ReadonlySet<RegistryItemId> {
  const qualified = new Set<RegistryItemId>()
  for (const pack of packs) {
    const closureIds = new Set([pack.itemId, ...pack.transitiveItemIds])
    const relevantWorkspacePaths = [
      ...pack.workspaceIds,
      ...pack.consumerPrerequisiteWorkspaceIds,
    ].flatMap((id) => {
      const workspacePath = workspaceById.get(id)?.input.workspacePath
      return workspacePath === undefined ? [] : [workspacePath]
    })
    const hasRelevantFinding = findings.some((entry) => {
      const findingPath = entry.path

      return (
        globallyInvalidatingFindingCodes.has(entry.code) ||
        (entry.itemId !== null && closureIds.has(entry.itemId)) ||
        (isRegistryItemId(entry.relatedId) && closureIds.has(entry.relatedId)) ||
        (findingPath !== null &&
          relevantWorkspacePaths.some(
            (workspacePath) =>
              findingPath === workspacePath || findingPath.startsWith(`${workspacePath}/`)
          ))
      )
    })
    const hasMissingOwner = pack.transitiveItemIds.some(
      (id) => itemById.get(id)?.itemKind === "atomic" && itemById.get(id)?.owner === null
    )
    const hasDeferredItem = pack.transitiveItemIds.some((id) => {
      const item = itemById.get(id)
      return item !== undefined && candidates.get(item.name)?.qualification === "deferred"
    })
    if (
      !hasRelevantFinding &&
      !hasMissingOwner &&
      !hasDeferredItem &&
      !pack.evidence.some((entry) => entry.status === "missing") &&
      pack.directItemIds.length > 0
    ) {
      qualified.add(pack.itemId)
    } else {
      findings.push(
        finding(
          "PACK_CLOSURE_INCOMPLETE",
          `Pack ${pack.itemName} is not qualified because its closure, ownership, provenance, or evidence is incomplete.`,
          pack.manifestPath,
          pack.itemId
        )
      )
    }
  }
  return qualified
}

function isRegistryItemId(value: string | null): value is RegistryItemId {
  return value?.startsWith("item:") === true
}

function qualifyingPackIds(
  itemIdValue: RegistryItemId,
  packs: readonly Omit<RegistryPackClosure, "qualification">[],
  qualifiedPackIds: ReadonlySet<RegistryItemId>
): RegistryItemId[] {
  return packs
    .filter(
      (pack) => qualifiedPackIds.has(pack.itemId) && pack.transitiveItemIds.includes(itemIdValue)
    )
    .map((pack) => pack.itemId)
    .sort(compareCodeUnits)
}
