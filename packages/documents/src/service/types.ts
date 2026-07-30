import type { AccessActorInput, AccessPermissionGrant } from "@repo/access"
import type { AuditService } from "@repo/audit"
import type { StorageProviderError, StorageService } from "@repo/storage/core"
import type { Effect } from "effect"

import type { DocumentsAuditContext } from "../audit/index.js"
import type { DocumentSourceType } from "../documents.js"
import type { DocumentsServiceError } from "../errors.js"
import type { DocumentParseSourceSpan } from "../parser.js"
import type {
  DocumentChunkRecord,
  DocumentParseRunRecord,
  DocumentRecord,
  DocumentSourceSpanRecord,
  DocumentVersionRecord,
  DocumentsRepository,
} from "../repository.js"
import type { RunDocumentsLifecycleTransactionEffect } from "./transactions/types.js"

export type { RunDocumentsLifecycleTransactionEffect } from "./transactions/types.js"

export type DocumentsHealth = {
  readonly ok: true
  readonly packageName: string
}

export type DocumentsAccessAuthorizationInput = {
  readonly actor: AccessActorInput
  readonly allowedActionIds?: readonly string[]
  readonly permissionGrants?: readonly AccessPermissionGrant[]
}

export type CreateDocumentInput = {
  readonly authorization: DocumentsAccessAuthorizationInput
  readonly createdByUserId?: string | null
  readonly description?: string | null
  readonly organizationId: string
  readonly sourceType: DocumentSourceType
  readonly title: string
} & DocumentsAuditContext

export type CreateDocumentVersionInput = {
  readonly authorization: DocumentsAccessAuthorizationInput
  readonly byteSize?: number
  readonly checksumSha256?: string | null
  readonly contentType: string
  readonly documentId: string
  readonly organizationId: string
  readonly originalFilename?: string | null
  readonly sourceType: DocumentSourceType
  readonly storageObjectId?: string | null
} & DocumentsAuditContext

export type StorageBackedDocumentVersionSourceType = Extract<
  DocumentSourceType,
  "connector" | "upload"
>

export type CreateStorageBackedDocumentVersionInput = {
  readonly actionId?:
    | "documents.version.create"
    | "documents.version.upload.text.create"
    | "documents.version.upload.text.finalize"
  readonly authorization: DocumentsAccessAuthorizationInput
  readonly documentId: string
  readonly organizationId: string
  readonly sourceType: StorageBackedDocumentVersionSourceType
  readonly storageObjectId: string
} & DocumentsAuditContext

export type CreateUploadDocumentVersionInput = {
  readonly actionId?:
    | "documents.version.upload.text.create"
    | "documents.version.upload.text.finalize"
  readonly authorization: DocumentsAccessAuthorizationInput
  readonly documentId: string
  readonly organizationId: string
  readonly storageObjectId: string
} & DocumentsAuditContext

export type GetDocumentInput = {
  readonly documentId: string
  readonly organizationId: string
}

export type GetDocumentVersionInput = {
  readonly documentVersionId: string
  readonly organizationId: string
}

export type GetDocumentChunkInput = {
  readonly documentChunkId: string
  readonly organizationId: string
}

export type GetDocumentSourceSpanInput = {
  readonly documentSourceSpanId: string
  readonly organizationId: string
}

export type ListDocumentsInput = {
  readonly limit?: number
  readonly organizationId: string
}

export type StartParseRunInput = {
  readonly actionId?:
    | "documents.version.parse"
    | "documents.version.storage.text.parse"
    | "documents.version.upload.text.parse"
  readonly authorization: DocumentsAccessAuthorizationInput
  readonly documentVersionId: string
  readonly organizationId: string
  readonly parserType: string
} & DocumentsAuditContext

export type CompleteParseRunChunkInput = {
  readonly contentHash?: string | null
  readonly contentText: string
  readonly sourceSpans?: readonly DocumentParseSourceSpan[]
  readonly tokenCount?: number | null
}

export type CompleteParseRunInput = {
  readonly actionId?:
    | "documents.version.parse"
    | "documents.version.storage.text.parse"
    | "documents.version.upload.text.parse"
  readonly authorization: DocumentsAccessAuthorizationInput
  readonly chunks: readonly CompleteParseRunChunkInput[]
  readonly organizationId: string
  readonly parseRunId: string
} & DocumentsAuditContext

export type CompleteParseRunResult = {
  readonly chunks: readonly DocumentChunkRecord[]
  readonly parseRun: DocumentParseRunRecord
  readonly sourceSpans: readonly DocumentSourceSpanRecord[]
}

export type ParseUploadedTextDocumentVersionInput = {
  readonly actionId?: "documents.version.upload.text.parse"
  readonly authorization: DocumentsAccessAuthorizationInput
  readonly documentVersionId: string
  readonly maxChunkCharacters?: number
  readonly organizationId: string
} & DocumentsAuditContext

export type ParseStorageBackedTextDocumentVersionInput = {
  readonly actionId?: "documents.version.storage.text.parse"
  readonly authorization: DocumentsAccessAuthorizationInput
  readonly documentVersionId: string
  readonly maxChunkCharacters?: number
  readonly organizationId: string
} & DocumentsAuditContext

export type FailParseRunInput = {
  readonly actionId?:
    | "documents.version.parse"
    | "documents.version.storage.text.parse"
    | "documents.version.upload.text.parse"
  readonly authorization: DocumentsAccessAuthorizationInput
  readonly errorMessage: string
  readonly organizationId: string
  readonly parseRunId: string
} & DocumentsAuditContext

export type ListDocumentChunksInput = {
  readonly authorization: DocumentsAccessAuthorizationInput
  readonly documentVersionId?: string
  readonly limit?: number
  readonly organizationId: string
  readonly parseRunId?: string
}

export type ValidateDocumentCitationSourceInput = {
  readonly documentChunkId?: string | null
  readonly documentId: string
  readonly documentSourceSpanId?: string | null
  readonly organizationId: string
}

export type ValidateDocumentCitationSourceResult = {
  readonly chunk: DocumentChunkRecord | null
  readonly document: DocumentRecord
  readonly sourceSpan: DocumentSourceSpanRecord | null
}

export type DocumentsServiceEffect<T> = Effect.Effect<T, DocumentsServiceError>

export type DocumentsService = {
  readonly checkHealthEffect: () => DocumentsServiceEffect<DocumentsHealth>
  readonly completeParseRunEffect: (
    input: CompleteParseRunInput
  ) => DocumentsServiceEffect<CompleteParseRunResult>
  readonly createDocumentEffect: (
    input: CreateDocumentInput
  ) => DocumentsServiceEffect<DocumentRecord>
  readonly createDocumentVersionEffect: (
    input: CreateDocumentVersionInput
  ) => DocumentsServiceEffect<DocumentVersionRecord>
  readonly createStorageBackedDocumentVersionEffect: (
    input: CreateStorageBackedDocumentVersionInput
  ) => DocumentsServiceEffect<DocumentVersionRecord>
  readonly createUploadDocumentVersionEffect: (
    input: CreateUploadDocumentVersionInput
  ) => DocumentsServiceEffect<DocumentVersionRecord>
  readonly failParseRunEffect: (
    input: FailParseRunInput
  ) => DocumentsServiceEffect<DocumentParseRunRecord>
  readonly getDocumentEffect: (input: GetDocumentInput) => DocumentsServiceEffect<DocumentRecord>
  readonly getDocumentVersionEffect: (
    input: GetDocumentVersionInput
  ) => DocumentsServiceEffect<DocumentVersionRecord>
  readonly getDocumentChunkEffect: (
    input: GetDocumentChunkInput
  ) => DocumentsServiceEffect<DocumentChunkRecord>
  readonly getDocumentSourceSpanEffect: (
    input: GetDocumentSourceSpanInput
  ) => DocumentsServiceEffect<DocumentSourceSpanRecord>
  readonly listDocumentChunksEffect: (
    input: ListDocumentChunksInput
  ) => DocumentsServiceEffect<DocumentChunkRecord[]>
  readonly listDocumentsEffect: (
    input: ListDocumentsInput
  ) => DocumentsServiceEffect<DocumentRecord[]>
  readonly validateDocumentCitationSourceEffect: (
    input: ValidateDocumentCitationSourceInput
  ) => DocumentsServiceEffect<ValidateDocumentCitationSourceResult>
  readonly parseUploadedTextDocumentVersionEffect: (
    input: ParseUploadedTextDocumentVersionInput
  ) => DocumentsServiceEffect<CompleteParseRunResult>
  readonly parseStorageBackedTextDocumentVersionEffect: (
    input: ParseStorageBackedTextDocumentVersionInput
  ) => DocumentsServiceEffect<CompleteParseRunResult>
  readonly startParseRunEffect: (
    input: StartParseRunInput
  ) => DocumentsServiceEffect<DocumentParseRunRecord>
}

export type DocumentsPersistenceMode = "custom-transaction" | "database" | "direct"

export type DocumentsRepositoryResolver = () => Promise<DocumentsRepository> | DocumentsRepository

type CreateDocumentsServiceCommonOptions<ProviderError> = {
  readonly createChunkId?: () => string
  readonly createDocumentId?: () => string
  readonly createParseRunId?: () => string
  readonly createSourceSpanId?: () => string
  readonly createVersionId?: () => string
  readonly now?: () => Date
  readonly packageName?: string
  readonly storage?: StorageService<ProviderError>
}

type CreateDatabaseDocumentsServiceOptions = {
  readonly audit?: never
  readonly getRepository?: never
  readonly persistenceMode?: "database"
  readonly runLifecycleTransactionEffect?: never
}

type CreateDirectDocumentsServiceOptions = {
  readonly audit?: AuditService
  readonly getRepository?: DocumentsRepositoryResolver
  readonly persistenceMode: "direct"
  readonly runLifecycleTransactionEffect?: never
}

type CreateCustomTransactionDocumentsServiceOptions = {
  readonly audit?: never
  readonly getRepository: DocumentsRepositoryResolver
  readonly persistenceMode: "custom-transaction"
  readonly runLifecycleTransactionEffect: RunDocumentsLifecycleTransactionEffect
}

export type CreateDocumentsServiceOptions<ProviderError = StorageProviderError> =
  CreateDocumentsServiceCommonOptions<ProviderError> &
    (
      | CreateCustomTransactionDocumentsServiceOptions
      | CreateDatabaseDocumentsServiceOptions
      | CreateDirectDocumentsServiceOptions
    )
