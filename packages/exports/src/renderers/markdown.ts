import { Effect } from "effect"

import { ExportRenderError } from "../errors.js"
import { createRenderedExportEffect } from "./rendered.js"
import type { ExportRenderer } from "./types.js"

export type MarkdownExportInput = {
  readonly body: string
  readonly title?: string | null
}

export function createMarkdownExportRenderer(): ExportRenderer<MarkdownExportInput> {
  return {
    format: "markdown",
    renderEffect: Effect.fn("exports.renderers.markdown.render")(function* (
      input: MarkdownExportInput
    ) {
      const body = yield* normalizeMarkdownTextEffect({
        field: "body",
        value: input.body,
      })
      const title =
        input.title === undefined || input.title === null
          ? null
          : yield* normalizeMarkdownTextEffect({
              field: "title",
              value: input.title,
            })
      const renderedBody =
        title !== null && title.length > 0 ? `# ${title}\n\n${body}\n` : `${body}\n`

      return yield* createRenderedExportEffect({
        body: renderedBody,
        format: "markdown",
      })
    }),
  }
}

const normalizeMarkdownTextEffect = Effect.fn("exports.renderers.markdown.normalizeText")(
  function* (input: { readonly field: "body" | "title"; readonly value: string }) {
    const normalized = input.value.trim()

    if (!normalized) {
      return yield* Effect.fail(
        new ExportRenderError({
          format: "markdown",
          message: `Markdown export ${input.field} must be a non-empty string.`,
          path: `$.${input.field}`,
        })
      )
    }

    return normalized
  }
)
