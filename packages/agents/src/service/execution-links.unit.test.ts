import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { AgentsInputError, AgentsRepositoryError } from "../errors.js"
import { createAgentExecutionLinkValidator } from "./execution-links.js"

describe("agent execution link validator", () => {
  it.effect("passes the run's exact nullable workspace scope to the AI owner reader", () =>
    Effect.gen(function* () {
      const calls: unknown[] = []
      const validator = createAgentExecutionLinkValidator({
        aiGenerations: {
          validateGenerationScopeEffect: (input) =>
            Effect.sync(() => {
              calls.push(input)
            }),
        },
      })

      yield* validator.validateAiGenerationEffect({
        aiGenerationId: "aigen_1",
        organizationId: "org_1",
        workspaceId: null,
      })

      assert.deepStrictEqual(calls, [
        {
          generationId: "aigen_1",
          organizationId: "org_1",
          workspaceId: null,
        },
      ])
    })
  )

  it.effect("maps missing and out-of-scope generations to the same input error", () =>
    Effect.gen(function* () {
      const validator = createAgentExecutionLinkValidator({
        aiGenerations: {
          validateGenerationScopeEffect: () => Effect.fail({ _tag: "AiGenerationNotFoundError" }),
        },
      })

      const error = yield* Effect.flip(
        validator.validateAiGenerationEffect({
          aiGenerationId: "aigen_foreign",
          organizationId: "org_1",
          workspaceId: "workspace_1",
        })
      )

      assert.instanceOf(error, AgentsInputError)
      assert.strictEqual(error.field, "aiGenerationId")
    })
  )

  it.effect("fails closed when the reader is missing or reports infrastructure failure", () =>
    Effect.gen(function* () {
      const missingReaderError = yield* Effect.flip(
        createAgentExecutionLinkValidator().validateAiGenerationEffect({
          aiGenerationId: "aigen_1",
          organizationId: "org_1",
          workspaceId: "workspace_1",
        })
      )
      const readerFailure = yield* Effect.flip(
        createAgentExecutionLinkValidator({
          aiGenerations: {
            validateGenerationScopeEffect: () => Effect.fail({ _tag: "AiRepositoryError" }),
          },
        }).validateAiGenerationEffect({
          aiGenerationId: "aigen_1",
          organizationId: "org_1",
          workspaceId: "workspace_1",
        })
      )

      assert.instanceOf(missingReaderError, AgentsRepositoryError)
      assert.instanceOf(readerFailure, AgentsRepositoryError)
    })
  )
})
