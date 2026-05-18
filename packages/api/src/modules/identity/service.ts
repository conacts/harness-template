import { ApiError } from "../../errors.js"

import {
  createIdentityRepository,
  type IdentityRepository,
  type MembershipRecord,
  type OrganizationRecord,
  type UserRecord,
} from "./repository.js"
import type {
  CreateMembershipBody,
  CreateOrganizationBody,
  CreateUserBody,
  IdentityMembership,
  IdentityOrganization,
  IdentityUser,
  UpdateMembershipBody,
  UpdateOrganizationBody,
  UpdateUserBody,
} from "./schemas.js"

export type IdentityService = {
  createMembership(input: CreateMembershipBody): Promise<IdentityMembership>
  createOrganization(
    input: CreateOrganizationBody
  ): Promise<IdentityOrganization>
  createUser(input: CreateUserBody): Promise<IdentityUser>
  deleteMembership(id: string): Promise<void>
  deleteOrganization(id: string): Promise<void>
  deleteUser(id: string): Promise<void>
  getMembership(id: string): Promise<IdentityMembership>
  getOrganization(id: string): Promise<IdentityOrganization>
  getUser(id: string): Promise<IdentityUser>
  listMemberships(): Promise<IdentityMembership[]>
  listOrganizations(): Promise<IdentityOrganization[]>
  listUsers(): Promise<IdentityUser[]>
  updateMembership(
    id: string,
    input: UpdateMembershipBody
  ): Promise<IdentityMembership>
  updateOrganization(
    id: string,
    input: UpdateOrganizationBody
  ): Promise<IdentityOrganization>
  updateUser(id: string, input: UpdateUserBody): Promise<IdentityUser>
}

export function createIdentityService(
  repository: IdentityRepository = createIdentityRepository()
): IdentityService {
  return {
    async createMembership(input) {
      try {
        return serializeMembership(await repository.createMembership(input))
      } catch (error) {
        throw mapMembershipCreateError(error)
      }
    },

    async createOrganization(input) {
      try {
        return serializeOrganization(await repository.createOrganization(input))
      } catch (error) {
        throw mapUniqueError(
          error,
          "Organization slug already exists.",
          "Failed to create organization."
        )
      }
    },

    async createUser(input) {
      try {
        return serializeUser(await repository.createUser(input))
      } catch (error) {
        throw mapUniqueError(
          error,
          "User email already exists.",
          "Failed to create user."
        )
      }
    },

    async deleteMembership(id) {
      const membership = await repository.deleteMembership(id)

      if (!membership) {
        throw new ApiError(404, "Membership not found.")
      }
    },

    async deleteOrganization(id) {
      const organization = await repository.deleteOrganization(id)

      if (!organization) {
        throw new ApiError(404, "Organization not found.")
      }
    },

    async deleteUser(id) {
      const user = await repository.deleteUser(id)

      if (!user) {
        throw new ApiError(404, "User not found.")
      }
    },

    async getMembership(id) {
      return serializeMembership(
        ensureFound(await repository.getMembership(id), "Membership")
      )
    },

    async getOrganization(id) {
      return serializeOrganization(
        ensureFound(await repository.getOrganization(id), "Organization")
      )
    },

    async getUser(id) {
      return serializeUser(ensureFound(await repository.getUser(id), "User"))
    },

    async listMemberships() {
      return (await repository.listMemberships()).map(serializeMembership)
    },

    async listOrganizations() {
      return (await repository.listOrganizations()).map(serializeOrganization)
    },

    async listUsers() {
      return (await repository.listUsers()).map(serializeUser)
    },

    async updateMembership(id, input) {
      return serializeMembership(
        ensureFound(await repository.updateMembership(id, input), "Membership")
      )
    },

    async updateOrganization(id, input) {
      try {
        return serializeOrganization(
          ensureFound(
            await repository.updateOrganization(id, input),
            "Organization"
          )
        )
      } catch (error) {
        throw mapUniqueError(
          error,
          "Organization slug already exists.",
          "Failed to update organization."
        )
      }
    },

    async updateUser(id, input) {
      try {
        return serializeUser(
          ensureFound(await repository.updateUser(id, input), "User")
        )
      } catch (error) {
        throw mapUniqueError(
          error,
          "User email already exists.",
          "Failed to update user."
        )
      }
    },
  }
}

function ensureFound<T>(record: T | null, label: string): T {
  if (!record) {
    throw new ApiError(404, `${label} not found.`)
  }

  return record
}

function serializeMembership(record: MembershipRecord): IdentityMembership {
  return {
    createdAt: record.createdAt.toISOString(),
    id: record.id,
    organizationId: record.organizationId,
    role: record.role,
    updatedAt: record.updatedAt.toISOString(),
    userId: record.userId,
  }
}

function serializeOrganization(
  record: OrganizationRecord
): IdentityOrganization {
  return {
    createdAt: record.createdAt.toISOString(),
    id: record.id,
    name: record.name,
    slug: record.slug,
    updatedAt: record.updatedAt.toISOString(),
  }
}

function serializeUser(record: UserRecord): IdentityUser {
  return {
    createdAt: record.createdAt.toISOString(),
    email: record.email,
    id: record.id,
    name: record.name,
    updatedAt: record.updatedAt.toISOString(),
  }
}

function getDatabaseErrorCode(error: unknown): string | null {
  if (
    typeof error === "object" &&
    error &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    return error.code
  }

  return null
}

function mapMembershipCreateError(error: unknown): never {
  const code = getDatabaseErrorCode(error)

  if (code === "23505") {
    throw new ApiError(409, "Membership already exists.")
  }

  if (code === "23503") {
    throw new ApiError(400, "Referenced user or organization does not exist.")
  }

  throw new ApiError(500, "Failed to create membership.")
}

function mapUniqueError(
  error: unknown,
  uniqueMessage: string,
  fallbackMessage: string
): never {
  if (error instanceof ApiError) {
    throw error
  }

  if (getDatabaseErrorCode(error) === "23505") {
    throw new ApiError(409, uniqueMessage)
  }

  throw new ApiError(500, fallbackMessage)
}
