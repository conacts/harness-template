import { InvalidArgumentError } from "commander"

import {
  runEvidenceCitationAttach,
  runEvidenceCitationList,
  runEvidenceClaimBundleGet,
  runEvidenceClaimCreate,
  runEvidenceClaimGet,
  runEvidenceClaimList,
  runEvidenceSupportStatusUpdate,
  type EvidenceCitationAttachOptions,
  type EvidenceCitationListOptions,
  type EvidenceClaimBundleGetOptions,
  type EvidenceClaimCreateOptions,
  type EvidenceClaimGetOptions,
  type EvidenceClaimListOptions,
  type EvidenceSupportStatusUpdateOptions,
} from "../commands.js"
import {
  addApiOptions,
  parsePositiveInteger,
  resolveCommandOptions,
  type ApiOptionValues,
  type CommandRegistrationContext,
  writeResult,
} from "./shared.js"

export function registerEvidenceCommands(context: CommandRegistrationContext): void {
  const { commandOptions, program, stdout } = context
  const evidence = program
    .command("evidence")
    .description("Exercise evidence routes through the API.")

  addApiOptions(evidence.command("create-claim"))
    .description("Create an evidence claim through the API.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .requiredOption("--claim-text <text>", "Claim text.")
    .option("--workspace-id <id>", "Workspace id.")
    .option("--claim-key <key>", "Stable product claim key.")
    .option("--ai-generation-id <id>", "AI generation id.")
    .option("--source-resource-type <type>", "Source resource type.")
    .option("--source-resource-id <id>", "Source resource id.")
    .option("--support-status <status>", "Initial support status.")
    .option("--confidence-score <score>", "Confidence score from 0 to 100.", parseConfidenceScore)
    .action(async (options: EvidenceClaimCreateCommandOptions) => {
      await writeResult(
        runEvidenceClaimCreate({
          ...resolveCommandOptions(commandOptions, program, options),
          aiGenerationId: options.aiGenerationId,
          claimKey: options.claimKey,
          claimText: options.claimText,
          confidenceScore: options.confidenceScore,
          organizationId: options.organizationId,
          sourceResourceId: options.sourceResourceId,
          sourceResourceType: options.sourceResourceType,
          supportStatus: options.supportStatus,
          workspaceId: options.workspaceId,
        }),
        stdout
      )
    })

  addApiOptions(evidence.command("list-claims"))
    .description("List evidence claims through the API.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .option("--workspace-id <id>", "Workspace id.")
    .option("--source-resource-type <type>", "Source resource type.")
    .option("--source-resource-id <id>", "Source resource id.")
    .option("--support-status <status>", "Support status filter.")
    .option("--limit <count>", "Maximum claims to return.", parsePositiveInteger)
    .action(async (options: EvidenceClaimListCommandOptions) => {
      await writeResult(
        runEvidenceClaimList({
          ...resolveCommandOptions(commandOptions, program, options),
          limit: options.limit,
          organizationId: options.organizationId,
          sourceResourceId: options.sourceResourceId,
          sourceResourceType: options.sourceResourceType,
          supportStatus: options.supportStatus,
          workspaceId: options.workspaceId,
        }),
        stdout
      )
    })

  addApiOptions(evidence.command("get-claim"))
    .description("Get an evidence claim through the API.")
    .requiredOption("--evidence-claim-id <id>", "Evidence claim id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .action(async (options: EvidenceClaimGetCommandOptions) => {
      await writeResult(
        runEvidenceClaimGet({
          ...resolveCommandOptions(commandOptions, program, options),
          evidenceClaimId: options.evidenceClaimId,
          organizationId: options.organizationId,
        }),
        stdout
      )
    })

  addApiOptions(evidence.command("get-claim-bundle"))
    .description("Get an evidence claim and its citations through the API.")
    .requiredOption("--evidence-claim-id <id>", "Evidence claim id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .action(async (options: EvidenceClaimBundleGetCommandOptions) => {
      await writeResult(
        runEvidenceClaimBundleGet({
          ...resolveCommandOptions(commandOptions, program, options),
          evidenceClaimId: options.evidenceClaimId,
          organizationId: options.organizationId,
        }),
        stdout
      )
    })

  addApiOptions(evidence.command("attach-citation"))
    .description("Attach a citation to an evidence claim through the API.")
    .requiredOption("--evidence-claim-id <id>", "Evidence claim id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .requiredOption("--document-id <id>", "Document id.")
    .requiredOption("--document-version-id <id>", "Document version id.")
    .requiredOption("--document-chunk-id <id>", "Document chunk id.")
    .requiredOption("--relation <relation>", "Citation relation.")
    .option("--document-source-span-id <id>", "Document source span id.")
    .option("--quote-text <text>", "Quoted or redacted source snippet.")
    .option("--quote-hash <hash>", "Quote hash.")
    .option("--ai-generation-id <id>", "AI generation id.")
    .action(async (options: EvidenceCitationAttachCommandOptions) => {
      await writeResult(
        runEvidenceCitationAttach({
          ...resolveCommandOptions(commandOptions, program, options),
          aiGenerationId: options.aiGenerationId,
          evidenceClaimId: options.evidenceClaimId,
          organizationId: options.organizationId,
          quoteHash: options.quoteHash,
          quoteText: options.quoteText,
          relation: options.relation,
          source: {
            documentChunkId: options.documentChunkId,
            documentId: options.documentId,
            documentSourceSpanId: options.documentSourceSpanId ?? null,
            documentVersionId: options.documentVersionId,
          },
        }),
        stdout
      )
    })

  addApiOptions(evidence.command("list-citations"))
    .description("List citations for an evidence claim through the API.")
    .requiredOption("--evidence-claim-id <id>", "Evidence claim id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .option("--limit <count>", "Maximum citations to return.", parsePositiveInteger)
    .action(async (options: EvidenceCitationListCommandOptions) => {
      await writeResult(
        runEvidenceCitationList({
          ...resolveCommandOptions(commandOptions, program, options),
          evidenceClaimId: options.evidenceClaimId,
          limit: options.limit,
          organizationId: options.organizationId,
        }),
        stdout
      )
    })

  addApiOptions(evidence.command("update-support-status"))
    .description("Update an evidence claim support status through the API.")
    .requiredOption("--evidence-claim-id <id>", "Evidence claim id.")
    .requiredOption("--organization-id <id>", "Organization id.")
    .requiredOption("--support-status <status>", "Updated support status.")
    .option("--confidence-score <score>", "Confidence score from 0 to 100.", parseConfidenceScore)
    .option("--clear-confidence-score", "Set the confidence score to null.")
    .action(async (options: EvidenceSupportStatusUpdateCommandOptions) => {
      await writeResult(
        runEvidenceSupportStatusUpdate({
          ...resolveCommandOptions(commandOptions, program, options),
          clearConfidenceScore: options.clearConfidenceScore,
          confidenceScore: options.confidenceScore,
          evidenceClaimId: options.evidenceClaimId,
          organizationId: options.organizationId,
          supportStatus: options.supportStatus,
        }),
        stdout
      )
    })
}

type EvidenceClaimCreateCommandOptions = ApiOptionValues &
  Pick<
    EvidenceClaimCreateOptions,
    | "aiGenerationId"
    | "claimKey"
    | "claimText"
    | "confidenceScore"
    | "organizationId"
    | "sourceResourceId"
    | "sourceResourceType"
    | "supportStatus"
    | "workspaceId"
  >

type EvidenceClaimListCommandOptions = ApiOptionValues & EvidenceClaimListOptions

type EvidenceClaimGetCommandOptions = ApiOptionValues &
  Pick<EvidenceClaimGetOptions, "evidenceClaimId" | "organizationId">

type EvidenceClaimBundleGetCommandOptions = ApiOptionValues &
  Pick<EvidenceClaimBundleGetOptions, "evidenceClaimId" | "organizationId">

type EvidenceCitationAttachCommandOptions = ApiOptionValues & {
  documentChunkId: string
  documentId: string
  documentSourceSpanId?: string
  documentVersionId: string
} & Pick<
    EvidenceCitationAttachOptions,
    "aiGenerationId" | "evidenceClaimId" | "organizationId" | "quoteHash" | "quoteText" | "relation"
  >

type EvidenceCitationListCommandOptions = ApiOptionValues &
  Pick<EvidenceCitationListOptions, "evidenceClaimId" | "limit" | "organizationId">

type EvidenceSupportStatusUpdateCommandOptions = ApiOptionValues &
  Pick<
    EvidenceSupportStatusUpdateOptions,
    | "clearConfidenceScore"
    | "confidenceScore"
    | "evidenceClaimId"
    | "organizationId"
    | "supportStatus"
  >

function parseConfidenceScore(value: string): number {
  const parsed = Number(value)

  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 100) {
    throw new InvalidArgumentError("Expected an integer from 0 to 100.")
  }

  return parsed
}
