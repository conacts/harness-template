import { user } from "../../schema/index.js"
import { type UserInsert, buildUser } from "../factories/index.js"
import type { TestDatabase } from "./types.js"

export class UserBuilder {
  private constructor(private readonly value: UserInsert) {}

  static create(overrides: Partial<UserInsert> = {}): UserBuilder {
    return new UserBuilder(buildUser(overrides))
  }

  with(overrides: Partial<UserInsert>): UserBuilder {
    return new UserBuilder({
      ...this.value,
      ...overrides,
    })
  }

  id(id: string): UserBuilder {
    return this.with({ id })
  }

  email(email: string): UserBuilder {
    return this.with({ email })
  }

  name(name: string): UserBuilder {
    return this.with({ name })
  }

  emailVerified(value = true): UserBuilder {
    return this.with({ emailVerified: value })
  }

  role(role: string): UserBuilder {
    return this.with({ role })
  }

  admin(): UserBuilder {
    return this.role("admin")
  }

  build(): UserInsert {
    return { ...this.value }
  }

  async insert(database: TestDatabase): Promise<UserInsert> {
    const value = this.build()

    await database.insert(user).values(value)

    return value
  }
}

export function userBuilder(overrides: Partial<UserInsert> = {}): UserBuilder {
  return UserBuilder.create(overrides)
}
