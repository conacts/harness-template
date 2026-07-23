import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { ChatInputError, ChatRepositoryError } from "../errors.js"
import { createChatExecutionLinkValidator } from "./execution-links.js"

const exactScope = {
  organizationId: "org_1",
  workspaceId: "workspace_1",
} as const

describe("chat execution link validator", () => {
  it.effect("passes the exact chat scope to both owner readers", () =>
    Effect.gen(function* () {
      const calls: unknown[] = []
      const validator = createChatExecutionLinkValidator({
        agentRuns: {
          getAgentRunTargetEffect: (input) =>
            Effect.sync(() => {
              calls.push(input)
              return exactScope
            }),
        },
        aiGenerations: {
          validateGenerationScopeEffect: (input) =>
            Effect.sync(() => {
              calls.push(input)
            }),
        },
      })

      yield* validator.validateEffect({
        agentRunId: "agrun_1",
        aiGenerationId: "aigen_1",
        ...exactScope,
      })

      assert.deepStrictEqual(calls, [
        {
          generationId: "aigen_1",
          ...exactScope,
        },
        {
          agentRunId: "agrun_1",
          organizationId: "org_1",
        },
      ])
    })
  )

  it.effect("rejects missing, foreign, sibling-workspace, and mixed-null links opaquely", () =>
    Effect.gen(function* () {
      const validator = createChatExecutionLinkValidator({
        agentRuns: {
          getAgentRunTargetEffect: ({ agentRunId }) =>
            Effect.succeed(
              agentRunId === "agrun_missing"
                ? null
                : {
                    organizationId: agentRunId === "agrun_foreign" ? "org_other" : "org_1",
                    workspaceId:
                      agentRunId === "agrun_org_only"
                        ? null
                        : agentRunId === "agrun_sibling"
                          ? "workspace_2"
                          : "workspace_1",
                  }
            ),
        },
        aiGenerations: {
          validateGenerationScopeEffect: () => Effect.fail({ _tag: "AiGenerationNotFoundError" }),
        },
      })

      const generationError = yield* Effect.flip(
        validator.validateEffect({
          agentRunId: null,
          aiGenerationId: "aigen_missing",
          ...exactScope,
        })
      )
      const runErrors = yield* Effect.forEach(
        ["agrun_missing", "agrun_foreign", "agrun_sibling", "agrun_org_only"],
        (agentRunId) =>
          Effect.flip(
            validator.validateEffect({
              agentRunId,
              aiGenerationId: null,
              ...exactScope,
            })
          )
      )

      assert.instanceOf(generationError, ChatInputError)
      assert.strictEqual(generationError.field, "aiGenerationId")
      for (const error of runErrors) {
        assert.instanceOf(error, ChatInputError)
        assert.strictEqual(error.field, "agentRunId")
      }
    })
  )

  it.effect("fails closed when an owner reader is unavailable", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        createChatExecutionLinkValidator().validateEffect({
          agentRunId: null,
          aiGenerationId: "aigen_1",
          ...exactScope,
        })
      )

      assert.instanceOf(error, ChatRepositoryError)
    })
  )
})
