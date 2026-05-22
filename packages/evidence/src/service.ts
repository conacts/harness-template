import { Effect } from "effect"

import type { EvidenceServiceError } from "./errors.js"

export type EvidenceHealth = {
  readonly ok: true
  readonly packageName: string
}

export type EvidenceServiceEffect<T> = Effect.Effect<T, EvidenceServiceError>

export type EvidenceService = {
  readonly checkHealthEffect: () => EvidenceServiceEffect<EvidenceHealth>
}

export function createEvidenceService(
  options: { readonly packageName?: string } = {}
): EvidenceService {
  const packageName = options.packageName ?? "@repo/evidence"
  const checkHealthEffect = Effect.fn("evidence.service.checkHealth")(function* () {
    return {
      ok: true,
      packageName,
    } satisfies EvidenceHealth
  })

  return {
    checkHealthEffect,
  }
}
