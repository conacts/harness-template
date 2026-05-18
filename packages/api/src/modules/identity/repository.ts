import { memberships, organizations, users } from "@repo/db/schema"
import { asc, eq } from "drizzle-orm"
import type { db as defaultDatabase } from "@repo/db/client"

import type {
  CreateMembershipBody,
  CreateOrganizationBody,
  CreateUserBody,
  UpdateMembershipBody,
  UpdateOrganizationBody,
  UpdateUserBody,
} from "./schemas.js"

export type UserRecord = typeof users.$inferSelect
export type OrganizationRecord = typeof organizations.$inferSelect
export type MembershipRecord = typeof memberships.$inferSelect

export type IdentityRepository = {
  createMembership(input: CreateMembershipBody): Promise<MembershipRecord>
  createOrganization(input: CreateOrganizationBody): Promise<OrganizationRecord>
  createUser(input: CreateUserBody): Promise<UserRecord>
  deleteMembership(id: string): Promise<MembershipRecord | null>
  deleteOrganization(id: string): Promise<OrganizationRecord | null>
  deleteUser(id: string): Promise<UserRecord | null>
  getMembership(id: string): Promise<MembershipRecord | null>
  getOrganization(id: string): Promise<OrganizationRecord | null>
  getUser(id: string): Promise<UserRecord | null>
  listMemberships(): Promise<MembershipRecord[]>
  listOrganizations(): Promise<OrganizationRecord[]>
  listUsers(): Promise<UserRecord[]>
  updateMembership(
    id: string,
    input: UpdateMembershipBody
  ): Promise<MembershipRecord | null>
  updateOrganization(
    id: string,
    input: UpdateOrganizationBody
  ): Promise<OrganizationRecord | null>
  updateUser(id: string, input: UpdateUserBody): Promise<UserRecord | null>
}

type Database = typeof defaultDatabase

let defaultDatabasePromise: Promise<Database> | null = null

export function createIdentityRepository(
  database?: Database
): IdentityRepository {
  const getDatabase = async () => database ?? getDefaultDatabase()

  return {
    async createMembership(input) {
      const database = await getDatabase()
      const [membership] = await database
        .insert(memberships)
        .values(input)
        .returning()

      return expectReturned(membership, "membership")
    },

    async createOrganization(input) {
      const database = await getDatabase()
      const [organization] = await database
        .insert(organizations)
        .values(input)
        .returning()

      return expectReturned(organization, "organization")
    },

    async createUser(input) {
      const database = await getDatabase()
      const [user] = await database.insert(users).values(input).returning()

      return expectReturned(user, "user")
    },

    async deleteMembership(id) {
      const database = await getDatabase()
      const [membership] = await database
        .delete(memberships)
        .where(eq(memberships.id, id))
        .returning()

      return membership ?? null
    },

    async deleteOrganization(id) {
      const database = await getDatabase()
      const [organization] = await database
        .delete(organizations)
        .where(eq(organizations.id, id))
        .returning()

      return organization ?? null
    },

    async deleteUser(id) {
      const database = await getDatabase()
      const [user] = await database
        .delete(users)
        .where(eq(users.id, id))
        .returning()

      return user ?? null
    },

    async getMembership(id) {
      const database = await getDatabase()
      const [membership] = await database
        .select()
        .from(memberships)
        .where(eq(memberships.id, id))
        .limit(1)

      return membership ?? null
    },

    async getOrganization(id) {
      const database = await getDatabase()
      const [organization] = await database
        .select()
        .from(organizations)
        .where(eq(organizations.id, id))
        .limit(1)

      return organization ?? null
    },

    async getUser(id) {
      const database = await getDatabase()
      const [user] = await database
        .select()
        .from(users)
        .where(eq(users.id, id))
        .limit(1)

      return user ?? null
    },

    async listMemberships() {
      const database = await getDatabase()

      return database.select().from(memberships).orderBy(asc(memberships.id))
    },

    async listOrganizations() {
      const database = await getDatabase()

      return database
        .select()
        .from(organizations)
        .orderBy(asc(organizations.name))
    },

    async listUsers() {
      const database = await getDatabase()

      return database.select().from(users).orderBy(asc(users.email))
    },

    async updateMembership(id, input) {
      const database = await getDatabase()
      const [membership] = await database
        .update(memberships)
        .set({
          ...input,
          updatedAt: new Date(),
        })
        .where(eq(memberships.id, id))
        .returning()

      return membership ?? null
    },

    async updateOrganization(id, input) {
      const database = await getDatabase()
      const [organization] = await database
        .update(organizations)
        .set({
          ...input,
          updatedAt: new Date(),
        })
        .where(eq(organizations.id, id))
        .returning()

      return organization ?? null
    },

    async updateUser(id, input) {
      const database = await getDatabase()
      const [user] = await database
        .update(users)
        .set({
          ...input,
          updatedAt: new Date(),
        })
        .where(eq(users.id, id))
        .returning()

      return user ?? null
    },
  }
}

async function getDefaultDatabase(): Promise<Database> {
  defaultDatabasePromise ??= import("@repo/db/client").then((mod) => mod.db)

  return defaultDatabasePromise
}

function expectReturned<T>(record: T | undefined, label: string): T {
  if (!record) {
    throw new Error(`Expected database to return ${label}.`)
  }

  return record
}
