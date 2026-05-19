import type { db as databaseClient } from "../../client.js"
import { member } from "../../schema/index.js"
import { type MemberInsert, nextFactoryId } from "../factories/index.js"

type TestDatabase = typeof databaseClient
type EntityRef = string | { id: string }

export class MemberBuilder {
  private constructor(private readonly value: Partial<MemberInsert>) {}

  static create(overrides: Partial<MemberInsert> = {}): MemberBuilder {
    return new MemberBuilder({
      id: nextFactoryId("member"),
      role: "member",
      ...overrides,
    })
  }

  with(overrides: Partial<MemberInsert>): MemberBuilder {
    return new MemberBuilder({
      ...this.value,
      ...overrides,
    })
  }

  id(id: string): MemberBuilder {
    return this.with({ id })
  }

  forUser(userRef: EntityRef): MemberBuilder {
    return this.with({ userId: resolveEntityId(userRef) })
  }

  forOrganization(organizationRef: EntityRef): MemberBuilder {
    return this.with({ organizationId: resolveEntityId(organizationRef) })
  }

  role(role: string): MemberBuilder {
    return this.with({ role })
  }

  admin(): MemberBuilder {
    return this.role("admin")
  }

  owner(): MemberBuilder {
    return this.role("owner")
  }

  build(): MemberInsert {
    assertMemberValue(this.value)
    const {
      id = nextFactoryId("member"),
      role = "member",
      ...value
    } = this.value

    return {
      id,
      role,
      ...value,
    }
  }

  async insert(database: TestDatabase): Promise<MemberInsert> {
    const value = this.build()

    await database.insert(member).values(value)

    return value
  }
}

export function memberBuilder(
  overrides: Partial<MemberInsert> = {}
): MemberBuilder {
  return MemberBuilder.create(overrides)
}

function resolveEntityId(entity: EntityRef): string {
  return typeof entity === "string" ? entity : entity.id
}

function assertMemberValue(
  value: Partial<MemberInsert>
): asserts value is Pick<MemberInsert, "organizationId" | "userId"> &
  Partial<Omit<MemberInsert, "organizationId" | "userId">> {
  const missing = [
    value.organizationId ? undefined : "organizationId",
    value.userId ? undefined : "userId",
  ].filter((key): key is string => Boolean(key))

  if (missing.length > 0) {
    throw new Error(
      `memberBuilder requires ${missing.join(" and ")} before build().`
    )
  }
}
