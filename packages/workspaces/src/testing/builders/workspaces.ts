import type { CreateWorkspaceRecordInput } from "../../repository.js"
import { buildCreateWorkspaceRecordInput } from "../factories/index.js"

export class WorkspaceRecordInputBuilder {
  private constructor(private readonly value: Partial<CreateWorkspaceRecordInput>) {}

  static create(overrides: Partial<CreateWorkspaceRecordInput> = {}): WorkspaceRecordInputBuilder {
    return new WorkspaceRecordInputBuilder(buildCreateWorkspaceRecordInput(overrides))
  }

  with(overrides: Partial<CreateWorkspaceRecordInput>): WorkspaceRecordInputBuilder {
    return new WorkspaceRecordInputBuilder({
      ...this.value,
      ...overrides,
    })
  }

  id(id: string): WorkspaceRecordInputBuilder {
    return this.with({ id })
  }

  forOrganization(organizationId: string): WorkspaceRecordInputBuilder {
    return this.with({ organizationId })
  }

  name(name: string): WorkspaceRecordInputBuilder {
    return this.with({ name })
  }

  slug(slug: string): WorkspaceRecordInputBuilder {
    return this.with({ slug })
  }

  description(description: string | null): WorkspaceRecordInputBuilder {
    return this.with({ description })
  }

  build(): CreateWorkspaceRecordInput {
    return buildCreateWorkspaceRecordInput(this.value)
  }
}

export function workspaceRecordInputBuilder(
  overrides: Partial<CreateWorkspaceRecordInput> = {}
): WorkspaceRecordInputBuilder {
  return WorkspaceRecordInputBuilder.create(overrides)
}
