import { workspace } from "../../schema/index.js"
import { type WorkspaceInsert, nextFactoryId, slugFromFactoryId } from "../factories/index.js"
import type { EntityRef, TestDatabase } from "./types.js"

export class WorkspaceBuilder {
  private constructor(private readonly value: Partial<WorkspaceInsert>) {}

  static create(overrides: Partial<WorkspaceInsert> = {}): WorkspaceBuilder {
    return new WorkspaceBuilder({
      id: nextFactoryId("workspace"),
      ...overrides,
    })
  }

  with(overrides: Partial<WorkspaceInsert>): WorkspaceBuilder {
    return new WorkspaceBuilder({
      ...this.value,
      ...overrides,
    })
  }

  id(id: string): WorkspaceBuilder {
    return this.with({ id })
  }

  forOrganization(organizationRef: EntityRef): WorkspaceBuilder {
    return this.with({ organizationId: resolveEntityId(organizationRef) })
  }

  name(name: string): WorkspaceBuilder {
    return this.with({ name })
  }

  slug(slug: string): WorkspaceBuilder {
    return this.with({ slug })
  }

  description(description: string | null): WorkspaceBuilder {
    return this.with({ description })
  }

  build(): WorkspaceInsert {
    assertWorkspaceValue(this.value)
    const { id = nextFactoryId("workspace"), slug, ...value } = this.value

    return {
      id,
      slug: slug ?? slugFromFactoryId(id),
      ...value,
    }
  }

  async insert(database: TestDatabase): Promise<WorkspaceInsert> {
    const value = this.build()

    await database.insert(workspace).values(value)

    return value
  }
}

export function workspaceBuilder(overrides: Partial<WorkspaceInsert> = {}): WorkspaceBuilder {
  return WorkspaceBuilder.create(overrides)
}

function resolveEntityId(entity: EntityRef): string {
  return typeof entity === "string" ? entity : entity.id
}

function assertWorkspaceValue(
  value: Partial<WorkspaceInsert>
): asserts value is Pick<WorkspaceInsert, "name" | "organizationId"> &
  Partial<Omit<WorkspaceInsert, "name" | "organizationId">> {
  const missing = [
    value.name !== undefined && value.name.length > 0 ? undefined : "name",
    value.organizationId !== undefined && value.organizationId.length > 0
      ? undefined
      : "organizationId",
  ].filter((key): key is string => Boolean(key))

  if (missing.length > 0) {
    throw new Error(`workspaceBuilder requires ${missing.join(" and ")} before build().`)
  }
}
