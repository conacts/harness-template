import { type InferInsertModel } from "drizzle-orm"

import { memberships, organizations, users } from "../schema/index.js"

export type MembershipInsert = InferInsertModel<typeof memberships>
export type OrganizationInsert = InferInsertModel<typeof organizations>
export type UserInsert = InferInsertModel<typeof users>

let factorySequence = 0

export function nextFactoryId(prefix: string): string {
  factorySequence += 1

  return `${prefix}-${String(factorySequence).padStart(4, "0")}`
}

export function resetFactorySequence(): void {
  factorySequence = 0
}

export function buildUser(overrides: Partial<UserInsert> = {}): UserInsert {
  const id = nextFactoryId("user")

  return {
    email: `${id}@example.test`,
    name: `Test User ${id}`,
    ...overrides,
  }
}

export function buildOrganization(
  overrides: Partial<OrganizationInsert> = {}
): OrganizationInsert {
  const slug = nextFactoryId("organization")

  return {
    name: `Test Organization ${slug}`,
    slug,
    ...overrides,
  }
}

export function buildMembership(
  input: Pick<MembershipInsert, "organizationId" | "userId"> &
    Partial<Omit<MembershipInsert, "organizationId" | "userId">>
): MembershipInsert {
  const { organizationId, userId, ...overrides } = input

  return {
    organizationId,
    role: "member",
    userId,
    ...overrides,
  }
}
