import type { db as databaseClient } from "../../client.js"
import { project } from "../../schema/index.js"
import { type ProjectInsert, nextFactoryId, slugFromFactoryId } from "../factories/index.js"

type TestDatabase = typeof databaseClient
type EntityRef = string | { id: string }

export class ProjectBuilder {
  private constructor(private readonly value: Partial<ProjectInsert>) {}

  static create(overrides: Partial<ProjectInsert> = {}): ProjectBuilder {
    return new ProjectBuilder({
      id: nextFactoryId("project"),
      ...overrides,
    })
  }

  with(overrides: Partial<ProjectInsert>): ProjectBuilder {
    return new ProjectBuilder({
      ...this.value,
      ...overrides,
    })
  }

  id(id: string): ProjectBuilder {
    return this.with({ id })
  }

  forOrganization(organizationRef: EntityRef): ProjectBuilder {
    return this.with({ organizationId: resolveEntityId(organizationRef) })
  }

  name(name: string): ProjectBuilder {
    return this.with({ name })
  }

  slug(slug: string): ProjectBuilder {
    return this.with({ slug })
  }

  description(description: string | null): ProjectBuilder {
    return this.with({ description })
  }

  build(): ProjectInsert {
    assertProjectValue(this.value)
    const { id = nextFactoryId("project"), slug, ...value } = this.value

    return {
      id,
      slug: slug ?? slugFromFactoryId(id),
      ...value,
    }
  }

  async insert(database: TestDatabase): Promise<ProjectInsert> {
    const value = this.build()

    await database.insert(project).values(value)

    return value
  }
}

export function projectBuilder(overrides: Partial<ProjectInsert> = {}): ProjectBuilder {
  return ProjectBuilder.create(overrides)
}

function resolveEntityId(entity: EntityRef): string {
  return typeof entity === "string" ? entity : entity.id
}

function assertProjectValue(
  value: Partial<ProjectInsert>
): asserts value is Pick<ProjectInsert, "name" | "organizationId"> &
  Partial<Omit<ProjectInsert, "name" | "organizationId">> {
  const missing = [
    value.name ? undefined : "name",
    value.organizationId ? undefined : "organizationId",
  ].filter((key): key is string => Boolean(key))

  if (missing.length > 0) {
    throw new Error(`projectBuilder requires ${missing.join(" and ")} before build().`)
  }
}
