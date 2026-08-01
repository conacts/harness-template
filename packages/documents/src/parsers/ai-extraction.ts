import { createHash } from "node:crypto"

import type { AuditActor, AuditContext } from "@repo/audit"
import type { AiAccessAuthorizationInput, AiService } from "@repo/ai"
import { Effect } from "effect"

import { DocumentsParseResultError, DocumentsParserError } from "../errors.js"
import type { DocumentParseChunk, DocumentParseResult, DocumentParser } from "../parser.js"
import { validateDocumentParseResultEffect } from "../parser.js"

export const aiExtractionParserType = "ai_extraction"
export const aiExtractionPromptId = "documents.ai_extraction"
export const aiExtractionPromptVersion = "1"
export const defaultAiExtractionMaxSourceCharacters = 100_000

export type CreateAiExtractionDocumentParserOptions = {
  readonly actor?: AuditActor
  readonly ai?: AiService
  readonly authorization?: AiAccessAuthorizationInput
  readonly context?: AuditContext
  readonly maxSourceCharacters?: number
  readonly modelProfile?: string
  readonly organizationId: string
  readonly parserType?: string
  readonly workspaceId?: string | null
}

export function createAiExtractionDocumentParser(
  options: CreateAiExtractionDocumentParserOptions
): DocumentParser {
  const parserType = options.parserType ?? aiExtractionParserType
  const resolveAiServiceEffect = createAiServiceResolver(options.ai, parserType)

  return {
    parserType,
    parseEffect: Effect.fn("documents.parsers.aiExtraction.parse")(function* (input) {
      const sourceText = yield* normalizeAiParserSourceEffect({
        contentText: input.contentText,
        maxSourceCharacters: options.maxSourceCharacters ?? defaultAiExtractionMaxSourceCharacters,
        parserType,
      })
      const ai = yield* resolveAiServiceEffect()
      const generation = yield* ai
        .generateTextEffect({
          actor: options.actor ?? {
            id: "documents-parser",
            type: "system",
          },
          authorization: options.authorization ?? createSystemAiAuthorization(options),
          context: options.context,
          correlationId: options.context?.correlationId ?? null,
          idempotencyKey: options.context?.idempotencyKey ?? null,
          modelProfile: options.modelProfile,
          organizationId: options.organizationId,
          prompt: createAiExtractionPrompt(sourceText),
          promptId: aiExtractionPromptId,
          promptVersion: aiExtractionPromptVersion,
          redactedInputMetadata: {
            parserType,
            sourceTextLength: sourceText.length,
          },
          requestId: options.context?.requestId ?? null,
          workflowRunId: options.context?.workflowRunId ?? null,
          workspaceId: options.workspaceId ?? null,
        })
        .pipe(
          Effect.mapError(
            (cause) =>
              new DocumentsParserError({
                cause,
                parserType,
              })
          )
        )
      const result = createAiExtractionParseResult({
        sourceTextLength: sourceText.length,
        text: generation.text,
      })

      return yield* validateDocumentParseResultEffect({
        parserType,
        result,
        sourceTextLength: sourceText.length,
      })
    }),
  }
}

function createAiServiceResolver(
  injectedAi: AiService | undefined,
  parserType: string
): () => Effect.Effect<AiService, DocumentsParserError> {
  if (injectedAi) {
    return () => Effect.succeed(injectedAi)
  }

  let servicePromise: Promise<AiService> | undefined

  return () =>
    Effect.tryPromise({
      try: () => {
        servicePromise ??= import("@repo/ai").then(({ createAiService }) => createAiService())

        return servicePromise
      },
      catch: (cause) =>
        new DocumentsParserError({
          cause,
          parserType,
        }),
    })
}

function createSystemAiAuthorization(
  options: Pick<CreateAiExtractionDocumentParserOptions, "organizationId" | "workspaceId">
): AiAccessAuthorizationInput {
  return {
    actor: {
      organizationId: options.organizationId,
      systemId: "documents-parser",
      type: "system",
      workspaceId: options.workspaceId ?? null,
    },
  }
}

type CreateAiExtractionParseResultInput = {
  readonly sourceTextLength: number
  readonly text: string
}

function createAiExtractionParseResult(
  input: CreateAiExtractionParseResultInput
): DocumentParseResult {
  const contentText = input.text.trim()
  const chunk: DocumentParseChunk = {
    contentHash: createChunkContentHash(contentText),
    contentText,
    sourceSpans: [
      {
        endOffset: input.sourceTextLength,
        spanKind: "text_offset",
        startOffset: 0,
      },
    ],
    tokenCount: countTokens(contentText),
  }

  return {
    chunks: [chunk],
  }
}

const normalizeAiParserSourceEffect = Effect.fn("documents.parsers.aiExtraction.normalizeSource")(
  function* (input: {
    readonly contentText: string
    readonly maxSourceCharacters: number
    readonly parserType: string
  }) {
    if (!input.contentText.trim()) {
      return yield* Effect.fail(
        new DocumentsParseResultError({
          field: "contentText",
          message: "AI extraction parser requires non-empty source text.",
          parserType: input.parserType,
        })
      )
    }

    if (input.contentText.length > input.maxSourceCharacters) {
      return yield* Effect.fail(
        new DocumentsParseResultError({
          field: "contentText",
          message: `AI extraction parser source text exceeds the ${input.maxSourceCharacters} character limit. Use a chunked extraction path for larger inputs.`,
          parserType: input.parserType,
        })
      )
    }

    return input.contentText
  }
)

function createAiExtractionPrompt(sourceText: string): string {
  return [
    "Extract normalized readable text from the provided document source.",
    "Return only the extracted text. Do not include commentary.",
    "",
    "<document>",
    sourceText,
    "</document>",
  ].join("\n")
}

function countTokens(contentText: string): number {
  const tokens = contentText.trim().match(/\S+/g)

  return tokens?.length ?? 0
}

function createChunkContentHash(contentText: string): string {
  return createHash("sha256").update(contentText).digest("hex")
}
