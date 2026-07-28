import { parseArgs } from "node:util"

import { Effect } from "effect"

import type { StorageObjectOwner } from "./objects.js"
import type {
  RepairStorageObjectResult,
  StorageRepairService,
  StorageServiceEffect,
} from "./service.js"

export type StorageRepairCommandInput = {
  readonly owner: StorageObjectOwner
  readonly storageObjectId: string
}

export type StorageRepairCommandReport = {
  readonly command: "storage:repair"
  readonly data: {
    readonly deletedAt: string | null
    readonly disposition: RepairStorageObjectResult["disposition"]
    readonly providerDeleteAttempted: boolean
    readonly status: string
    readonly storageObjectId: string
    readonly uploadAttemptedAt: string | null
  }
  readonly ok: true
}

export function parseStorageRepairCommandInput(args: readonly string[]): StorageRepairCommandInput {
  const { values } = parseArgs({
    allowPositionals: false,
    args,
    options: {
      "organization-id": { type: "string" },
      "owner-id": { type: "string" },
      "owner-type": { type: "string" },
      "storage-object-id": { type: "string" },
    },
    strict: true,
  })
  const storageObjectId = requireNonEmptyOption(values["storage-object-id"], "storage-object-id")
  const ownerType = requireNonEmptyOption(values["owner-type"], "owner-type")
  const ownerId = optionalNonEmptyOption(values["owner-id"], "owner-id")
  const organizationId = optionalNonEmptyOption(values["organization-id"], "organization-id")

  switch (ownerType) {
    case "organization": {
      const resolvedOwnerId = ownerId ?? organizationId

      if (resolvedOwnerId === undefined || resolvedOwnerId.length === 0) {
        throw new Error("Organization repair requires --owner-id or --organization-id.")
      }

      if (
        organizationId !== undefined &&
        organizationId.length > 0 &&
        organizationId !== resolvedOwnerId
      ) {
        throw new Error("Organization owner and organization ids must match.")
      }

      return {
        owner: {
          organizationId: resolvedOwnerId,
          type: "organization",
        },
        storageObjectId,
      }
    }
    case "user": {
      if (ownerId === undefined || ownerId.length === 0) {
        throw new Error("User repair requires --owner-id.")
      }

      return {
        owner: {
          organizationId,
          type: "user",
          userId: ownerId,
        },
        storageObjectId,
      }
    }
    case "system":
      if (ownerId !== undefined && ownerId.length > 0 && ownerId !== "system") {
        throw new Error("System repair accepts only --owner-id system.")
      }

      return {
        owner: {
          organizationId,
          type: "system",
        },
        storageObjectId,
      }
    default:
      throw new Error("--owner-type must be organization, user, or system.")
  }
}

export function runStorageRepairCommandEffect(
  service: Pick<StorageRepairService, "repairStorageObjectEffect">,
  input: StorageRepairCommandInput
): StorageServiceEffect<StorageRepairCommandReport> {
  return service.repairStorageObjectEffect(input).pipe(
    Effect.map((result) => ({
      command: "storage:repair" as const,
      data: {
        deletedAt: result.storageObject.deletedAt?.toISOString() ?? null,
        disposition: result.disposition,
        providerDeleteAttempted: result.providerDeleteAttempted,
        status: result.storageObject.status,
        storageObjectId: result.storageObject.id,
        uploadAttemptedAt: result.storageObject.uploadAttemptedAt?.toISOString() ?? null,
      },
      ok: true as const,
    }))
  )
}

function requireNonEmptyOption(value: string | undefined, name: string): string {
  const normalized = optionalNonEmptyOption(value, name)

  if (normalized === undefined || normalized.length === 0) {
    throw new Error(`Missing required --${name}.`)
  }

  return normalized
}

function optionalNonEmptyOption(value: string | undefined, name: string): string | undefined {
  if (value === undefined) {
    return undefined
  }

  const normalized = value.trim()

  if (!normalized) {
    throw new Error(`--${name} must not be empty.`)
  }

  return normalized
}
