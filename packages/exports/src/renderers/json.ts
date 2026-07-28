import { Effect } from "effect"

import { ExportRenderError } from "../errors.js"
import type { ExportRenderer } from "./types.js"
import { createRenderedExportEffect } from "./rendered.js"

export type JsonExportValue =
  | null
  | boolean
  | number
  | string
  | readonly JsonExportValue[]
  | { readonly [key: string]: JsonExportValue }

export function createJsonExportRenderer(): ExportRenderer<unknown> {
  return {
    format: "json",
    renderEffect: Effect.fn("exports.renderers.json.render")(function* (input: unknown) {
      const jsonValue = yield* normalizeJsonExportValueEffect(input, "$")
      const body = JSON.stringify(sortJsonExportValue(jsonValue), null, 2) + "\n"

      return yield* createRenderedExportEffect({
        body,
        format: "json",
      })
    }),
  }
}

const normalizeJsonExportValueEffect: (
  value: unknown,
  path: string
) => Effect.Effect<JsonExportValue, ExportRenderError> = Effect.fn(
  "exports.renderers.json.normalize"
)(function* (value: unknown, path: string) {
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return value
  }

  if (typeof value === "number") {
    if (Number.isFinite(value)) {
      return value
    }

    return yield* failJsonRenderEffect({
      message: "JSON exports only support finite numbers.",
      path,
    })
  }

  if (Array.isArray(value)) {
    const normalized: JsonExportValue[] = []

    for (const [index, item] of value.entries()) {
      normalized.push(yield* normalizeJsonExportValueEffect(item, `${path}[${index}]`))
    }

    return normalized
  }

  if (isPlainRecord(value)) {
    const entries: Array<readonly [string, JsonExportValue]> = []

    for (const [key, item] of Object.entries(value)) {
      entries.push([key, yield* normalizeJsonExportValueEffect(item, `${path}.${key}`)])
    }

    return Object.fromEntries(entries)
  }

  return yield* failJsonRenderEffect({
    message: "JSON exports only support JSON-compatible values.",
    path,
  })
})

function sortJsonExportValue(value: JsonExportValue): JsonExportValue {
  if (Array.isArray(value)) {
    return value.map(sortJsonExportValue)
  }

  if (isJsonExportObject(value)) {
    const sortedEntries: Array<readonly [string, JsonExportValue]> = []

    for (const [key, item] of Object.entries(value).sort(([left], [right]) =>
      left.localeCompare(right)
    )) {
      sortedEntries.push([key, sortJsonExportValue(item)])
    }

    return Object.fromEntries(sortedEntries)
  }

  return value
}

function isJsonExportObject(
  value: JsonExportValue
): value is { readonly [key: string]: JsonExportValue } {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isPlainRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false
  }

  const prototype = Reflect.getPrototypeOf(value)

  return prototype === Object.prototype || prototype === null
}

function failJsonRenderEffect(input: {
  readonly message: string
  readonly path: string
}): Effect.Effect<never, ExportRenderError> {
  return Effect.fail(
    new ExportRenderError({
      format: "json",
      message: input.message,
      path: input.path,
    })
  )
}
