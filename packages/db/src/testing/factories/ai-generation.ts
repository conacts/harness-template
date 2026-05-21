import type { AiGenerationInsert } from "../../schema/index.js"
import { nextFactoryId } from "./ids.js"

export type { AiGenerationInsert } from "../../schema/index.js"

export function buildAiGeneration(
  input: Pick<AiGenerationInsert, "organizationId"> &
    Partial<Omit<AiGenerationInsert, "organizationId">>
): AiGenerationInsert {
  const { organizationId, ...overrides } = input

  return {
    id: nextFactoryId("ai_gen"),
    mode: "fake",
    model: "fake-model",
    modelProfile: "default",
    operationKind: "generate_text",
    organizationId,
    provider: "fake",
    status: "pending",
    ...overrides,
  }
}
