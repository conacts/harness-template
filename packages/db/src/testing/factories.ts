import { type InferInsertModel } from "drizzle-orm"

import { member, organization, user } from "../schema/index.js"

export type MemberInsert = InferInsertModel<typeof member>
export type OrganizationInsert = InferInsertModel<typeof organization>
export type UserInsert = InferInsertModel<typeof user>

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
    id,
    email: `${id}@example.test`,
    emailVerified: false,
    name: `Test User ${id}`,
    ...overrides,
  }
}

export function buildOrganization(
  overrides: Partial<OrganizationInsert> = {}
): OrganizationInsert {
  const id = nextFactoryId("organization")

  return {
    id,
    name: `Test Organization ${id}`,
    slug: id,
    ...overrides,
  }
}

export function buildMember(
  input: Pick<MemberInsert, "organizationId" | "userId"> &
    Partial<Omit<MemberInsert, "organizationId" | "userId">>
): MemberInsert {
  const { organizationId, userId, ...overrides } = input

  return {
    id: nextFactoryId("member"),
    organizationId,
    role: "member",
    userId,
    ...overrides,
  }
}
