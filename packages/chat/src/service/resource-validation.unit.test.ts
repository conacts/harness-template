import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { ChatRepositoryError } from "../errors.js"
import {
  createChatLinkedResourceValidator,
  ownerValidatedChatResourceTypes,
  type ChatLinkedResourceValidationInput,
} from "./resource-validation.js"

const validationInput = {
  authorization: {
    actor: {
      organizationId: "org_1",
      type: "user",
      userId: "user_1",
    },
  },
  organizationId: "org_1",
  resourceId: "resource_1",
  resourceType: "application_record",
  workspaceId: "workspace_1",
} satisfies ChatLinkedResourceValidationInput

describe("createChatLinkedResourceValidator", () => {
  it.effect("keeps unknown application resource types extensible", () =>
    Effect.gen(function* () {
      const validator = createChatLinkedResourceValidator()

      yield* validator.validateAttachmentEffect(validationInput)
      yield* validator.validateCitationEffect(validationInput)
    })
  )

  it.effect("fails closed for supported owner resources without explicit composition", () =>
    Effect.gen(function* () {
      const validator = createChatLinkedResourceValidator()
      const errors = yield* Effect.all(
        ownerValidatedChatResourceTypes.map((resourceType) =>
          Effect.flip(
            validator.validateAttachmentEffect({
              ...validationInput,
              resourceId: `${resourceType}_1`,
              resourceType,
            })
          )
        )
      )
      const relatedFieldErrors = yield* Effect.all([
        Effect.flip(
          validator.validateAttachmentEffect({
            ...validationInput,
            storageObjectId: "storage_1",
          })
        ),
        Effect.flip(
          validator.validateCitationEffect({
            ...validationInput,
            documentChunkId: "chunk_1",
          })
        ),
      ])

      for (const error of [...errors, ...relatedFieldErrors]) {
        assert.instanceOf(error, ChatRepositoryError)
        assert.strictEqual(error.operation, "resolveLinkedResourceOwnerValidator")
      }
    })
  )
})
