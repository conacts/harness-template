import { Effect } from "effect"
import { describe, expect, test } from "vitest"

import {
  decodeRecordEffect,
  readNullableStringFieldEffect,
  readRecordArrayFieldEffect,
  readStringFieldEffect,
} from "./assertions.js"
import { JourneyDecodeError } from "./errors.js"

describe("journey response decoders", () => {
  test("decodes records and fields through Effect", async () => {
    const decoded = await Effect.runPromise(
      Effect.gen(function* () {
        const record = yield* decodeRecordEffect(
          {
            children: [{ id: "child_1" }],
            id: "record_1",
            optionalId: null,
          },
          "record"
        )
        const children = yield* readRecordArrayFieldEffect(record, "children", "record")

        return {
          childId: yield* readStringFieldEffect(children[0] ?? {}, "id", "child"),
          id: yield* readStringFieldEffect(record, "id", "record"),
          optionalId: yield* readNullableStringFieldEffect(record, "optionalId", "record"),
        }
      })
    )

    expect(decoded).toEqual({
      childId: "child_1",
      id: "record_1",
      optionalId: null,
    })
  })

  test("returns typed decode failures instead of throwing plain errors", async () => {
    const error = await Effect.runPromise(
      Effect.flip(readStringFieldEffect({ id: "" }, "id", "record"))
    )

    expect(error).toBeInstanceOf(JourneyDecodeError)

    if (!(error instanceof JourneyDecodeError)) {
      throw new Error("Expected a JourneyDecodeError.")
    }

    expect(error.field).toBe("id")
    expect(error.label).toBe("record")
  })
})
