import type { OperationPathParams, OperationQuery, OperationRequestBody } from "@repo/api-client"
import {
  requestApiClientUnknownJsonEffect,
  type ApiClientQuery,
  type ApiClientRuntimeError,
  type ApiClientRuntimeRequest,
} from "@repo/api-client/runtime"
import { Effect } from "effect"

import { JourneyDecodeError, JourneyHttpError, type JourneyHttpErrorDetails } from "./errors.js"

export type JourneyApiClientOptions = {
  readonly apiKey: string
  readonly baseUrl: string
}

export type JourneyApiRequestOptions = {
  readonly body?: unknown
  readonly method: "DELETE" | "GET" | "PATCH" | "POST"
  readonly path: string
  readonly query?: ApiClientQuery
}

export type JourneyApiClientEffect = Effect.Effect<unknown, JourneyDecodeError | JourneyHttpError>

type JourneyApiRequester<Result> = (
  clientOptions: JourneyApiClientOptions,
  requestOptions: JourneyApiRequestOptions
) => Result

export type CreateAgentProfileRequest = OperationRequestBody<"createAgentProfile">
export type StartAgentRunRequest = OperationRequestBody<"startAgentRun">
export type ListAgentRunsQuery = OperationQuery<"listAgentRuns">
export type RecordAgentStepRequest = OperationRequestBody<"recordAgentStep">
export type RecordAgentToolInvocationRequest = OperationRequestBody<"recordAgentToolInvocation">
export type RecordAgentArtifactRequest = OperationRequestBody<"recordAgentArtifact">
export type RequestAgentApprovalRequest = OperationRequestBody<"requestAgentApproval">
export type ResolveAgentApprovalRequest = OperationRequestBody<"resolveAgentApproval">
export type FailAgentRunRequest = OperationRequestBody<"failAgentRun">
export type CancelAgentRunRequest = OperationRequestBody<"cancelAgentRun">
export type GenerateAiTextRequest = OperationRequestBody<"generateAiText">
export type CreateChatRequest = OperationRequestBody<"createChat">
export type ListChatsQuery = OperationQuery<"listChats">
export type AddChatParticipantRequest = OperationRequestBody<"addChatParticipant">
export type PostChatMessageRequest = OperationRequestBody<"postChatMessage">
export type AttachChatResourceRequest = OperationRequestBody<"attachChatResource">
export type RecordChatCitationRequest = OperationRequestBody<"recordChatCitation">
export type StartChatStreamRequest = OperationRequestBody<"startChatStream">
export type CompleteChatStreamRequest = OperationRequestBody<"completeChatStream">
export type FailChatStreamRequest = OperationRequestBody<"failChatStream">
export type CreateDocumentRequest = OperationRequestBody<"createDocument">
export type CreateTextDocumentVersionRequest = OperationRequestBody<"createTextDocumentVersion">
export type CreateUploadedTextDocumentVersionRequest =
  OperationRequestBody<"createUploadedTextDocumentVersion">
export type FinalizeUploadedTextDocumentVersionRequest =
  OperationRequestBody<"finalizeUploadedTextDocumentVersion">
export type ParseUploadedTextDocumentVersionRequest =
  OperationRequestBody<"parseUploadedTextDocumentVersion">
export type ParseStorageBackedTextDocumentVersionRequest =
  OperationRequestBody<"parseStorageBackedTextDocumentVersion">
export type ParseTextDocumentVersionRequest = OperationRequestBody<"parseTextDocumentVersion">
export type ReserveTextDocumentUploadRequest = OperationRequestBody<"reserveTextDocumentUpload">
export type DocumentChunkListQuery = OperationQuery<"listDocumentVersionChunks">
export type CreateConnectorConnectionRequest = OperationRequestBody<"createConnectorConnection">
export type CheckConnectorConnectionHealthRequest =
  OperationRequestBody<"checkConnectorConnectionHealth">
export type StartConnectorSyncRequest = OperationRequestBody<"startConnectorSync">
export type ConnectorExternalResourceListQuery = OperationQuery<"listConnectorExternalResources">
export type FetchConnectorArtifactRequest = OperationRequestBody<"fetchConnectorArtifact">
export type MaterializeConnectorArtifactRequest =
  OperationRequestBody<"materializeConnectorArtifact">
export type CreateEvidenceClaimRequest = OperationRequestBody<"createEvidenceClaim">
export type EvidenceClaimListQuery = OperationQuery<"listEvidenceClaims">
export type EvidenceClaimBundleQuery = OperationQuery<"getEvidenceClaimBundle">
export type EvidenceOrganizationQuery = OperationQuery<"getEvidenceClaim">
export type AttachEvidenceCitationRequest = OperationRequestBody<"attachEvidenceCitation">
export type EvidenceCitationListQuery = OperationQuery<"listEvidenceCitations">
export type UpdateEvidenceSupportStatusRequest = OperationRequestBody<"updateEvidenceSupportStatus">
export type CompleteExportRequest = OperationRequestBody<"completeExport">
export type CreateExportRequest = OperationRequestBody<"createExport">
export type ExportListQuery = OperationQuery<"listExports">
export type ExportOrganizationQuery = OperationQuery<"getExport">
export type FailExportRequest = OperationRequestBody<"failExport">
export type CreateWorkspaceRequest = OperationRequestBody<"createWorkspace">

type JourneyApiErrorDetails = Omit<JourneyHttpErrorDetails, "requestId"> & {
  readonly requestId?: string | null
}

export class JourneyApiError extends JourneyHttpError {
  constructor(message: string, details: JourneyApiErrorDetails) {
    super({
      ...details,
      message,
      requestId: details.requestId ?? null,
    })
  }
}

export function createJourneyApiClient(options: JourneyApiClientOptions) {
  return createJourneyApiClientWithRequester(options, requestJson)
}

export type JourneyApiClient = ReturnType<typeof createJourneyApiClient>

export function createJourneyEffectApiClient(options: JourneyApiClientOptions) {
  return createJourneyApiClientWithRequester(options, requestJsonEffect)
}

export type JourneyEffectApiClient = ReturnType<typeof createJourneyEffectApiClient>

export function requestJourneyApiJson(
  clientOptions: JourneyApiClientOptions,
  requestOptions: JourneyApiRequestOptions
): Promise<unknown> {
  return requestJson(clientOptions, requestOptions)
}

export function requestJourneyApiJsonEffect(
  clientOptions: JourneyApiClientOptions,
  requestOptions: JourneyApiRequestOptions
): JourneyApiClientEffect {
  return requestJsonEffect(clientOptions, requestOptions)
}

function createJourneyApiClientWithRequester<Result>(
  options: JourneyApiClientOptions,
  request: JourneyApiRequester<Result>
) {
  return {
    cancelAgentRun(params: OperationPathParams<"cancelAgentRun">, body: CancelAgentRunRequest) {
      return request(options, {
        body,
        method: "POST",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}/cancel`,
      })
    },
    addChatParticipant(
      params: OperationPathParams<"addChatParticipant">,
      body: AddChatParticipantRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/chats/${encodeURIComponent(params.chatId)}/participants`,
      })
    },
    archiveChat(params: OperationPathParams<"archiveChat">) {
      return request(options, {
        method: "POST",
        path: `/chats/${encodeURIComponent(params.chatId)}/archive`,
      })
    },
    attachChatResource(
      params: OperationPathParams<"attachChatResource">,
      body: AttachChatResourceRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/chats/${encodeURIComponent(params.chatId)}/attachments`,
      })
    },
    cancelChatStream(params: OperationPathParams<"cancelChatStream">) {
      return request(options, {
        method: "POST",
        path: `/chats/${encodeURIComponent(params.chatId)}/streams/${encodeURIComponent(params.streamId)}/cancel`,
      })
    },
    completeAgentRun(params: OperationPathParams<"completeAgentRun">) {
      return request(options, {
        method: "POST",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}/complete`,
      })
    },
    completeChatStream(
      params: OperationPathParams<"completeChatStream">,
      body: CompleteChatStreamRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/chats/${encodeURIComponent(params.chatId)}/streams/${encodeURIComponent(params.streamId)}/complete`,
      })
    },
    createAgentProfile(body: CreateAgentProfileRequest) {
      return request(options, {
        body,
        method: "POST",
        path: "/agents/profiles",
      })
    },
    createChat(body: CreateChatRequest) {
      return request(options, {
        body,
        method: "POST",
        path: "/chats",
      })
    },
    createDocument(body: CreateDocumentRequest) {
      return request(options, {
        body,
        method: "POST",
        path: "/documents",
      })
    },
    createConnectorConnection(body: CreateConnectorConnectionRequest) {
      return request(options, {
        body,
        method: "POST",
        path: "/connectors/connections",
      })
    },
    checkConnectorConnectionHealth(
      params: OperationPathParams<"checkConnectorConnectionHealth">,
      body: CheckConnectorConnectionHealthRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/connectors/connections/${encodeURIComponent(params.connectionId)}/health-check`,
      })
    },
    createEvidenceClaim(body: CreateEvidenceClaimRequest) {
      return request(options, {
        body,
        method: "POST",
        path: "/evidence/claims",
      })
    },
    createExport(body: CreateExportRequest) {
      return request(options, {
        body,
        method: "POST",
        path: "/exports",
      })
    },
    createTextDocumentVersion(
      params: OperationPathParams<"createTextDocumentVersion">,
      body: CreateTextDocumentVersionRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/documents/${encodeURIComponent(params.documentId)}/versions/text`,
      })
    },
    createUploadedTextDocumentVersion(
      params: OperationPathParams<"createUploadedTextDocumentVersion">,
      body: CreateUploadedTextDocumentVersionRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/documents/${encodeURIComponent(params.documentId)}/versions/uploads/text`,
      })
    },
    createWorkspace(body: CreateWorkspaceRequest) {
      return request(options, {
        body,
        method: "POST",
        path: "/workspaces",
      })
    },
    failAgentRun(params: OperationPathParams<"failAgentRun">, body: FailAgentRunRequest) {
      return request(options, {
        body,
        method: "POST",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}/fail`,
      })
    },
    failChatStream(params: OperationPathParams<"failChatStream">, body: FailChatStreamRequest) {
      return request(options, {
        body,
        method: "POST",
        path: `/chats/${encodeURIComponent(params.chatId)}/streams/${encodeURIComponent(params.streamId)}/fail`,
      })
    },
    completeExport(params: OperationPathParams<"completeExport">, body: CompleteExportRequest) {
      return request(options, {
        body,
        method: "POST",
        path: `/exports/${encodeURIComponent(params.exportId)}/complete`,
      })
    },
    failExport(params: OperationPathParams<"failExport">, body: FailExportRequest) {
      return request(options, {
        body,
        method: "POST",
        path: `/exports/${encodeURIComponent(params.exportId)}/fail`,
      })
    },
    finalizeUploadedTextDocumentVersion(
      params: OperationPathParams<"finalizeUploadedTextDocumentVersion">,
      body: FinalizeUploadedTextDocumentVersionRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/documents/${encodeURIComponent(params.documentId)}/versions/uploads/text/finalize`,
      })
    },
    generateAiText(body: GenerateAiTextRequest) {
      return request(options, {
        body,
        method: "POST",
        path: "/ai/generations/text",
      })
    },
    getAgentRun(params: OperationPathParams<"getAgentRun">) {
      return request(options, {
        method: "GET",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}`,
      })
    },
    getChat(params: OperationPathParams<"getChat">) {
      return request(options, {
        method: "GET",
        path: `/chats/${encodeURIComponent(params.chatId)}`,
      })
    },
    getDashboard() {
      return request(options, {
        method: "GET",
        path: "/dashboard",
      })
    },
    getEvidenceClaim(
      params: OperationPathParams<"getEvidenceClaim">,
      query: EvidenceOrganizationQuery
    ) {
      return request(options, {
        method: "GET",
        path: `/evidence/claims/${encodeURIComponent(params.evidenceClaimId)}`,
        query: {
          organizationId: query.organizationId,
        },
      })
    },
    getEvidenceClaimBundle(
      params: OperationPathParams<"getEvidenceClaimBundle">,
      query: EvidenceClaimBundleQuery
    ) {
      return request(options, {
        method: "GET",
        path: `/evidence/claims/${encodeURIComponent(params.evidenceClaimId)}/bundle`,
        query: {
          organizationId: query.organizationId,
        },
      })
    },
    getExport(params: OperationPathParams<"getExport">, query: ExportOrganizationQuery) {
      return request(options, {
        method: "GET",
        path: `/exports/${encodeURIComponent(params.exportId)}`,
        query: {
          organizationId: query.organizationId,
        },
      })
    },
    health() {
      return request(options, {
        method: "GET",
        path: "/health",
      })
    },
    listAgentRuns(query: ListAgentRunsQuery = {}) {
      return request(options, {
        method: "GET",
        path: "/agents/runs",
        query: {
          cursor: query.cursor,
          limit: query.limit,
          status: query.status,
        },
      })
    },
    listChatMessages(params: OperationPathParams<"listChatMessages">) {
      return request(options, {
        method: "GET",
        path: `/chats/${encodeURIComponent(params.chatId)}/messages`,
      })
    },
    listChats(query: ListChatsQuery = {}) {
      return request(options, {
        method: "GET",
        path: "/chats",
        query: {
          limit: query.limit,
          ownerUserId: query.ownerUserId,
          status: query.status,
          visibility: query.visibility,
          workspaceId: query.workspaceId,
        },
      })
    },
    listDocumentVersionChunks(
      params: OperationPathParams<"listDocumentVersionChunks">,
      query: DocumentChunkListQuery
    ) {
      return request(options, {
        method: "GET",
        path: `/documents/versions/${encodeURIComponent(params.documentVersionId)}/chunks`,
        query: {
          limit: query.limit,
          organizationId: query.organizationId,
        },
      })
    },
    listEvidenceCitations(
      params: OperationPathParams<"listEvidenceCitations">,
      query: EvidenceCitationListQuery
    ) {
      return request(options, {
        method: "GET",
        path: `/evidence/claims/${encodeURIComponent(params.evidenceClaimId)}/citations`,
        query: {
          limit: query.limit,
          organizationId: query.organizationId,
        },
      })
    },
    listEvidenceClaims(query: EvidenceClaimListQuery) {
      return request(options, {
        method: "GET",
        path: "/evidence/claims",
        query: {
          limit: query.limit,
          organizationId: query.organizationId,
          sourceResourceId: query.sourceResourceId,
          sourceResourceType: query.sourceResourceType,
          supportStatus: query.supportStatus,
          workspaceId: query.workspaceId,
        },
      })
    },
    listExports(query: ExportListQuery) {
      return request(options, {
        method: "GET",
        path: "/exports",
        query: {
          limit: query.limit,
          organizationId: query.organizationId,
          workspaceId: query.workspaceId,
        },
      })
    },
    listConnectorExternalResources(query: ConnectorExternalResourceListQuery) {
      return request(options, {
        method: "GET",
        path: "/connectors/resources",
        query: {
          connectionId: query.connectionId,
          limit: query.limit,
          organizationId: query.organizationId,
          providerId: query.providerId,
          status: query.status,
        },
      })
    },
    fetchConnectorArtifact(
      params: OperationPathParams<"fetchConnectorArtifact">,
      body: FetchConnectorArtifactRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/connectors/resources/${encodeURIComponent(params.externalResourceId)}/artifact`,
      })
    },
    materializeConnectorArtifact(
      params: OperationPathParams<"materializeConnectorArtifact">,
      body: MaterializeConnectorArtifactRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/connectors/resources/${encodeURIComponent(params.externalResourceId)}/materialize`,
      })
    },
    parseTextDocumentVersion(
      params: OperationPathParams<"parseTextDocumentVersion">,
      body: ParseTextDocumentVersionRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/documents/versions/${encodeURIComponent(params.documentVersionId)}/parse/text`,
      })
    },
    parseUploadedTextDocumentVersion(
      params: OperationPathParams<"parseUploadedTextDocumentVersion">,
      body: ParseUploadedTextDocumentVersionRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/documents/versions/${encodeURIComponent(params.documentVersionId)}/parse/uploaded-text`,
      })
    },
    parseStorageBackedTextDocumentVersion(
      params: OperationPathParams<"parseStorageBackedTextDocumentVersion">,
      body: ParseStorageBackedTextDocumentVersionRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/documents/versions/${encodeURIComponent(params.documentVersionId)}/parse/storage-backed-text`,
      })
    },
    ready() {
      return request(options, {
        method: "GET",
        path: "/ready",
      })
    },
    recordAgentStep(params: OperationPathParams<"recordAgentStep">, body: RecordAgentStepRequest) {
      return request(options, {
        body,
        method: "POST",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}/steps`,
      })
    },
    recordAgentArtifact(
      params: OperationPathParams<"recordAgentArtifact">,
      body: RecordAgentArtifactRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}/artifacts`,
      })
    },
    recordAgentToolInvocation(
      params: OperationPathParams<"recordAgentToolInvocation">,
      body: RecordAgentToolInvocationRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}/tool-invocations`,
      })
    },
    postChatMessage(params: OperationPathParams<"postChatMessage">, body: PostChatMessageRequest) {
      return request(options, {
        body,
        method: "POST",
        path: `/chats/${encodeURIComponent(params.chatId)}/messages`,
      })
    },
    recordChatCitation(
      params: OperationPathParams<"recordChatCitation">,
      body: RecordChatCitationRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/chats/${encodeURIComponent(params.chatId)}/citations`,
      })
    },
    attachEvidenceCitation(
      params: OperationPathParams<"attachEvidenceCitation">,
      body: AttachEvidenceCitationRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/evidence/claims/${encodeURIComponent(params.evidenceClaimId)}/citations`,
      })
    },
    requestAgentApproval(
      params: OperationPathParams<"requestAgentApproval">,
      body: RequestAgentApprovalRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/agents/runs/${encodeURIComponent(params.agentRunId)}/approvals`,
      })
    },
    reserveTextDocumentUpload(
      params: OperationPathParams<"reserveTextDocumentUpload">,
      body: ReserveTextDocumentUploadRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/documents/${encodeURIComponent(params.documentId)}/versions/uploads/text/reserve`,
      })
    },
    resolveAgentApproval(
      params: OperationPathParams<"resolveAgentApproval">,
      body: ResolveAgentApprovalRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/agents/approvals/${encodeURIComponent(params.approvalRequestId)}/resolve`,
      })
    },
    startAgentRun(body: StartAgentRunRequest) {
      return request(options, {
        body,
        method: "POST",
        path: "/agents/runs",
      })
    },
    startConnectorSync(
      params: OperationPathParams<"startConnectorSync">,
      body: StartConnectorSyncRequest
    ) {
      return request(options, {
        body,
        method: "POST",
        path: `/connectors/connections/${encodeURIComponent(params.connectionId)}/sync`,
      })
    },
    startChatStream(params: OperationPathParams<"startChatStream">, body: StartChatStreamRequest) {
      return request(options, {
        body,
        method: "POST",
        path: `/chats/${encodeURIComponent(params.chatId)}/streams`,
      })
    },
    updateEvidenceSupportStatus(
      params: OperationPathParams<"updateEvidenceSupportStatus">,
      body: UpdateEvidenceSupportStatusRequest
    ) {
      return request(options, {
        body,
        method: "PATCH",
        path: `/evidence/claims/${encodeURIComponent(params.evidenceClaimId)}/support-status`,
      })
    },
  }
}

async function requestJson(
  clientOptions: JourneyApiClientOptions,
  requestOptions: JourneyApiRequestOptions
): Promise<unknown> {
  return Effect.runPromise(
    requestJsonEffect(clientOptions, requestOptions).pipe(
      Effect.catchTag("JourneyHttpError", (error) =>
        Effect.fail(
          new JourneyApiError(error.message, {
            body: error.body,
            method: error.method,
            requestId: error.requestId,
            status: error.status,
            url: error.url,
          })
        )
      )
    )
  )
}

function requestJsonEffect(
  clientOptions: JourneyApiClientOptions,
  requestOptions: JourneyApiRequestOptions
): JourneyApiClientEffect {
  return requestApiClientUnknownJsonEffect({
    apiKey: clientOptions.apiKey,
    baseUrl: clientOptions.baseUrl,
    body: requestOptions.body,
    method: requestOptions.method,
    path: requestOptions.path,
    query: requestOptions.query,
  } satisfies ApiClientRuntimeRequest).pipe(
    Effect.map((response) => response.data),
    Effect.mapError(toJourneyApiClientError)
  )
}

function toJourneyApiClientError(
  error: ApiClientRuntimeError
): JourneyDecodeError | JourneyHttpError {
  switch (error._tag) {
    case "ApiClientRuntimeFetchError":
      return new JourneyHttpError({
        body: "",
        message: `${error.method} ${error.target} failed before receiving an HTTP response.`,
        method: error.method,
        status: 0,
        url: error.target,
      })
    case "ApiClientRuntimeInvalidJsonResponseError":
      return new JourneyDecodeError({
        cause: error.body,
        label: `${error.method} ${error.target} response`,
      })
    case "ApiClientRuntimeRequestBodyError":
      return new JourneyDecodeError({
        cause: error.cause,
        label: `${error.method} ${error.target} request body`,
      })
    case "ApiClientRuntimeResponseReadError":
      return new JourneyDecodeError({
        cause: error.cause,
        label: `${error.method} ${error.target} response body`,
      })
    case "ApiClientRuntimeResponseStatusError":
      return new JourneyHttpError({
        body: error.bodyText,
        method: error.method,
        requestId: error.requestId,
        status: error.status,
        url: error.target,
      })
    case "ApiClientRuntimeUrlError":
      return new JourneyDecodeError({
        cause: error.cause,
        label: "journey request URL",
      })
  }
}
