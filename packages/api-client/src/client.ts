import { Effect } from "effect"

import type {
  OperationPathParams,
  OperationQuery,
  OperationRequestBody,
  OperationResponse,
} from "./index.js"
import type { operations } from "./openapi.generated.js"
import {
  requestApiClientJsonEffect,
  type ApiClientFetchLike,
  type ApiClientQuery,
  type ApiClientRequestMethod,
  type ApiClientRuntimeError,
  type ApiClientRuntimeJsonResponse,
} from "./runtime.js"

export type ApiClientOptions = {
  readonly apiKey?: string
  readonly baseUrl: string
  readonly fetch?: ApiClientFetchLike
}

export type ApiClientOperationSuccess<T> = {
  readonly data: T
  readonly ok: true
  readonly requestId: string | null
  readonly status: number
  readonly target: string
}

export type ApiClientOperationFailure = {
  readonly error: ApiClientOperationError
  readonly ok: false
  readonly requestId?: string | null
  readonly status?: number
  readonly target?: string
}

export type ApiClientOperationResult<T> = ApiClientOperationFailure | ApiClientOperationSuccess<T>

export type ApiClientOperationError = {
  readonly body?: unknown
  readonly bodyText?: string
  readonly cause?: unknown
  readonly message: string
  readonly method?: ApiClientRequestMethod
  readonly requestId?: string | null
  readonly status?: number
  readonly target?: string
  readonly type: ApiClientRuntimeError["_tag"]
}

export type ApiOperationEffect<T> = Effect.Effect<ApiClientOperationResult<T>>

export type ApiOperationsClient = {
  readonly agents: AgentsApiOperations
  readonly chats: ChatsApiOperations
  readonly connectors: ConnectorsApiOperations
  readonly documents: DocumentsApiOperations
  readonly evidence: EvidenceApiOperations
  readonly exports: ExportsApiOperations
  readonly workspaces: WorkspacesApiOperations
}

type OperationStatus<OperationId extends keyof operations> =
  keyof operations[OperationId]["responses"]

type OperationPromise<
  OperationId extends keyof operations,
  Status extends OperationStatus<OperationId>,
> = Promise<ApiClientOperationResult<OperationResponse<OperationId, Status>>>

type OperationEffect<
  OperationId extends keyof operations,
  Status extends OperationStatus<OperationId>,
> = ApiOperationEffect<OperationResponse<OperationId, Status>>

type OperationCall<
  Input,
  OperationId extends keyof operations,
  Status extends OperationStatus<OperationId>,
> = (input: Input) => OperationPromise<OperationId, Status>

type OperationEffectCall<
  Input,
  OperationId extends keyof operations,
  Status extends OperationStatus<OperationId>,
> = (input: Input) => OperationEffect<OperationId, Status>

export type WorkspacesApiOperations = {
  readonly create: (
    body: OperationRequestBody<"createWorkspace">
  ) => Promise<ApiClientOperationResult<OperationResponse<"createWorkspace", 201>>>
  readonly createEffect: (
    body: OperationRequestBody<"createWorkspace">
  ) => ApiOperationEffect<OperationResponse<"createWorkspace", 201>>
  readonly delete: (
    params: OperationPathParams<"deleteWorkspace">
  ) => Promise<ApiClientOperationResult<OperationResponse<"deleteWorkspace", 200>>>
  readonly deleteEffect: (
    params: OperationPathParams<"deleteWorkspace">
  ) => ApiOperationEffect<OperationResponse<"deleteWorkspace", 200>>
  readonly get: (
    params: OperationPathParams<"getWorkspace">
  ) => Promise<ApiClientOperationResult<OperationResponse<"getWorkspace", 200>>>
  readonly getEffect: (
    params: OperationPathParams<"getWorkspace">
  ) => ApiOperationEffect<OperationResponse<"getWorkspace", 200>>
  readonly list: (
    query?: OperationQuery<"listWorkspaces">
  ) => Promise<ApiClientOperationResult<OperationResponse<"listWorkspaces", 200>>>
  readonly listEffect: (
    query?: OperationQuery<"listWorkspaces">
  ) => ApiOperationEffect<OperationResponse<"listWorkspaces", 200>>
  readonly update: (
    input: OperationPathParams<"updateWorkspace"> & OperationRequestBody<"updateWorkspace">
  ) => Promise<ApiClientOperationResult<OperationResponse<"updateWorkspace", 200>>>
  readonly updateEffect: (
    input: OperationPathParams<"updateWorkspace"> & OperationRequestBody<"updateWorkspace">
  ) => ApiOperationEffect<OperationResponse<"updateWorkspace", 200>>
}

export type DocumentsApiOperations = {
  readonly create: (
    body: OperationRequestBody<"createDocument">
  ) => Promise<ApiClientOperationResult<OperationResponse<"createDocument", 201>>>
  readonly createEffect: (
    body: OperationRequestBody<"createDocument">
  ) => ApiOperationEffect<OperationResponse<"createDocument", 201>>
  readonly createTextVersion: (
    input: OperationPathParams<"createTextDocumentVersion"> &
      OperationRequestBody<"createTextDocumentVersion">
  ) => Promise<ApiClientOperationResult<OperationResponse<"createTextDocumentVersion", 201>>>
  readonly createTextVersionEffect: (
    input: OperationPathParams<"createTextDocumentVersion"> &
      OperationRequestBody<"createTextDocumentVersion">
  ) => ApiOperationEffect<OperationResponse<"createTextDocumentVersion", 201>>
  readonly createUploadedTextVersion: (
    input: OperationPathParams<"createUploadedTextDocumentVersion"> &
      OperationRequestBody<"createUploadedTextDocumentVersion">
  ) => Promise<
    ApiClientOperationResult<OperationResponse<"createUploadedTextDocumentVersion", 201>>
  >
  readonly createUploadedTextVersionEffect: (
    input: OperationPathParams<"createUploadedTextDocumentVersion"> &
      OperationRequestBody<"createUploadedTextDocumentVersion">
  ) => ApiOperationEffect<OperationResponse<"createUploadedTextDocumentVersion", 201>>
  readonly finalizeUploadedTextVersion: (
    input: OperationPathParams<"finalizeUploadedTextDocumentVersion"> &
      OperationRequestBody<"finalizeUploadedTextDocumentVersion">
  ) => Promise<
    ApiClientOperationResult<OperationResponse<"finalizeUploadedTextDocumentVersion", 201>>
  >
  readonly finalizeUploadedTextVersionEffect: (
    input: OperationPathParams<"finalizeUploadedTextDocumentVersion"> &
      OperationRequestBody<"finalizeUploadedTextDocumentVersion">
  ) => ApiOperationEffect<OperationResponse<"finalizeUploadedTextDocumentVersion", 201>>
  readonly listChunks: (
    input: OperationPathParams<"listDocumentVersionChunks"> &
      OperationQuery<"listDocumentVersionChunks">
  ) => Promise<ApiClientOperationResult<OperationResponse<"listDocumentVersionChunks", 200>>>
  readonly listChunksEffect: (
    input: OperationPathParams<"listDocumentVersionChunks"> &
      OperationQuery<"listDocumentVersionChunks">
  ) => ApiOperationEffect<OperationResponse<"listDocumentVersionChunks", 200>>
  readonly parseTextVersion: (
    input: OperationPathParams<"parseTextDocumentVersion"> &
      OperationRequestBody<"parseTextDocumentVersion">
  ) => Promise<ApiClientOperationResult<OperationResponse<"parseTextDocumentVersion", 200>>>
  readonly parseTextVersionEffect: (
    input: OperationPathParams<"parseTextDocumentVersion"> &
      OperationRequestBody<"parseTextDocumentVersion">
  ) => ApiOperationEffect<OperationResponse<"parseTextDocumentVersion", 200>>
  readonly parseUploadedTextVersion: (
    input: OperationPathParams<"parseUploadedTextDocumentVersion"> &
      OperationRequestBody<"parseUploadedTextDocumentVersion">
  ) => Promise<ApiClientOperationResult<OperationResponse<"parseUploadedTextDocumentVersion", 200>>>
  readonly parseUploadedTextVersionEffect: (
    input: OperationPathParams<"parseUploadedTextDocumentVersion"> &
      OperationRequestBody<"parseUploadedTextDocumentVersion">
  ) => ApiOperationEffect<OperationResponse<"parseUploadedTextDocumentVersion", 200>>
  readonly reserveTextUpload: (
    input: OperationPathParams<"reserveTextDocumentUpload"> &
      OperationRequestBody<"reserveTextDocumentUpload">
  ) => Promise<ApiClientOperationResult<OperationResponse<"reserveTextDocumentUpload", 201>>>
  readonly reserveTextUploadEffect: (
    input: OperationPathParams<"reserveTextDocumentUpload"> &
      OperationRequestBody<"reserveTextDocumentUpload">
  ) => ApiOperationEffect<OperationResponse<"reserveTextDocumentUpload", 201>>
}

export type EvidenceApiOperations = {
  readonly attachCitation: OperationCall<
    OperationPathParams<"attachEvidenceCitation"> & OperationRequestBody<"attachEvidenceCitation">,
    "attachEvidenceCitation",
    201
  >
  readonly attachCitationEffect: OperationEffectCall<
    OperationPathParams<"attachEvidenceCitation"> & OperationRequestBody<"attachEvidenceCitation">,
    "attachEvidenceCitation",
    201
  >
  readonly createClaim: OperationCall<
    OperationRequestBody<"createEvidenceClaim">,
    "createEvidenceClaim",
    201
  >
  readonly createClaimEffect: OperationEffectCall<
    OperationRequestBody<"createEvidenceClaim">,
    "createEvidenceClaim",
    201
  >
  readonly getClaim: OperationCall<
    OperationPathParams<"getEvidenceClaim"> & OperationQuery<"getEvidenceClaim">,
    "getEvidenceClaim",
    200
  >
  readonly getClaimBundle: OperationCall<
    OperationPathParams<"getEvidenceClaimBundle"> & OperationQuery<"getEvidenceClaimBundle">,
    "getEvidenceClaimBundle",
    200
  >
  readonly getClaimBundleEffect: OperationEffectCall<
    OperationPathParams<"getEvidenceClaimBundle"> & OperationQuery<"getEvidenceClaimBundle">,
    "getEvidenceClaimBundle",
    200
  >
  readonly getClaimEffect: OperationEffectCall<
    OperationPathParams<"getEvidenceClaim"> & OperationQuery<"getEvidenceClaim">,
    "getEvidenceClaim",
    200
  >
  readonly listCitations: OperationCall<
    OperationPathParams<"listEvidenceCitations"> & OperationQuery<"listEvidenceCitations">,
    "listEvidenceCitations",
    200
  >
  readonly listCitationsEffect: OperationEffectCall<
    OperationPathParams<"listEvidenceCitations"> & OperationQuery<"listEvidenceCitations">,
    "listEvidenceCitations",
    200
  >
  readonly listClaims: OperationCall<
    OperationQuery<"listEvidenceClaims">,
    "listEvidenceClaims",
    200
  >
  readonly listClaimsEffect: OperationEffectCall<
    OperationQuery<"listEvidenceClaims">,
    "listEvidenceClaims",
    200
  >
  readonly updateSupportStatus: OperationCall<
    OperationPathParams<"updateEvidenceSupportStatus"> &
      OperationRequestBody<"updateEvidenceSupportStatus">,
    "updateEvidenceSupportStatus",
    200
  >
  readonly updateSupportStatusEffect: OperationEffectCall<
    OperationPathParams<"updateEvidenceSupportStatus"> &
      OperationRequestBody<"updateEvidenceSupportStatus">,
    "updateEvidenceSupportStatus",
    200
  >
}

export type AgentsApiOperations = {
  readonly createProfile: OperationCall<
    OperationRequestBody<"createAgentProfile">,
    "createAgentProfile",
    201
  >
  readonly createProfileEffect: OperationEffectCall<
    OperationRequestBody<"createAgentProfile">,
    "createAgentProfile",
    201
  >
  readonly startRun: OperationCall<OperationRequestBody<"startAgentRun">, "startAgentRun", 201>
  readonly startRunEffect: OperationEffectCall<
    OperationRequestBody<"startAgentRun">,
    "startAgentRun",
    201
  >
  readonly listRuns: OperationCall<OperationQuery<"listAgentRuns">, "listAgentRuns", 200>
  readonly listRunsEffect: OperationEffectCall<
    OperationQuery<"listAgentRuns">,
    "listAgentRuns",
    200
  >
  readonly getRun: OperationCall<OperationPathParams<"getAgentRun">, "getAgentRun", 200>
  readonly getRunEffect: OperationEffectCall<OperationPathParams<"getAgentRun">, "getAgentRun", 200>
  readonly completeRun: OperationCall<
    OperationPathParams<"completeAgentRun">,
    "completeAgentRun",
    200
  >
  readonly completeRunEffect: OperationEffectCall<
    OperationPathParams<"completeAgentRun">,
    "completeAgentRun",
    200
  >
  readonly failRun: OperationCall<
    OperationPathParams<"failAgentRun"> & OperationRequestBody<"failAgentRun">,
    "failAgentRun",
    200
  >
  readonly failRunEffect: OperationEffectCall<
    OperationPathParams<"failAgentRun"> & OperationRequestBody<"failAgentRun">,
    "failAgentRun",
    200
  >
  readonly cancelRun: OperationCall<
    OperationPathParams<"cancelAgentRun"> & OperationRequestBody<"cancelAgentRun">,
    "cancelAgentRun",
    200
  >
  readonly cancelRunEffect: OperationEffectCall<
    OperationPathParams<"cancelAgentRun"> & OperationRequestBody<"cancelAgentRun">,
    "cancelAgentRun",
    200
  >
  readonly recordStep: OperationCall<
    OperationPathParams<"recordAgentStep"> & OperationRequestBody<"recordAgentStep">,
    "recordAgentStep",
    201
  >
  readonly recordStepEffect: OperationEffectCall<
    OperationPathParams<"recordAgentStep"> & OperationRequestBody<"recordAgentStep">,
    "recordAgentStep",
    201
  >
  readonly recordToolInvocation: OperationCall<
    OperationPathParams<"recordAgentToolInvocation"> &
      OperationRequestBody<"recordAgentToolInvocation">,
    "recordAgentToolInvocation",
    201
  >
  readonly recordToolInvocationEffect: OperationEffectCall<
    OperationPathParams<"recordAgentToolInvocation"> &
      OperationRequestBody<"recordAgentToolInvocation">,
    "recordAgentToolInvocation",
    201
  >
  readonly requestApproval: OperationCall<
    OperationPathParams<"requestAgentApproval"> & OperationRequestBody<"requestAgentApproval">,
    "requestAgentApproval",
    201
  >
  readonly requestApprovalEffect: OperationEffectCall<
    OperationPathParams<"requestAgentApproval"> & OperationRequestBody<"requestAgentApproval">,
    "requestAgentApproval",
    201
  >
  readonly requestToolApproval: OperationCall<
    OperationPathParams<"requestAgentToolApproval"> &
      OperationRequestBody<"requestAgentToolApproval">,
    "requestAgentToolApproval",
    201
  >
  readonly requestToolApprovalEffect: OperationEffectCall<
    OperationPathParams<"requestAgentToolApproval"> &
      OperationRequestBody<"requestAgentToolApproval">,
    "requestAgentToolApproval",
    201
  >
  readonly resolveApproval: OperationCall<
    OperationPathParams<"resolveAgentApproval"> & OperationRequestBody<"resolveAgentApproval">,
    "resolveAgentApproval",
    200
  >
  readonly resolveApprovalEffect: OperationEffectCall<
    OperationPathParams<"resolveAgentApproval"> & OperationRequestBody<"resolveAgentApproval">,
    "resolveAgentApproval",
    200
  >
  readonly recordArtifact: OperationCall<
    OperationPathParams<"recordAgentArtifact"> & OperationRequestBody<"recordAgentArtifact">,
    "recordAgentArtifact",
    201
  >
  readonly recordArtifactEffect: OperationEffectCall<
    OperationPathParams<"recordAgentArtifact"> & OperationRequestBody<"recordAgentArtifact">,
    "recordAgentArtifact",
    201
  >
}

export type ChatsApiOperations = {
  readonly create: OperationCall<OperationRequestBody<"createChat">, "createChat", 201>
  readonly createEffect: OperationEffectCall<OperationRequestBody<"createChat">, "createChat", 201>
  readonly list: OperationCall<OperationQuery<"listChats">, "listChats", 200>
  readonly listEffect: OperationEffectCall<OperationQuery<"listChats">, "listChats", 200>
  readonly get: OperationCall<OperationPathParams<"getChat">, "getChat", 200>
  readonly getEffect: OperationEffectCall<OperationPathParams<"getChat">, "getChat", 200>
  readonly archive: OperationCall<OperationPathParams<"archiveChat">, "archiveChat", 200>
  readonly archiveEffect: OperationEffectCall<
    OperationPathParams<"archiveChat">,
    "archiveChat",
    200
  >
  readonly addParticipant: OperationCall<
    OperationPathParams<"addChatParticipant"> & OperationRequestBody<"addChatParticipant">,
    "addChatParticipant",
    201
  >
  readonly addParticipantEffect: OperationEffectCall<
    OperationPathParams<"addChatParticipant"> & OperationRequestBody<"addChatParticipant">,
    "addChatParticipant",
    201
  >
  readonly postMessage: OperationCall<
    OperationPathParams<"postChatMessage"> & OperationRequestBody<"postChatMessage">,
    "postChatMessage",
    201
  >
  readonly postMessageEffect: OperationEffectCall<
    OperationPathParams<"postChatMessage"> & OperationRequestBody<"postChatMessage">,
    "postChatMessage",
    201
  >
  readonly listMessages: OperationCall<
    OperationPathParams<"listChatMessages">,
    "listChatMessages",
    200
  >
  readonly listMessagesEffect: OperationEffectCall<
    OperationPathParams<"listChatMessages">,
    "listChatMessages",
    200
  >
  readonly attachResource: OperationCall<
    OperationPathParams<"attachChatResource"> & OperationRequestBody<"attachChatResource">,
    "attachChatResource",
    201
  >
  readonly attachResourceEffect: OperationEffectCall<
    OperationPathParams<"attachChatResource"> & OperationRequestBody<"attachChatResource">,
    "attachChatResource",
    201
  >
  readonly recordCitation: OperationCall<
    OperationPathParams<"recordChatCitation"> & OperationRequestBody<"recordChatCitation">,
    "recordChatCitation",
    201
  >
  readonly recordCitationEffect: OperationEffectCall<
    OperationPathParams<"recordChatCitation"> & OperationRequestBody<"recordChatCitation">,
    "recordChatCitation",
    201
  >
  readonly startStream: OperationCall<
    OperationPathParams<"startChatStream"> & OperationRequestBody<"startChatStream">,
    "startChatStream",
    201
  >
  readonly startStreamEffect: OperationEffectCall<
    OperationPathParams<"startChatStream"> & OperationRequestBody<"startChatStream">,
    "startChatStream",
    201
  >
  readonly completeStream: OperationCall<
    OperationPathParams<"completeChatStream"> & OperationRequestBody<"completeChatStream">,
    "completeChatStream",
    200
  >
  readonly completeStreamEffect: OperationEffectCall<
    OperationPathParams<"completeChatStream"> & OperationRequestBody<"completeChatStream">,
    "completeChatStream",
    200
  >
  readonly failStream: OperationCall<
    OperationPathParams<"failChatStream"> & OperationRequestBody<"failChatStream">,
    "failChatStream",
    200
  >
  readonly failStreamEffect: OperationEffectCall<
    OperationPathParams<"failChatStream"> & OperationRequestBody<"failChatStream">,
    "failChatStream",
    200
  >
  readonly cancelStream: OperationCall<
    OperationPathParams<"cancelChatStream">,
    "cancelChatStream",
    200
  >
  readonly cancelStreamEffect: OperationEffectCall<
    OperationPathParams<"cancelChatStream">,
    "cancelChatStream",
    200
  >
}

export type ConnectorsApiOperations = {
  readonly createConnection: OperationCall<
    OperationRequestBody<"createConnectorConnection">,
    "createConnectorConnection",
    201
  >
  readonly createConnectionEffect: OperationEffectCall<
    OperationRequestBody<"createConnectorConnection">,
    "createConnectorConnection",
    201
  >
  readonly listConnections: OperationCall<
    OperationQuery<"listConnectorConnections">,
    "listConnectorConnections",
    200
  >
  readonly listConnectionsEffect: OperationEffectCall<
    OperationQuery<"listConnectorConnections">,
    "listConnectorConnections",
    200
  >
  readonly getConnection: OperationCall<
    OperationPathParams<"getConnectorConnection"> & OperationQuery<"getConnectorConnection">,
    "getConnectorConnection",
    200
  >
  readonly getConnectionEffect: OperationEffectCall<
    OperationPathParams<"getConnectorConnection"> & OperationQuery<"getConnectorConnection">,
    "getConnectorConnection",
    200
  >
  readonly checkConnectionHealth: OperationCall<
    OperationPathParams<"checkConnectorConnectionHealth"> &
      OperationRequestBody<"checkConnectorConnectionHealth">,
    "checkConnectorConnectionHealth",
    200
  >
  readonly checkConnectionHealthEffect: OperationEffectCall<
    OperationPathParams<"checkConnectorConnectionHealth"> &
      OperationRequestBody<"checkConnectorConnectionHealth">,
    "checkConnectorConnectionHealth",
    200
  >
  readonly startSync: OperationCall<
    OperationPathParams<"startConnectorSync"> & OperationRequestBody<"startConnectorSync">,
    "startConnectorSync",
    201
  >
  readonly startSyncEffect: OperationEffectCall<
    OperationPathParams<"startConnectorSync"> & OperationRequestBody<"startConnectorSync">,
    "startConnectorSync",
    201
  >
  readonly listExternalResources: OperationCall<
    OperationQuery<"listConnectorExternalResources">,
    "listConnectorExternalResources",
    200
  >
  readonly listExternalResourcesEffect: OperationEffectCall<
    OperationQuery<"listConnectorExternalResources">,
    "listConnectorExternalResources",
    200
  >
  readonly fetchArtifact: OperationCall<
    OperationPathParams<"fetchConnectorArtifact"> & OperationRequestBody<"fetchConnectorArtifact">,
    "fetchConnectorArtifact",
    201
  >
  readonly fetchArtifactEffect: OperationEffectCall<
    OperationPathParams<"fetchConnectorArtifact"> & OperationRequestBody<"fetchConnectorArtifact">,
    "fetchConnectorArtifact",
    201
  >
  readonly materializeArtifact: OperationCall<
    OperationPathParams<"materializeConnectorArtifact"> &
      OperationRequestBody<"materializeConnectorArtifact">,
    "materializeConnectorArtifact",
    201
  >
  readonly materializeArtifactEffect: OperationEffectCall<
    OperationPathParams<"materializeConnectorArtifact"> &
      OperationRequestBody<"materializeConnectorArtifact">,
    "materializeConnectorArtifact",
    201
  >
}

export type ExportsApiOperations = {
  readonly create: OperationCall<OperationRequestBody<"createExport">, "createExport", 201>
  readonly createEffect: OperationEffectCall<
    OperationRequestBody<"createExport">,
    "createExport",
    201
  >
  readonly list: OperationCall<OperationQuery<"listExports">, "listExports", 200>
  readonly listEffect: OperationEffectCall<OperationQuery<"listExports">, "listExports", 200>
  readonly get: OperationCall<
    OperationPathParams<"getExport"> & OperationQuery<"getExport">,
    "getExport",
    200
  >
  readonly getEffect: OperationEffectCall<
    OperationPathParams<"getExport"> & OperationQuery<"getExport">,
    "getExport",
    200
  >
  readonly complete: OperationCall<
    OperationPathParams<"completeExport"> & OperationRequestBody<"completeExport">,
    "completeExport",
    200
  >
  readonly completeEffect: OperationEffectCall<
    OperationPathParams<"completeExport"> & OperationRequestBody<"completeExport">,
    "completeExport",
    200
  >
  readonly fail: OperationCall<
    OperationPathParams<"failExport"> & OperationRequestBody<"failExport">,
    "failExport",
    200
  >
  readonly failEffect: OperationEffectCall<
    OperationPathParams<"failExport"> & OperationRequestBody<"failExport">,
    "failExport",
    200
  >
}

type ApiOperationRequest = {
  readonly body?: unknown
  readonly method: ApiClientRequestMethod
  readonly path: string
  readonly query?: Record<string, unknown>
}

export function createApiOperationsClient(options: ApiClientOptions): ApiOperationsClient {
  const requestEffect = <T>(request: ApiOperationRequest): ApiOperationEffect<T> =>
    requestApiOperationResultEffect<T>({
      apiKey: options.apiKey,
      baseUrl: options.baseUrl,
      body: request.body,
      fetch: options.fetch,
      method: request.method,
      path: request.path,
      query: toApiClientQuery(request.query),
    })

  const listWorkspacesEffect: WorkspacesApiOperations["listEffect"] = (query = {}) =>
    requestEffect({
      method: "GET",
      path: "/workspaces",
      query,
    })
  const createWorkspaceEffect: WorkspacesApiOperations["createEffect"] = (body) =>
    requestEffect({
      body,
      method: "POST",
      path: "/workspaces",
    })
  const getWorkspaceEffect: WorkspacesApiOperations["getEffect"] = (params) =>
    requestEffect({
      method: "GET",
      path: workspacePath(params.workspaceId),
    })
  const updateWorkspaceEffect: WorkspacesApiOperations["updateEffect"] = (input) =>
    requestEffect({
      body: withoutKeys(input, ["workspaceId"]),
      method: "PATCH",
      path: workspacePath(input.workspaceId),
    })
  const deleteWorkspaceEffect: WorkspacesApiOperations["deleteEffect"] = (params) =>
    requestEffect({
      method: "DELETE",
      path: workspacePath(params.workspaceId),
    })

  const createDocumentEffect: DocumentsApiOperations["createEffect"] = (body) =>
    requestEffect({
      body,
      method: "POST",
      path: "/documents",
    })
  const createTextVersionEffect: DocumentsApiOperations["createTextVersionEffect"] = (input) =>
    requestEffect({
      body: withoutKeys(input, ["documentId"]),
      method: "POST",
      path: documentTextVersionPath(input.documentId),
    })
  const reserveTextUploadEffect: DocumentsApiOperations["reserveTextUploadEffect"] = (input) =>
    requestEffect({
      body: withoutKeys(input, ["documentId"]),
      method: "POST",
      path: documentTextUploadReservePath(input.documentId),
    })
  const createUploadedTextVersionEffect: DocumentsApiOperations["createUploadedTextVersionEffect"] =
    (input) =>
      requestEffect({
        body: withoutKeys(input, ["documentId"]),
        method: "POST",
        path: documentTextUploadPath(input.documentId),
      })
  const finalizeUploadedTextVersionEffect: DocumentsApiOperations["finalizeUploadedTextVersionEffect"] =
    (input) =>
      requestEffect({
        body: withoutKeys(input, ["documentId"]),
        method: "POST",
        path: documentTextUploadFinalizePath(input.documentId),
      })
  const parseTextVersionEffect: DocumentsApiOperations["parseTextVersionEffect"] = (input) =>
    requestEffect({
      body: withoutKeys(input, ["documentVersionId"]),
      method: "POST",
      path: textVersionParsePath(input.documentVersionId),
    })
  const parseUploadedTextVersionEffect: DocumentsApiOperations["parseUploadedTextVersionEffect"] = (
    input
  ) =>
    requestEffect({
      body: withoutKeys(input, ["documentVersionId"]),
      method: "POST",
      path: uploadedTextVersionParsePath(input.documentVersionId),
    })
  const listChunksEffect: DocumentsApiOperations["listChunksEffect"] = (input) =>
    requestEffect({
      method: "GET",
      path: documentChunksPath(input.documentVersionId),
      query: withoutKeys(input, ["documentVersionId"]),
    })

  const createEvidenceClaimEffect: EvidenceApiOperations["createClaimEffect"] = (body) =>
    requestEffect({
      body,
      method: "POST",
      path: "/evidence/claims",
    })
  const listEvidenceClaimsEffect: EvidenceApiOperations["listClaimsEffect"] = (query) =>
    requestEffect({
      method: "GET",
      path: "/evidence/claims",
      query,
    })
  const getEvidenceClaimEffect: EvidenceApiOperations["getClaimEffect"] = (input) =>
    requestEffect({
      method: "GET",
      path: evidenceClaimPath(input.evidenceClaimId),
      query: withoutKeys(input, ["evidenceClaimId"]),
    })
  const getEvidenceClaimBundleEffect: EvidenceApiOperations["getClaimBundleEffect"] = (input) =>
    requestEffect({
      method: "GET",
      path: `${evidenceClaimPath(input.evidenceClaimId)}/bundle`,
      query: withoutKeys(input, ["evidenceClaimId"]),
    })
  const attachEvidenceCitationEffect: EvidenceApiOperations["attachCitationEffect"] = (input) =>
    requestEffect({
      body: withoutKeys(input, ["evidenceClaimId"]),
      method: "POST",
      path: `${evidenceClaimPath(input.evidenceClaimId)}/citations`,
    })
  const listEvidenceCitationsEffect: EvidenceApiOperations["listCitationsEffect"] = (input) =>
    requestEffect({
      method: "GET",
      path: `${evidenceClaimPath(input.evidenceClaimId)}/citations`,
      query: withoutKeys(input, ["evidenceClaimId"]),
    })
  const updateEvidenceSupportStatusEffect: EvidenceApiOperations["updateSupportStatusEffect"] = (
    input
  ) =>
    requestEffect({
      body: withoutKeys(input, ["evidenceClaimId"]),
      method: "PATCH",
      path: `${evidenceClaimPath(input.evidenceClaimId)}/support-status`,
    })
  const agentRunActionEffect = <T>(
    input: {
      readonly agentRunId: string
    } & Record<string, unknown>,
    action: "cancel" | "complete" | "fail"
  ): ApiOperationEffect<T> =>
    requestEffect<T>({
      body: action === "complete" ? undefined : withoutKeys(input, ["agentRunId"]),
      method: "POST",
      path: `${agentRunPath(input.agentRunId)}/${action}`,
    })
  const agentRunNestedEffect = <T>(
    input: {
      readonly agentRunId: string
    } & Record<string, unknown>,
    segment: "approvals" | "artifacts" | "steps" | "tool-approvals" | "tool-invocations"
  ): ApiOperationEffect<T> =>
    requestEffect<T>({
      body: withoutKeys(input, ["agentRunId"]),
      method: "POST",
      path: `${agentRunPath(input.agentRunId)}/${segment}`,
    })
  const chatActionEffect = <T>(
    input: {
      readonly chatId: string
    },
    action: "archive"
  ): ApiOperationEffect<T> =>
    requestEffect<T>({
      method: "POST",
      path: `${chatPath(input.chatId)}/${action}`,
    })
  const chatNestedEffect = <T>(
    input: {
      readonly chatId: string
    } & Record<string, unknown>,
    segment: "attachments" | "citations" | "messages" | "participants" | "streams"
  ): ApiOperationEffect<T> =>
    requestEffect<T>({
      body: withoutKeys(input, ["chatId"]),
      method: "POST",
      path: `${chatPath(input.chatId)}/${segment}`,
    })
  const chatStreamActionEffect = <T>(
    input: {
      readonly chatId: string
      readonly streamId: string
    } & Record<string, unknown>,
    action: "cancel" | "complete" | "fail"
  ): ApiOperationEffect<T> =>
    requestEffect<T>({
      body: action === "cancel" ? undefined : withoutKeys(input, ["chatId", "streamId"]),
      method: "POST",
      path: `${chatPath(input.chatId)}/streams/${encodeURIComponent(input.streamId)}/${action}`,
    })
  const connectorConnectionActionEffect = <T, TInput extends Record<string, unknown>>(
    input: TInput & {
      readonly connectionId: string
    },
    segment: "health-check" | "sync",
    keys: readonly (keyof TInput | "connectionId")[]
  ): ApiOperationEffect<T> =>
    requestEffect<T>({
      body: withoutKeys(input, keys),
      method: "POST",
      path: `${connectorConnectionPath(input.connectionId)}/${segment}`,
    })
  const connectorResourceActionEffect = <T, TInput extends Record<string, unknown>>(
    input: TInput & {
      readonly externalResourceId: string
    },
    segment: "artifact" | "materialize",
    keys: readonly (keyof TInput | "externalResourceId")[]
  ): ApiOperationEffect<T> =>
    requestEffect<T>({
      body: withoutKeys(input, keys),
      method: "POST",
      path: `${connectorResourcePath(input.externalResourceId)}/${segment}`,
    })
  const exportActionEffect = <T>(
    input: {
      readonly exportId: string
    } & Record<string, unknown>,
    action: "complete" | "fail"
  ): ApiOperationEffect<T> =>
    requestEffect<T>({
      body: withoutKeys(input, ["exportId"]),
      method: "POST",
      path: `${exportPath(input.exportId)}/${action}`,
    })

  return {
    agents: {
      cancelRun: (input) => Effect.runPromise(agentRunActionEffect(input, "cancel")),
      cancelRunEffect: (input) => agentRunActionEffect(input, "cancel"),
      completeRun: (params) => Effect.runPromise(agentRunActionEffect(params, "complete")),
      completeRunEffect: (params) => agentRunActionEffect(params, "complete"),
      createProfile: (body) =>
        Effect.runPromise(requestEffect({ body, method: "POST", path: "/agents/profiles" })),
      createProfileEffect: (body) =>
        requestEffect({ body, method: "POST", path: "/agents/profiles" }),
      failRun: (input) => Effect.runPromise(agentRunActionEffect(input, "fail")),
      failRunEffect: (input) => agentRunActionEffect(input, "fail"),
      getRun: (params) =>
        Effect.runPromise(requestEffect({ method: "GET", path: agentRunPath(params.agentRunId) })),
      getRunEffect: (params) =>
        requestEffect({ method: "GET", path: agentRunPath(params.agentRunId) }),
      listRuns: (query) =>
        Effect.runPromise(requestEffect({ method: "GET", path: "/agents/runs", query })),
      listRunsEffect: (query) => requestEffect({ method: "GET", path: "/agents/runs", query }),
      recordArtifact: (input) => Effect.runPromise(agentRunNestedEffect(input, "artifacts")),
      recordArtifactEffect: (input) => agentRunNestedEffect(input, "artifacts"),
      recordStep: (input) => Effect.runPromise(agentRunNestedEffect(input, "steps")),
      recordStepEffect: (input) => agentRunNestedEffect(input, "steps"),
      recordToolInvocation: (input) =>
        Effect.runPromise(agentRunNestedEffect(input, "tool-invocations")),
      recordToolInvocationEffect: (input) => agentRunNestedEffect(input, "tool-invocations"),
      requestApproval: (input) => Effect.runPromise(agentRunNestedEffect(input, "approvals")),
      requestApprovalEffect: (input) => agentRunNestedEffect(input, "approvals"),
      requestToolApproval: (input) =>
        Effect.runPromise(agentRunNestedEffect(input, "tool-approvals")),
      requestToolApprovalEffect: (input) => agentRunNestedEffect(input, "tool-approvals"),
      resolveApproval: (input) =>
        Effect.runPromise(
          requestEffect({
            body: withoutKeys(input, ["approvalRequestId"]),
            method: "POST",
            path: `/agents/approvals/${encodeURIComponent(input.approvalRequestId)}/resolve`,
          })
        ),
      resolveApprovalEffect: (input) =>
        requestEffect({
          body: withoutKeys(input, ["approvalRequestId"]),
          method: "POST",
          path: `/agents/approvals/${encodeURIComponent(input.approvalRequestId)}/resolve`,
        }),
      startRun: (body) =>
        Effect.runPromise(requestEffect({ body, method: "POST", path: "/agents/runs" })),
      startRunEffect: (body) => requestEffect({ body, method: "POST", path: "/agents/runs" }),
    },
    chats: {
      addParticipant: (input) => Effect.runPromise(chatNestedEffect(input, "participants")),
      addParticipantEffect: (input) => chatNestedEffect(input, "participants"),
      archive: (params) => Effect.runPromise(chatActionEffect(params, "archive")),
      archiveEffect: (params) => chatActionEffect(params, "archive"),
      attachResource: (input) => Effect.runPromise(chatNestedEffect(input, "attachments")),
      attachResourceEffect: (input) => chatNestedEffect(input, "attachments"),
      cancelStream: (params) => Effect.runPromise(chatStreamActionEffect(params, "cancel")),
      cancelStreamEffect: (params) => chatStreamActionEffect(params, "cancel"),
      completeStream: (input) => Effect.runPromise(chatStreamActionEffect(input, "complete")),
      completeStreamEffect: (input) => chatStreamActionEffect(input, "complete"),
      create: (body) => Effect.runPromise(requestEffect({ body, method: "POST", path: "/chats" })),
      createEffect: (body) => requestEffect({ body, method: "POST", path: "/chats" }),
      failStream: (input) => Effect.runPromise(chatStreamActionEffect(input, "fail")),
      failStreamEffect: (input) => chatStreamActionEffect(input, "fail"),
      get: (params) =>
        Effect.runPromise(requestEffect({ method: "GET", path: chatPath(params.chatId) })),
      getEffect: (params) => requestEffect({ method: "GET", path: chatPath(params.chatId) }),
      list: (query) => Effect.runPromise(requestEffect({ method: "GET", path: "/chats", query })),
      listEffect: (query) => requestEffect({ method: "GET", path: "/chats", query }),
      listMessages: (params) =>
        Effect.runPromise(
          requestEffect({ method: "GET", path: `${chatPath(params.chatId)}/messages` })
        ),
      listMessagesEffect: (params) =>
        requestEffect({ method: "GET", path: `${chatPath(params.chatId)}/messages` }),
      postMessage: (input) => Effect.runPromise(chatNestedEffect(input, "messages")),
      postMessageEffect: (input) => chatNestedEffect(input, "messages"),
      recordCitation: (input) => Effect.runPromise(chatNestedEffect(input, "citations")),
      recordCitationEffect: (input) => chatNestedEffect(input, "citations"),
      startStream: (input) => Effect.runPromise(chatNestedEffect(input, "streams")),
      startStreamEffect: (input) => chatNestedEffect(input, "streams"),
    },
    connectors: {
      checkConnectionHealth: (input) =>
        Effect.runPromise(connectorConnectionActionEffect(input, "health-check", ["connectionId"])),
      checkConnectionHealthEffect: (input) =>
        connectorConnectionActionEffect(input, "health-check", ["connectionId"]),
      createConnection: (body) =>
        Effect.runPromise(requestEffect({ body, method: "POST", path: "/connectors/connections" })),
      createConnectionEffect: (body) =>
        requestEffect({ body, method: "POST", path: "/connectors/connections" }),
      fetchArtifact: (input) =>
        Effect.runPromise(connectorResourceActionEffect(input, "artifact", ["externalResourceId"])),
      fetchArtifactEffect: (input) =>
        connectorResourceActionEffect(input, "artifact", ["externalResourceId"]),
      getConnection: (input) =>
        Effect.runPromise(
          requestEffect({
            method: "GET",
            path: connectorConnectionPath(input.connectionId),
            query: withoutKeys(input, ["connectionId"]),
          })
        ),
      getConnectionEffect: (input) =>
        requestEffect({
          method: "GET",
          path: connectorConnectionPath(input.connectionId),
          query: withoutKeys(input, ["connectionId"]),
        }),
      listConnections: (query) =>
        Effect.runPromise(requestEffect({ method: "GET", path: "/connectors/connections", query })),
      listConnectionsEffect: (query) =>
        requestEffect({ method: "GET", path: "/connectors/connections", query }),
      listExternalResources: (query) =>
        Effect.runPromise(requestEffect({ method: "GET", path: "/connectors/resources", query })),
      listExternalResourcesEffect: (query) =>
        requestEffect({ method: "GET", path: "/connectors/resources", query }),
      materializeArtifact: (input) =>
        Effect.runPromise(
          connectorResourceActionEffect(input, "materialize", ["externalResourceId"])
        ),
      materializeArtifactEffect: (input) =>
        connectorResourceActionEffect(input, "materialize", ["externalResourceId"]),
      startSync: (input) =>
        Effect.runPromise(connectorConnectionActionEffect(input, "sync", ["connectionId"])),
      startSyncEffect: (input) => connectorConnectionActionEffect(input, "sync", ["connectionId"]),
    },
    documents: {
      create: (body) => Effect.runPromise(createDocumentEffect(body)),
      createEffect: createDocumentEffect,
      createTextVersion: (input) => Effect.runPromise(createTextVersionEffect(input)),
      createTextVersionEffect,
      createUploadedTextVersion: (input) =>
        Effect.runPromise(createUploadedTextVersionEffect(input)),
      createUploadedTextVersionEffect,
      finalizeUploadedTextVersion: (input) =>
        Effect.runPromise(finalizeUploadedTextVersionEffect(input)),
      finalizeUploadedTextVersionEffect,
      listChunks: (input) => Effect.runPromise(listChunksEffect(input)),
      listChunksEffect,
      parseTextVersion: (input) => Effect.runPromise(parseTextVersionEffect(input)),
      parseTextVersionEffect,
      parseUploadedTextVersion: (input) => Effect.runPromise(parseUploadedTextVersionEffect(input)),
      parseUploadedTextVersionEffect,
      reserveTextUpload: (input) => Effect.runPromise(reserveTextUploadEffect(input)),
      reserveTextUploadEffect,
    },
    evidence: {
      attachCitation: (input) => Effect.runPromise(attachEvidenceCitationEffect(input)),
      attachCitationEffect: attachEvidenceCitationEffect,
      createClaim: (body) => Effect.runPromise(createEvidenceClaimEffect(body)),
      createClaimEffect: createEvidenceClaimEffect,
      getClaim: (input) => Effect.runPromise(getEvidenceClaimEffect(input)),
      getClaimBundle: (input) => Effect.runPromise(getEvidenceClaimBundleEffect(input)),
      getClaimBundleEffect: getEvidenceClaimBundleEffect,
      getClaimEffect: getEvidenceClaimEffect,
      listCitations: (input) => Effect.runPromise(listEvidenceCitationsEffect(input)),
      listCitationsEffect: listEvidenceCitationsEffect,
      listClaims: (query) => Effect.runPromise(listEvidenceClaimsEffect(query)),
      listClaimsEffect: listEvidenceClaimsEffect,
      updateSupportStatus: (input) => Effect.runPromise(updateEvidenceSupportStatusEffect(input)),
      updateSupportStatusEffect: updateEvidenceSupportStatusEffect,
    },
    exports: {
      complete: (input) => Effect.runPromise(exportActionEffect(input, "complete")),
      completeEffect: (input) => exportActionEffect(input, "complete"),
      create: (body) =>
        Effect.runPromise(requestEffect({ body, method: "POST", path: "/exports" })),
      createEffect: (body) => requestEffect({ body, method: "POST", path: "/exports" }),
      fail: (input) => Effect.runPromise(exportActionEffect(input, "fail")),
      failEffect: (input) => exportActionEffect(input, "fail"),
      get: (input) =>
        Effect.runPromise(
          requestEffect({
            method: "GET",
            path: exportPath(input.exportId),
            query: withoutKeys(input, ["exportId"]),
          })
        ),
      getEffect: (input) =>
        requestEffect({
          method: "GET",
          path: exportPath(input.exportId),
          query: withoutKeys(input, ["exportId"]),
        }),
      list: (query) => Effect.runPromise(requestEffect({ method: "GET", path: "/exports", query })),
      listEffect: (query) => requestEffect({ method: "GET", path: "/exports", query }),
    },
    workspaces: {
      create: (body) => Effect.runPromise(createWorkspaceEffect(body)),
      createEffect: createWorkspaceEffect,
      delete: (params) => Effect.runPromise(deleteWorkspaceEffect(params)),
      deleteEffect: deleteWorkspaceEffect,
      get: (params) => Effect.runPromise(getWorkspaceEffect(params)),
      getEffect: getWorkspaceEffect,
      list: (query) => Effect.runPromise(listWorkspacesEffect(query)),
      listEffect: listWorkspacesEffect,
      update: (input) => Effect.runPromise(updateWorkspaceEffect(input)),
      updateEffect: updateWorkspaceEffect,
    },
  }
}

export function requestApiOperationResult<T>(
  options: ApiClientOptions & ApiOperationRequest
): Promise<ApiClientOperationResult<T>> {
  return Effect.runPromise(requestApiOperationResultEffect(options))
}

export const requestApiOperationResultEffect = Effect.fn("apiClient.operation.requestResult")(
  function* <T>(options: ApiClientOptions & ApiOperationRequest) {
    return yield* Effect.match(
      requestApiClientJsonEffect<T>({
        apiKey: options.apiKey,
        baseUrl: options.baseUrl,
        body: options.body,
        fetch: options.fetch,
        method: options.method,
        path: options.path,
        query: toApiClientQuery(options.query),
      }),
      {
        onFailure: (error): ApiClientOperationResult<T> => {
          const normalized = toApiClientOperationError(error)

          return {
            error: normalized,
            ok: false,
            requestId: normalized.requestId,
            status: normalized.status,
            target: normalized.target,
          }
        },
        onSuccess: (response): ApiClientOperationResult<T> => toApiClientOperationSuccess(response),
      }
    )
  }
)

function toApiClientOperationSuccess<T>(
  response: ApiClientRuntimeJsonResponse<T>
): ApiClientOperationSuccess<T> {
  return {
    data: response.data,
    ok: true,
    requestId: response.requestId,
    status: response.status,
    target: response.target,
  }
}

function toApiClientOperationError(error: ApiClientRuntimeError): ApiClientOperationError {
  switch (error._tag) {
    case "ApiClientRuntimeFetchError":
      return {
        cause: error.cause,
        message: error.message,
        method: error.method,
        target: error.target,
        type: error._tag,
      }
    case "ApiClientRuntimeInvalidJsonResponseError":
      return {
        body: error.body,
        message: error.message,
        method: error.method,
        requestId: error.requestId,
        status: error.status,
        target: error.target,
        type: error._tag,
      }
    case "ApiClientRuntimeRequestBodyError":
      return {
        cause: error.cause,
        message: error.message,
        method: error.method,
        target: error.target,
        type: error._tag,
      }
    case "ApiClientRuntimeResponseReadError":
      return {
        cause: error.cause,
        message: error.message,
        method: error.method,
        target: error.target,
        type: error._tag,
      }
    case "ApiClientRuntimeResponseStatusError":
      return {
        body: error.body,
        bodyText: error.bodyText,
        message: error.message,
        method: error.method,
        requestId: error.requestId,
        status: error.status,
        target: error.target,
        type: error._tag,
      }
    case "ApiClientRuntimeUrlError":
      return {
        cause: error.cause,
        message: error.message,
        type: error._tag,
      }
  }
}

function toApiClientQuery(query: Record<string, unknown> | undefined): ApiClientQuery {
  const output: ApiClientQuery = {}

  for (const [key, value] of Object.entries(query ?? {})) {
    if (
      value === undefined ||
      typeof value === "boolean" ||
      typeof value === "number" ||
      typeof value === "string"
    ) {
      output[key] = value
    }
  }

  return output
}

function withoutKeys<const T extends Record<string, unknown>, const K extends keyof T>(
  input: T,
  keys: readonly K[]
): Omit<T, K> {
  const output = {
    ...input,
  }

  for (const key of keys) {
    delete output[key]
  }

  return output
}

function workspacePath(workspaceId: string): string {
  return `/workspaces/${encodeURIComponent(workspaceId)}`
}

function documentTextVersionPath(documentId: string): string {
  return `/documents/${encodeURIComponent(documentId)}/versions/text`
}

function documentTextUploadReservePath(documentId: string): string {
  return `/documents/${encodeURIComponent(documentId)}/versions/uploads/text/reserve`
}

function documentTextUploadPath(documentId: string): string {
  return `/documents/${encodeURIComponent(documentId)}/versions/uploads/text`
}

function documentTextUploadFinalizePath(documentId: string): string {
  return `/documents/${encodeURIComponent(documentId)}/versions/uploads/text/finalize`
}

function textVersionParsePath(documentVersionId: string): string {
  return `/documents/versions/${encodeURIComponent(documentVersionId)}/parse/text`
}

function uploadedTextVersionParsePath(documentVersionId: string): string {
  return `/documents/versions/${encodeURIComponent(documentVersionId)}/parse/uploaded-text`
}

function documentChunksPath(documentVersionId: string): string {
  return `/documents/versions/${encodeURIComponent(documentVersionId)}/chunks`
}

function evidenceClaimPath(evidenceClaimId: string): string {
  return `/evidence/claims/${encodeURIComponent(evidenceClaimId)}`
}

function agentRunPath(agentRunId: string): string {
  return `/agents/runs/${encodeURIComponent(agentRunId)}`
}

function chatPath(chatId: string): string {
  return `/chats/${encodeURIComponent(chatId)}`
}

function connectorConnectionPath(connectionId: string): string {
  return `/connectors/connections/${encodeURIComponent(connectionId)}`
}

function connectorResourcePath(externalResourceId: string): string {
  return `/connectors/resources/${encodeURIComponent(externalResourceId)}`
}

function exportPath(exportId: string): string {
  return `/exports/${encodeURIComponent(exportId)}`
}
