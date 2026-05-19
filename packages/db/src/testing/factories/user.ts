import type { UserInsert } from "../../schema/index.js"
import { nextFactoryId } from "./ids.js"

export type { UserInsert } from "../../schema/index.js"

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
