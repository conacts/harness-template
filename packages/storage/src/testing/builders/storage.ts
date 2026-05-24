import type {
  StorageObjectOwnerType,
  StorageObjectPurpose,
  StorageObjectStatus,
  StorageObjectVisibility,
} from "../../objects.js"
import type { CreateStorageObjectRecordInput } from "../../repository.js"
import { buildCreateStorageObjectRecordInput } from "../factories/index.js"

export class StorageObjectRecordInputBuilder {
  private constructor(private readonly value: Partial<CreateStorageObjectRecordInput>) {}

  static create(
    overrides: Partial<CreateStorageObjectRecordInput> = {}
  ): StorageObjectRecordInputBuilder {
    return new StorageObjectRecordInputBuilder(overrides)
  }

  with(overrides: Partial<CreateStorageObjectRecordInput>): StorageObjectRecordInputBuilder {
    return new StorageObjectRecordInputBuilder({
      ...this.value,
      ...overrides,
    })
  }

  id(id: string): StorageObjectRecordInputBuilder {
    return this.with({ id })
  }

  forOrganization(organizationId: string): StorageObjectRecordInputBuilder {
    return this.with({
      organizationId,
      ownerId: organizationId,
      ownerType: "organization",
    })
  }

  forUser(userId: string, organizationId?: string | null): StorageObjectRecordInputBuilder {
    return this.with({
      organizationId,
      ownerId: userId,
      ownerType: "user",
    })
  }

  owner(input: {
    readonly organizationId?: string | null
    readonly ownerId: string
    readonly ownerType: StorageObjectOwnerType
  }): StorageObjectRecordInputBuilder {
    return this.with(input)
  }

  file(input: {
    readonly byteSize: number
    readonly contentType: string
    readonly originalFilename?: string | null
  }): StorageObjectRecordInputBuilder {
    return this.with(input)
  }

  objectKey(objectKey: string): StorageObjectRecordInputBuilder {
    return this.with({ objectKey })
  }

  purpose(purpose: StorageObjectPurpose): StorageObjectRecordInputBuilder {
    return this.with({ purpose })
  }

  status(status: StorageObjectStatus): StorageObjectRecordInputBuilder {
    return this.with({ status })
  }

  visibility(visibility: StorageObjectVisibility): StorageObjectRecordInputBuilder {
    return this.with({ visibility })
  }

  build(): CreateStorageObjectRecordInput {
    return buildCreateStorageObjectRecordInput(this.value)
  }
}

export function storageObjectRecordInputBuilder(
  overrides: Partial<CreateStorageObjectRecordInput> = {}
): StorageObjectRecordInputBuilder {
  return StorageObjectRecordInputBuilder.create(overrides)
}
