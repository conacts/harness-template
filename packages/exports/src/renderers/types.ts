import type { Effect } from "effect"

import type { ExportRenderError } from "../errors.js"
import type { ExportArtifactFormat } from "../exports.js"

export type RenderedExport = {
  readonly body: string
  readonly byteSize: number
  readonly checksumSha256: string
  readonly fileExtension: string
  readonly format: ExportArtifactFormat
  readonly mimeType: string
}

export type ExportRenderer<TInput> = {
  readonly format: ExportArtifactFormat
  readonly renderEffect: (input: TInput) => Effect.Effect<RenderedExport, ExportRenderError>
}
