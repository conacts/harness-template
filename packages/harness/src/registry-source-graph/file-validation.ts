import path from "node:path"

import type { ItemRecord, MutableFinding } from "./internal.js"
import {
  isForbiddenRegistryInstallTarget,
  isForbiddenRegistrySourcePath,
  isSafeRegistryRelativePath,
  normalizeRegistryRelativePath,
} from "./safety.js"
import type { RegistryFileClaim, RegistrySourceInputs } from "./schema.js"
import { compareCodeUnits, compareFileClaims, finding, groupBy, itemId } from "./utils.js"

export function deriveFileClaims(
  inputs: RegistrySourceInputs,
  items: readonly ItemRecord[],
  findings: MutableFinding[]
): RegistryFileClaim[] {
  const claims: RegistryFileClaim[] = []
  const workspaceSourceKinds = new Map(
    inputs.workspaces.flatMap((workspace) =>
      workspace.sourceEntries.map((entry) => [entry.path, entry.kind] as const)
    )
  )
  const provenanceSourceKinds = new Map(
    inputs.provenances.map((provenance) => [provenance.sourcePath, provenance.fileKind] as const)
  )

  for (const item of items) {
    for (const file of item.definition.files) {
      if (file.type !== "registry:file") {
        findings.push(
          finding(
            "REGISTRY_FILE_TYPE_INVALID",
            `${item.name} file ${file.path} must use registry:file.`,
            item.manifestPath,
            item.id
          )
        )
        continue
      }
      if (!isSafeRegistryRelativePath(file.path)) {
        findings.push(
          finding(
            "SOURCE_PATH_TRAVERSAL",
            `${item.name} declares unsafe source path ${file.path}.`,
            item.manifestPath,
            item.id
          )
        )
        continue
      }

      const manifestDirectory = path.posix.dirname(item.manifestPath)
      const sourcePath = normalizeRegistryRelativePath(
        manifestDirectory === "." ? file.path : path.posix.join(manifestDirectory, file.path)
      )
      const rawTarget = file.target
      if (rawTarget === undefined || !rawTarget.startsWith("~/")) {
        findings.push(
          finding(
            "TARGET_PATH_TRAVERSAL",
            `${item.name} file ${file.path} must declare a ~/ repository-root target.`,
            item.manifestPath,
            item.id
          )
        )
        continue
      }
      const targetPath = rawTarget.slice(2)
      if (!isSafeRegistryRelativePath(targetPath)) {
        findings.push(
          finding(
            "TARGET_PATH_TRAVERSAL",
            `${item.name} declares unsafe target ${rawTarget}.`,
            item.manifestPath,
            item.id
          )
        )
        continue
      }

      if (
        isForbiddenRegistryInstallTarget(targetPath, {
          allowPackProvenance: item.itemKind === "pack",
        })
      ) {
        findings.push(
          finding(
            "TARGET_PATH_FORBIDDEN",
            `${item.name} target ${targetPath} enters forbidden source or runtime state.`,
            targetPath,
            item.id
          )
        )
      }
      if (isForbiddenRegistrySourcePath(sourcePath)) {
        findings.push(
          finding(
            "SOURCE_PATH_FORBIDDEN",
            `${item.name} source ${sourcePath} is forbidden registry material.`,
            sourcePath,
            item.id
          )
        )
      }

      if (item.itemKind === "atomic") {
        if (
          item.owner === null ||
          !sourcePath.startsWith(`${item.owner.input.workspacePath}/`) ||
          targetPath !== sourcePath
        ) {
          findings.push(
            finding(
              "TARGET_PATH_FORBIDDEN",
              `${item.name} must install files unchanged beneath its owning workspace path.`,
              targetPath,
              item.id,
              item.owner?.id ?? null
            )
          )
        }
      } else if (
        !sourcePath.startsWith("registry/packs/") ||
        targetPath !== `.harness/registry/${item.name}.source.json`
      ) {
        findings.push(
          finding(
            "SOURCE_PATH_FORBIDDEN",
            `${item.name} may install only its pack provenance under .harness/registry.`,
            sourcePath,
            item.id
          )
        )
      }

      const sourceKind =
        workspaceSourceKinds.get(sourcePath) ?? provenanceSourceKinds.get(sourcePath) ?? "missing"
      if (sourceKind === "missing") {
        findings.push(
          finding(
            "SOURCE_FILE_MISSING",
            `${item.name} source file does not exist: ${sourcePath}.`,
            sourcePath,
            item.id
          )
        )
      } else if (sourceKind === "symlink") {
        findings.push(
          finding(
            "SOURCE_PATH_SYMLINK",
            `${item.name} source file must not be a symlink: ${sourcePath}.`,
            sourcePath,
            item.id
          )
        )
      }

      claims.push({
        itemId: item.id,
        itemName: item.name,
        manifestPath: item.manifestPath,
        sourceKind,
        sourceOwnerId: item.owner?.id ?? null,
        sourcePath,
        targetPath,
      })
    }
  }

  return claims
}

export function validateDistributionAndProvenance(
  inputs: RegistrySourceInputs,
  items: readonly ItemRecord[],
  claims: readonly RegistryFileClaim[],
  findings: MutableFinding[]
): void {
  const distributionGroups = groupBy(
    inputs.distribution.registryItems,
    (distributionItem) => distributionItem.itemName
  )
  const provenanceGroups = groupBy(inputs.provenances, (provenance) => provenance.itemName)
  const itemByName = new Map(items.map((item) => [item.name, item]))

  for (const [name, entries] of distributionGroups) {
    if (entries.length > 1) {
      findings.push(
        finding(
          "DISTRIBUTION_ITEM_DUPLICATE",
          `Distribution policy declares ${name} ${entries.length} times.`,
          "distribution.json",
          itemId(name)
        )
      )
    }
    if (!itemByName.has(name)) {
      findings.push(
        finding(
          "ITEM_DISTRIBUTION_UNEXPECTED",
          `Distribution policy declares non-root registry item ${name}.`,
          "distribution.json",
          itemId(name)
        )
      )
    }
  }

  for (const [name, entries] of provenanceGroups) {
    if (entries.length > 1) {
      findings.push(
        finding(
          "PROVENANCE_ITEM_DUPLICATE",
          `Source provenance declares ${name} ${entries.length} times.`,
          entries[0]?.sourcePath ?? null,
          itemId(name)
        )
      )
    }
  }

  for (const item of items) {
    const distributionItem = distributionGroups.get(item.name)?.[0]
    if (distributionItem === undefined) {
      findings.push(
        finding(
          "ITEM_DISTRIBUTION_MISSING",
          `Root registry item ${item.name} has no distribution policy entry.`,
          item.manifestPath,
          item.id
        )
      )
      continue
    }

    if (
      !isSafeRegistryRelativePath(distributionItem.sourcePath) ||
      !isSafeRegistryRelativePath(distributionItem.installedPath)
    ) {
      findings.push(
        finding(
          "SOURCE_PATH_TRAVERSAL",
          `${item.name} distribution provenance paths must be safe repository-relative paths.`,
          "distribution.json",
          item.id
        )
      )
      continue
    }

    const provenance = provenanceGroups.get(item.name)?.[0]
    if (
      provenance === undefined ||
      provenance.sourcePath !== distributionItem.sourcePath ||
      provenance.catalogVersion !== inputs.distribution.catalogVersion ||
      provenance.releaseTag !== inputs.distribution.releaseTag ||
      provenance.repository !== inputs.distribution.repository ||
      provenance.license !== inputs.distribution.license ||
      provenance.schemaVersion !== 1
    ) {
      findings.push(
        finding(
          "PROVENANCE_MISMATCH",
          `${item.name} source provenance must exactly match distribution policy.`,
          distributionItem.sourcePath,
          item.id
        )
      )
    }

    const provenanceClaim = claims.find(
      (claim) => claim.itemId === item.id && claim.sourcePath === distributionItem.sourcePath
    )
    if (
      provenanceClaim === undefined ||
      provenanceClaim.targetPath !== distributionItem.installedPath
    ) {
      findings.push(
        finding(
          item.itemKind === "pack" ? "PACK_PROVENANCE_INVALID" : "PROVENANCE_MISMATCH",
          `${item.name} must install its declared provenance at ${distributionItem.installedPath}.`,
          distributionItem.sourcePath,
          item.id
        )
      )
    }
  }
}

export function validateFileClaimCollisions(
  claims: readonly RegistryFileClaim[],
  findings: MutableFinding[]
): void {
  for (const [sourcePath, sourceClaims] of groupBy(claims, (claim) =>
    claim.sourcePath.normalize("NFC")
  )) {
    const owners = new Set(sourceClaims.map((claim) => claim.itemId))
    if (owners.size > 1) {
      findings.push(
        finding(
          "SOURCE_PATH_COLLISION",
          `Source path ${sourcePath} is claimed by multiple registry items.`,
          sourcePath,
          sourceClaims[0]?.itemId ?? null
        )
      )
    }
  }
  for (const [targetPath, targetClaims] of groupBy(claims, (claim) =>
    claim.targetPath.normalize("NFC")
  )) {
    if (targetClaims.length > 1) {
      findings.push(
        finding(
          "TARGET_PATH_COLLISION",
          `Install target ${targetPath} is claimed multiple times.`,
          targetPath,
          targetClaims[0]?.itemId ?? null
        )
      )
    }
  }
  for (const [caseFolded, targetClaims] of groupBy(claims, (claim) =>
    portableCaseFold(claim.targetPath)
  )) {
    const exact = new Set(targetClaims.map((claim) => claim.targetPath.normalize("NFC")))
    if (exact.size > 1) {
      findings.push(
        finding(
          "TARGET_PATH_CASE_COLLISION",
          `Install targets collide under NFC and portable case folding: ${caseFolded}.`,
          [...exact].sort(compareCodeUnits)[0] ?? null,
          targetClaims[0]?.itemId ?? null
        )
      )
    }
  }

  const sorted = [...claims]
    .map((claim) => ({ claim, key: portableCaseFold(claim.targetPath) }))
    .sort(
      (left, right) =>
        compareCodeUnits(left.key, right.key) || compareFileClaims(left.claim, right.claim)
    )
  for (let index = 0; index < sorted.length; index += 1) {
    const leftEntry = sorted[index]
    if (leftEntry === undefined) {
      continue
    }
    const left = leftEntry.claim
    const leftTarget = leftEntry.key
    for (let otherIndex = index + 1; otherIndex < sorted.length; otherIndex += 1) {
      const rightEntry = sorted[otherIndex]
      if (rightEntry === undefined) {
        continue
      }
      const right = rightEntry.claim
      if (rightEntry.key.startsWith(`${leftTarget}/`)) {
        findings.push(
          finding(
            "TARGET_PATH_ANCESTOR_COLLISION",
            `Install target ${left.targetPath} is an ancestor file of ${right.targetPath}.`,
            left.targetPath,
            left.itemId,
            right.itemId
          )
        )
      }
    }
  }
}

function portableCaseFold(value: string): string {
  return value.normalize("NFC").toLowerCase()
}
