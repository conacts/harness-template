import { Schema } from "effect"

export class EvidenceNotImplementedError extends Schema.TaggedErrorClass<EvidenceNotImplementedError>()(
  "EvidenceNotImplementedError",
  {
    feature: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: { readonly feature: string }) {
    super({
      ...args,
      message: `Evidence has not implemented ${args.feature}.`,
    })
  }
}

export type EvidenceServiceError = EvidenceNotImplementedError
