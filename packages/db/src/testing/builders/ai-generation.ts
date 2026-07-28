import { aiGeneration } from "../../schema/index.js"
import { type AiGenerationInsert, buildAiGeneration } from "../factories/index.js"
import type { EntityRef, TestDatabase } from "./types.js"

const completedAt = new Date("2026-01-01T00:00:00.000Z")
const failedAt = new Date("2026-01-01T00:00:00.000Z")

export class AiGenerationBuilder {
  private constructor(private readonly value: Partial<AiGenerationInsert>) {}

  static create(overrides: Partial<AiGenerationInsert> = {}): AiGenerationBuilder {
    return new AiGenerationBuilder({
      ...overrides,
    })
  }

  with(overrides: Partial<AiGenerationInsert>): AiGenerationBuilder {
    return new AiGenerationBuilder({
      ...this.value,
      ...overrides,
    })
  }

  id(id: string): AiGenerationBuilder {
    return this.with({ id })
  }

  forOrganization(organizationRef: EntityRef): AiGenerationBuilder {
    return this.with({ organizationId: resolveEntityId(organizationRef) })
  }

  forWorkspace(workspaceRef: EntityRef): AiGenerationBuilder {
    return this.with({ workspaceId: resolveEntityId(workspaceRef) })
  }

  createdBy(userRef: EntityRef): AiGenerationBuilder {
    return this.with({ createdByUserId: resolveEntityId(userRef) })
  }

  generateObject(): AiGenerationBuilder {
    return this.with({ operationKind: "generate_object" })
  }

  model(input: {
    readonly model: string
    readonly profile?: string
    readonly provider: string
  }): AiGenerationBuilder {
    return this.with({
      model: input.model,
      ...(input.profile !== undefined && input.profile.length > 0
        ? { modelProfile: input.profile }
        : {}),
      provider: input.provider,
    })
  }

  recorded(): AiGenerationBuilder {
    return this.with({ mode: "recorded" })
  }

  live(): AiGenerationBuilder {
    return this.with({ mode: "live" })
  }

  completed(
    input: {
      readonly inputTokens?: number
      readonly outputTokens?: number
      readonly outputHash?: string
    } = {}
  ): AiGenerationBuilder {
    return this.with({
      completedAt,
      ...(input.inputTokens === undefined ? {} : { inputTokens: input.inputTokens }),
      ...(input.outputHash !== undefined && input.outputHash.length > 0
        ? { outputHash: input.outputHash }
        : {}),
      ...(input.outputTokens === undefined ? {} : { outputTokens: input.outputTokens }),
      status: "completed",
      ...(input.inputTokens === undefined && input.outputTokens === undefined
        ? {}
        : { totalTokens: (input.inputTokens ?? 0) + (input.outputTokens ?? 0) }),
    })
  }

  failed(errorMessage = "AI generation failed."): AiGenerationBuilder {
    return this.with({
      errorMessage,
      failedAt,
      status: "failed",
    })
  }

  build(): AiGenerationInsert {
    assertAiGenerationValue(this.value)

    return buildAiGeneration(this.value)
  }

  async insert(database: TestDatabase): Promise<AiGenerationInsert> {
    const value = this.build()

    await database.insert(aiGeneration).values(value)

    return value
  }
}

export function aiGenerationBuilder(
  overrides: Partial<AiGenerationInsert> = {}
): AiGenerationBuilder {
  return AiGenerationBuilder.create(overrides)
}

function resolveEntityId(entity: EntityRef): string {
  return typeof entity === "string" ? entity : entity.id
}

function assertAiGenerationValue(
  value: Partial<AiGenerationInsert>
): asserts value is Pick<AiGenerationInsert, "organizationId"> &
  Partial<Omit<AiGenerationInsert, "organizationId">> {
  if (value.organizationId === undefined || value.organizationId.length === 0) {
    throw new Error("aiGenerationBuilder requires organizationId before build().")
  }
}
