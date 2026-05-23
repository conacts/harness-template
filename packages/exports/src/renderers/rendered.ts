import { createHash } from "node:crypto"

import { Effect } from "effect"

import {
  getExportArtifactFileExtension,
  getExportArtifactMimeType,
  type ExportArtifactFormat,
} from "../exports.js"
import type { RenderedExport } from "./types.js"

export const createRenderedExportEffect = Effect.fn("exports.renderers.createRenderedExport")(
  function* (input: { readonly body: string; readonly format: ExportArtifactFormat }) {
    return {
      body: input.body,
      byteSize: Buffer.byteLength(input.body, "utf8"),
      checksumSha256: createHash("sha256").update(input.body, "utf8").digest("hex"),
      fileExtension: getExportArtifactFileExtension(input.format),
      format: input.format,
      mimeType: getExportArtifactMimeType(input.format),
    } satisfies RenderedExport
  }
)
