import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { AiGenerationNotFoundError, AiRepositoryError } from "./errors.js"
import { createAiGenerationReader } from "./generation-reader.js"
import { createMemoryAiGenerationRepository } from "./testing/index.js"

describe("createAiGenerationReader", () => {
  it.effect("accepts only the exact organization and nullable workspace scope", () =>
    Effect.gen(function* () {
      const repository = createMemoryAiGenerationRepository()
      yield* repository.createGenerationEffect({
        id: "aigen_workspace_1",
        mode: "fake",
        model: "fake-model",
        modelProfile: "default",
        operationKind: "generate_text",
        organizationId: "org_1",
        provider: "fake",
        workspaceId: "workspace_1",
      })
      yield* repository.createGenerationEffect({
        id: "aigen_org_1",
        mode: "fake",
        model: "fake-model",
        modelProfile: "default",
        operationKind: "generate_text",
        organizationId: "org_1",
        provider: "fake",
        workspaceId: null,
      })
      const reader = createAiGenerationReader({ getRepository: () => repository })

      yield* reader.validateGenerationScopeEffect({
        generationId: "aigen_workspace_1",
        organizationId: "org_1",
        workspaceId: "workspace_1",
      })
      yield* reader.validateGenerationScopeEffect({
        generationId: "aigen_org_1",
        organizationId: "org_1",
        workspaceId: null,
      })

      for (const input of [
        {
          generationId: "aigen_missing",
          organizationId: "org_1",
          workspaceId: "workspace_1",
        },
        {
          generationId: "aigen_workspace_1",
          organizationId: "other_org",
          workspaceId: "workspace_1",
        },
        {
          generationId: "aigen_workspace_1",
          organizationId: "org_1",
          workspaceId: "workspace_2",
        },
        {
          generationId: "aigen_workspace_1",
          organizationId: "org_1",
          workspaceId: null,
        },
        {
          generationId: "aigen_org_1",
          organizationId: "org_1",
          workspaceId: "workspace_1",
        },
      ] as const) {
        const error = yield* Effect.flip(reader.validateGenerationScopeEffect(input))

        assert.instanceOf(error, AiGenerationNotFoundError)
        assert.strictEqual(error.generationId, input.generationId)
      }
    })
  )

  it.effect("preserves typed repository resolution failures", () =>
    Effect.gen(function* () {
      const reader = createAiGenerationReader({
        getRepository: () => {
          throw new Error("repository unavailable")
        },
      })
      const error = yield* Effect.flip(
        reader.validateGenerationScopeEffect({
          generationId: "aigen_1",
          organizationId: "org_1",
          workspaceId: null,
        })
      )

      assert.instanceOf(error, AiRepositoryError)
      assert.strictEqual(error.operation, "resolveAiGenerationReaderRepository")
    })
  )
})
