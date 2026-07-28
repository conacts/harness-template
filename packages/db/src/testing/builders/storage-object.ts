import { storageObject } from "../../schema/index.js"
import { type StorageObjectInsert, buildStorageObject } from "../factories/index.js"
import type { EntityRef, TestDatabase } from "./types.js"

export class StorageObjectBuilder {
  private constructor(private readonly value: Partial<StorageObjectInsert>) {}

  static create(overrides: Partial<StorageObjectInsert> = {}): StorageObjectBuilder {
    return new StorageObjectBuilder({
      ...overrides,
    })
  }

  with(overrides: Partial<StorageObjectInsert>): StorageObjectBuilder {
    return new StorageObjectBuilder({
      ...this.value,
      ...overrides,
    })
  }

  id(id: string): StorageObjectBuilder {
    return this.with({ id })
  }

  forOrganization(organizationRef: EntityRef): StorageObjectBuilder {
    const organizationId = resolveEntityId(organizationRef)

    return this.with({
      organizationId,
      ownerId: organizationId,
      ownerType: "organization",
    })
  }

  forUser(userRef: EntityRef): StorageObjectBuilder {
    return this.with({
      ownerId: resolveEntityId(userRef),
      ownerType: "user",
    })
  }

  createdBy(userRef: EntityRef): StorageObjectBuilder {
    return this.with({
      createdByUserId: resolveEntityId(userRef),
    })
  }

  key(objectKey: string): StorageObjectBuilder {
    return this.with({ objectKey })
  }

  file(input: {
    readonly byteSize: number
    readonly contentType: string
    readonly originalFilename?: string
  }): StorageObjectBuilder {
    return this.with(input)
  }

  purpose(purpose: string): StorageObjectBuilder {
    return this.with({ purpose })
  }

  status(status: NonNullable<StorageObjectInsert["status"]>): StorageObjectBuilder {
    return this.with({ status })
  }

  build(): StorageObjectInsert {
    assertStorageObjectValue(this.value)

    return buildStorageObject(this.value)
  }

  async insert(database: TestDatabase): Promise<StorageObjectInsert> {
    const value = this.build()

    await database.insert(storageObject).values(value)

    return value
  }
}

export function storageObjectBuilder(
  overrides: Partial<StorageObjectInsert> = {}
): StorageObjectBuilder {
  return StorageObjectBuilder.create(overrides)
}

function resolveEntityId(entity: EntityRef): string {
  return typeof entity === "string" ? entity : entity.id
}

function assertStorageObjectValue(
  value: Partial<StorageObjectInsert>
): asserts value is Pick<StorageObjectInsert, "contentType" | "ownerId" | "ownerType" | "purpose"> &
  Partial<Omit<StorageObjectInsert, "contentType" | "ownerId" | "ownerType" | "purpose">> {
  const missing = [
    value.contentType !== undefined && value.contentType.length > 0 ? undefined : "contentType",
    value.ownerId !== undefined && value.ownerId.length > 0 ? undefined : "ownerId",
    value.ownerType !== undefined && value.ownerType.length > 0 ? undefined : "ownerType",
    value.purpose !== undefined && value.purpose.length > 0 ? undefined : "purpose",
  ].filter((key): key is string => Boolean(key))

  if (missing.length > 0) {
    throw new Error(`storageObjectBuilder requires ${missing.join(", ")} before build().`)
  }
}
