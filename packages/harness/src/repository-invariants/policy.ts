import type { RepositoryInvariantFinding, RepositoryInvariantFindingCode } from "./report.js"

function findingCodes<
  const Codes extends readonly [
    RepositoryInvariantFindingCode,
    ...RepositoryInvariantFindingCode[],
  ],
>(...codes: Codes): Codes {
  return codes
}

export const repositoryInvariantHardFailureCodes = findingCodes(
  "CLASSIFICATION_DUPLICATE",
  "WORKSPACE_UNCLASSIFIED",
  "CLASSIFICATION_ORPHANED",
  "SURFACE_EXPECTATION_CONFLICT",
  "REQUIRED_SURFACE_MISSING",
  "INTENTIONALLY_ABSENT_SURFACE_PRESENT",
  "REGISTRY_ITEM_NAME_MISSING",
  "REGISTRY_ITEM_NAME_UNEXPECTED",
  "WORKSPACE_DEPENDENCY_UNCLASSIFIED",
  "TRANSACTION_MATRIX_MISSING"
)

export type RepositoryInvariantPolicyEvaluation = {
  readonly advisories: readonly RepositoryInvariantFinding[]
  readonly hardFailures: readonly RepositoryInvariantFinding[]
}

export type RepositoryInvariantGateOptions = {
  readonly failOnAdvisories: boolean
}

const hardFailureCodes = new Set<RepositoryInvariantFindingCode>(
  repositoryInvariantHardFailureCodes
)

export function evaluateRepositoryInvariantPolicy(
  findings: readonly RepositoryInvariantFinding[]
): RepositoryInvariantPolicyEvaluation {
  const advisories: RepositoryInvariantFinding[] = []
  const hardFailures: RepositoryInvariantFinding[] = []

  for (const finding of findings) {
    if (hardFailureCodes.has(finding.code)) {
      hardFailures.push(finding)
    } else {
      advisories.push(finding)
    }
  }

  return { advisories, hardFailures }
}

export function getRepositoryInvariantGateFailures(
  evaluation: RepositoryInvariantPolicyEvaluation,
  options: RepositoryInvariantGateOptions
): readonly RepositoryInvariantFinding[] {
  return options.failOnAdvisories
    ? [...evaluation.hardFailures, ...evaluation.advisories]
    : evaluation.hardFailures
}
