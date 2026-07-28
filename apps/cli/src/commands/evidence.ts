import type {
  OperationPathParams,
  OperationQuery,
  OperationRequestBody,
  OperationResponse,
} from "@repo/api-client"
import { Effect } from "effect"

import { failure, type CliResult } from "../output.js"
import { type CommandOptions, runApiOperationCommandEffect } from "./shared.js"

export type EvidenceClaimResponse = OperationResponse<"createEvidenceClaim", 201>

export type EvidenceClaimListResponse = OperationResponse<"listEvidenceClaims", 200>

export type EvidenceClaimBundleResponse = OperationResponse<"getEvidenceClaimBundle", 200>

export type EvidenceCitationResponse = OperationResponse<"attachEvidenceCitation", 201>

export type EvidenceCitationListResponse = OperationResponse<"listEvidenceCitations", 200>

export type EvidenceClaimCreateOptions = CommandOptions & {
  sourceResourceId?: string
  sourceResourceType?: string
} & OperationRequestBody<"createEvidenceClaim">

export type EvidenceClaimListOptions = CommandOptions & OperationQuery<"listEvidenceClaims">

export type EvidenceClaimGetOptions = CommandOptions &
  OperationPathParams<"getEvidenceClaim"> &
  OperationQuery<"getEvidenceClaim">

export type EvidenceClaimBundleGetOptions = CommandOptions &
  OperationPathParams<"getEvidenceClaimBundle"> &
  OperationQuery<"getEvidenceClaimBundle">

export type EvidenceCitationAttachOptions = CommandOptions &
  OperationPathParams<"attachEvidenceCitation"> &
  OperationRequestBody<"attachEvidenceCitation">

export type EvidenceCitationListOptions = CommandOptions &
  OperationPathParams<"listEvidenceCitations"> &
  OperationQuery<"listEvidenceCitations">

export type EvidenceSupportStatusUpdateOptions = CommandOptions & {
  clearConfidenceScore?: boolean
} & OperationPathParams<"updateEvidenceSupportStatus"> &
  OperationRequestBody<"updateEvidenceSupportStatus">

export function runEvidenceClaimCreate(
  options: EvidenceClaimCreateOptions
): Promise<CliResult<EvidenceClaimResponse>> {
  return Effect.runPromise(runEvidenceClaimCreateEffect(options))
}

export function runEvidenceClaimList(
  options: EvidenceClaimListOptions
): Promise<CliResult<EvidenceClaimListResponse>> {
  return Effect.runPromise(runEvidenceClaimListEffect(options))
}

export function runEvidenceClaimGet(
  options: EvidenceClaimGetOptions
): Promise<CliResult<EvidenceClaimResponse>> {
  return Effect.runPromise(runEvidenceClaimGetEffect(options))
}

export function runEvidenceClaimBundleGet(
  options: EvidenceClaimBundleGetOptions
): Promise<CliResult<EvidenceClaimBundleResponse>> {
  return Effect.runPromise(runEvidenceClaimBundleGetEffect(options))
}

export function runEvidenceCitationAttach(
  options: EvidenceCitationAttachOptions
): Promise<CliResult<EvidenceCitationResponse>> {
  return Effect.runPromise(runEvidenceCitationAttachEffect(options))
}

export function runEvidenceCitationList(
  options: EvidenceCitationListOptions
): Promise<CliResult<EvidenceCitationListResponse>> {
  return Effect.runPromise(runEvidenceCitationListEffect(options))
}

export function runEvidenceSupportStatusUpdate(
  options: EvidenceSupportStatusUpdateOptions
): Promise<CliResult<EvidenceClaimResponse>> {
  return Effect.runPromise(runEvidenceSupportStatusUpdateEffect(options))
}

const runEvidenceClaimCreateEffect = Effect.fn("cli.commands.evidence.createClaim")(function* (
  options: EvidenceClaimCreateOptions
) {
  const sourceResource = buildEvidenceSourceResource(options)

  if (!sourceResource.ok) {
    return failure<EvidenceClaimResponse>({
      command: "evidence create-claim",
      error: {
        message: sourceResource.error,
      },
    })
  }

  return yield* runApiOperationCommandEffect<EvidenceClaimResponse>(
    "evidence create-claim",
    options,
    (client) =>
      client.evidence.createClaimEffect({
        aiGenerationId: options.aiGenerationId,
        claimKey: options.claimKey,
        claimText: options.claimText,
        confidenceScore: options.confidenceScore,
        organizationId: options.organizationId,
        sourceResource: sourceResource.value,
        supportStatus: options.supportStatus,
        workspaceId: options.workspaceId,
      })
  )
})

const runEvidenceClaimListEffect = Effect.fn("cli.commands.evidence.listClaims")(function* (
  options: EvidenceClaimListOptions
) {
  const sourceResourceFilter = validateEvidenceSourceResourceFilter(options)

  if (!sourceResourceFilter.ok) {
    return failure<EvidenceClaimListResponse>({
      command: "evidence list-claims",
      error: {
        message: sourceResourceFilter.error,
      },
    })
  }

  return yield* runApiOperationCommandEffect<EvidenceClaimListResponse>(
    "evidence list-claims",
    options,
    (client) =>
      client.evidence.listClaimsEffect({
        organizationId: options.organizationId,
        limit: options.limit,
        sourceResourceId: options.sourceResourceId,
        sourceResourceType: options.sourceResourceType,
        supportStatus: options.supportStatus,
        workspaceId: options.workspaceId,
      })
  )
})

const runEvidenceClaimGetEffect = Effect.fn("cli.commands.evidence.getClaim")(function* (
  options: EvidenceClaimGetOptions
) {
  return yield* runApiOperationCommandEffect<EvidenceClaimResponse>(
    "evidence get-claim",
    options,
    (client) =>
      client.evidence.getClaimEffect({
        evidenceClaimId: options.evidenceClaimId,
        organizationId: options.organizationId,
      })
  )
})

const runEvidenceClaimBundleGetEffect = Effect.fn("cli.commands.evidence.getClaimBundle")(
  function* (options: EvidenceClaimBundleGetOptions) {
    return yield* runApiOperationCommandEffect<EvidenceClaimBundleResponse>(
      "evidence get-claim-bundle",
      options,
      (client) =>
        client.evidence.getClaimBundleEffect({
          evidenceClaimId: options.evidenceClaimId,
          organizationId: options.organizationId,
        })
    )
  }
)

const runEvidenceCitationAttachEffect = Effect.fn("cli.commands.evidence.attachCitation")(
  function* (options: EvidenceCitationAttachOptions) {
    const quote = validateEvidenceCitationQuote(options)

    if (!quote.ok) {
      return failure<EvidenceCitationResponse>({
        command: "evidence attach-citation",
        error: {
          message: quote.error,
        },
      })
    }

    return yield* runApiOperationCommandEffect<EvidenceCitationResponse>(
      "evidence attach-citation",
      options,
      (client) =>
        client.evidence.attachCitationEffect({
          aiGenerationId: options.aiGenerationId,
          evidenceClaimId: options.evidenceClaimId,
          organizationId: options.organizationId,
          quoteHash: options.quoteHash,
          quoteText: options.quoteText,
          relation: options.relation,
          source: {
            documentChunkId: options.source.documentChunkId,
            documentId: options.source.documentId,
            documentSourceSpanId: options.source.documentSourceSpanId ?? null,
            documentVersionId: options.source.documentVersionId,
          },
        })
    )
  }
)

const runEvidenceCitationListEffect = Effect.fn("cli.commands.evidence.listCitations")(function* (
  options: EvidenceCitationListOptions
) {
  return yield* runApiOperationCommandEffect<EvidenceCitationListResponse>(
    "evidence list-citations",
    options,
    (client) =>
      client.evidence.listCitationsEffect({
        evidenceClaimId: options.evidenceClaimId,
        organizationId: options.organizationId,
        limit: options.limit,
      })
  )
})

const runEvidenceSupportStatusUpdateEffect = Effect.fn("cli.commands.evidence.updateSupportStatus")(
  function* (options: EvidenceSupportStatusUpdateOptions) {
    const confidenceScore = buildEvidenceConfidenceScore(options)

    if (!confidenceScore.ok) {
      return failure<EvidenceClaimResponse>({
        command: "evidence update-support-status",
        error: {
          message: confidenceScore.error,
        },
      })
    }

    return yield* runApiOperationCommandEffect<EvidenceClaimResponse>(
      "evidence update-support-status",
      options,
      (client) =>
        client.evidence.updateSupportStatusEffect({
          confidenceScore: confidenceScore.value,
          evidenceClaimId: options.evidenceClaimId,
          organizationId: options.organizationId,
          supportStatus: options.supportStatus,
        })
    )
  }
)

function buildEvidenceSourceResource(options: EvidenceClaimCreateOptions):
  | {
      ok: true
      value:
        | {
            id: string
            type: string
          }
        | null
        | undefined
    }
  | {
      error: string
      ok: false
    } {
  if (options.sourceResourceId === undefined && options.sourceResourceType === undefined) {
    return {
      ok: true,
      value: options.sourceResource,
    }
  }

  if (options.sourceResourceId === undefined || options.sourceResourceType === undefined) {
    return {
      error: "Pass both --source-resource-type and --source-resource-id, or omit both.",
      ok: false,
    }
  }

  if (options.sourceResource !== undefined) {
    return {
      error: "Pass either sourceResource or --source-resource-type/--source-resource-id, not both.",
      ok: false,
    }
  }

  return {
    ok: true,
    value: {
      id: options.sourceResourceId,
      type: options.sourceResourceType,
    },
  }
}

function validateEvidenceSourceResourceFilter(options: EvidenceClaimListOptions):
  | {
      ok: true
    }
  | {
      error: string
      ok: false
    } {
  if (options.sourceResourceId === undefined && options.sourceResourceType === undefined) {
    return {
      ok: true,
    }
  }

  if (options.sourceResourceId === undefined || options.sourceResourceType === undefined) {
    return {
      error: "Pass both --source-resource-type and --source-resource-id, or omit both.",
      ok: false,
    }
  }

  return {
    ok: true,
  }
}

function validateEvidenceCitationQuote(options: EvidenceCitationAttachOptions):
  | {
      ok: true
    }
  | {
      error: string
      ok: false
    } {
  if (
    options.quoteText !== undefined &&
    options.quoteText !== null &&
    (options.quoteHash === undefined || options.quoteHash === null)
  ) {
    return {
      error: "Pass --quote-hash when --quote-text is provided.",
      ok: false,
    }
  }

  return {
    ok: true,
  }
}

function buildEvidenceConfidenceScore(options: EvidenceSupportStatusUpdateOptions):
  | {
      ok: true
      value: null | number | undefined
    }
  | {
      error: string
      ok: false
    } {
  if (options.confidenceScore !== undefined && options.clearConfidenceScore === true) {
    return {
      error: "Pass either --confidence-score or --clear-confidence-score, not both.",
      ok: false,
    }
  }

  if (options.clearConfidenceScore === true) {
    return {
      ok: true,
      value: null,
    }
  }

  return {
    ok: true,
    value: options.confidenceScore,
  }
}
