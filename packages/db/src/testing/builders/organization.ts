import type { db as databaseClient } from "../../client.js"
import { organization } from "../../schema/index.js"
import {
  type OrganizationInsert,
  buildOrganization,
} from "../factories/index.js"

type TestDatabase = typeof databaseClient

export class OrganizationBuilder {
  private constructor(private readonly value: OrganizationInsert) {}

  static create(
    overrides: Partial<OrganizationInsert> = {}
  ): OrganizationBuilder {
    return new OrganizationBuilder(buildOrganization(overrides))
  }

  with(overrides: Partial<OrganizationInsert>): OrganizationBuilder {
    return new OrganizationBuilder({
      ...this.value,
      ...overrides,
    })
  }

  id(id: string): OrganizationBuilder {
    return this.with({ id })
  }

  name(name: string): OrganizationBuilder {
    return this.with({ name })
  }

  slug(slug: string): OrganizationBuilder {
    return this.with({ slug })
  }

  build(): OrganizationInsert {
    return { ...this.value }
  }

  async insert(database: TestDatabase): Promise<OrganizationInsert> {
    const value = this.build()

    await database.insert(organization).values(value)

    return value
  }
}

export function organizationBuilder(
  overrides: Partial<OrganizationInsert> = {}
): OrganizationBuilder {
  return OrganizationBuilder.create(overrides)
}
