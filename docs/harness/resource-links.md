# Durable Resource Link Contract

This document classifies cross-package identifiers that durable records retain.
It defines when a link is already safe, when the owning package must verify it,
and when a value is only descriptive lineage. Read it before adding a durable
`resourceId`, source pointer, document link, storage link, or similar field.

The governing rule is simple: accepting an identifier is not proof that the
referenced record belongs to the same organization or workspace. A service that
will expose, navigate to, mutate, or otherwise rely on linked tenant data must
verify the target through its owning package before persisting the link.

A narrower scope-constrained reference check may validate stable identity and
parentage without calling the target owner. It is safe only under the strict
limits below; it does not count as owner verification and must not interpret
the target package's lifecycle state.

## Classifications

Use exactly one of these classifications for each durable link surface:

- **Owner-verified**: a caller can supply the identifier, and the service reads
  it through the package that owns the target lifecycle using the same
  organization and, when applicable, workspace scope before writing the link.
- **Owner-produced**: the identifier is returned by the owning service inside
  the same trusted orchestration and cannot be substituted through a public
  input before it is stored.
- **Same-owner**: the target is owned by the same package and its repository
  lookup proves the enclosing organization/workspace relationship before the
  link is stored.
- **Scope-constrained reference**: a caller can supply the identifier, and the
  consumer performs a read-only query against stable target identity, tenant,
  workspace, and parent keys before writing the link. This is allowed only when
  the query returns no target content, grants no target capability, and does
  not interpret target lifecycle state. Lifecycle eligibility belongs in an
  owner-published reader or an explicitly shared reader that the target owner
  defines.
- **Descriptive**: the value records opaque lineage only. No service may
  dereference it, expose target data from it, use it for authorization, or turn
  it into navigation. If a descriptive type later gains a resolver, it must
  become owner-verified first.
- **Unverified typed link**: the value claims to identify durable tenant data,
  but the current write path proves only string shape or enclosing action
  access. This is a gap, not a supported steady state.
- **Owner-validation gap**: the write path may prove target identity, scope, and
  relationships, but it reads target content or interprets target lifecycle
  semantics outside the owning package. This is not an allowed
  scope-constrained reference or owner verification; the target owner must
  publish the required reader boundary.

A trusted tool output is owner-produced only while it remains inside the
orchestration that received it. Passing the same value through a public API or
another caller-controlled payload makes it caller-supplied again and requires
owner verification.

## Current Inventory

| Surface | Durable fields | Input origin | Classification | Owner and validation path | Required proof or disposition |
| --- | --- | --- | --- | --- | --- |
| Chat document and storage attachment/citation links | `resourceType`, `resourceId`, optional document/chunk/span and storage IDs | Public chat actions | Owner-verified for supported Documents and Storage types; unknown types remain descriptive | `packages/chat/src/service/resource-validation.ts` passes the chat organization to Documents and Storage owner readers before the chat write; document citation sources also require the complete document/chunk/span relationship | HAR-38 completed organization ownership validation for these types. Keep its focused missing/foreign-resource tests; a new journey is unnecessary unless a new transport path can bypass the same validator. |
| Chat Evidence attachment/citation links | Evidence claim or citation `resourceType` and `resourceId` | Public chat actions | Owner-verified | `packages/chat/src/service/resource-validation.ts` passes the resolved chat organization, actor authorization, and exact optional workspace to Evidence-owned claim/citation readers before the Chat write. Workspace-scoped records must match the chat workspace; organization-only Chat and Evidence records may link only to each other, so mixed nullable scope fails closed. | HAR-94 adds Evidence owner-reader, Chat service, and real HTTP-route proof for same-workspace allow, sibling-workspace denial under an organization-scoped actor, exact nullable-scope policy, non-disclosing failures, and fail-before-write behavior. HAR-38 remains the completed organization-validation slice. |
| Chat execution links | message and stream `aiGenerationId`, `agentRunId` | Public message-post and stream-start actions | Unverified typed links | `packages/chat/src/service/messages.ts`, `streams.ts`, and `context.ts` enforce non-empty/source relationships and response-message consistency, but do not read the AI generation or Agent run through its owner using the resolved chat organization/workspace. The AI foreign key proves global identity only; `agentRunId` has only a non-blank constraint. | [HAR-95](https://linear.app/coldets/issue/HAR-95/chatagents-verify-public-execution-links-through-owner-packages) requires owner-backed validation before the Chat/audit transaction. Cover message and stream allow, missing, other-organization, and sibling-workspace paths plus a public API or journey denial for each owner type. |
| Agent run chat relationships | `chatId`, `triggerMessageId`, `chatStreamId`, artifact `chatMessageId` | Public agent actions | Scope-constrained reference | `packages/agents/src/repository/drizzle.ts` queries Chat-owned `chat`, `chatMessage`, and `chatStream` identity/scope columns; `packages/agents/src/service/links.ts` then checks organization, workspace, and parent-chat consistency before lifecycle writes | This narrow consumer query is allowed because it reads stable identity and relationship keys only. Existing package service and repository tests are sufficient; it must move to a Chat-owned reader if it begins interpreting Chat lifecycle state or exposing Chat content. |
| Agent step/tool execution links | step and tool-invocation `aiGenerationId`, including tool-approval creation | Public step, tool-invocation, and tool-approval actions | Unverified typed link | `packages/agents/src/service/steps.ts`, `tool-invocations.ts`, and `approvals.ts` authorize the enclosing Agent run but persist the caller-supplied generation without an AI-owned organization/workspace read. The database foreign key proves global identity only. | HAR-95 requires the AI-owned reader and Agents validator before the Agent/audit transaction. Cover steps and both tool-invocation creation paths with allow, missing, other-organization, sibling-workspace, and fail-before-write proof; include a public API or journey denial because enclosing run authorization can succeed for a foreign generation ID. |
| Agent artifact primary link | `resourceType`, `resourceId` | Public `recordAgentArtifact` input, including values copied from tool output | Owner-verified for `document`, `storage_object`, and `export_artifact`; otherwise descriptive | `packages/agents/src/service/artifact-links.ts` owns the fail-closed structural port and dispatch. `apps/api/src/agent-artifact-links.ts` composes Documents, Storage, and Exports owner readers without importing their repositories into Agents. Owner results are checked against the run organization and the effective workspace when the target is workspace-scoped. | HAR-91 added allow, missing, foreign-organization, and sibling-workspace service proof plus the agent-export substituted-foreign-ID denial. Unknown types remain opaque and are never passed to a reader. |
| Agent artifact document and storage links | optional `documentId`, `storageObjectId` | Public `recordAgentArtifact` input | Owner-verified | Documents and Storage owner readers are invoked independently through the Agents artifact-link validator after enclosing action authorization and before the artifact/audit transaction. Duplicate primary/optional pairs are read once. | HAR-91 covers each optional owner reader, combined dispatch, fail-closed missing composition, and no artifact/audit write on denial. Public failures use non-disclosing `AGENT_ARTIFACT_LINK_NOT_FOUND`; owner-reader infrastructure failures use `AGENT_ARTIFACT_LINK_VALIDATION_FAILED`. |
| Connector artifact relationships | `externalResourceId`, optional `syncJobId`, derived `connectionId` | Connector provider workflow or authorized artifact action | Same-owner | `packages/connectors/src/service/artifacts.ts` reloads the external resource in the organization and validates any sync-job relationship before creating the artifact | Existing focused connector service tests are sufficient; these IDs never leave the connector ownership boundary for validation. |
| Connector materialization inputs and outputs | input `externalResourceId`, input `documentId`, returned storage object and document-version IDs | Authorized materialization action plus owner service results | Owner-validation/ordering gap for the input document; same-owner for the external resource; owner-produced for storage/document outputs | `packages/connectors/src/service/materialization.ts` validates the connector resource, then reserves and uploads Storage bytes before `DocumentsService.createStorageBackedDocumentVersionEffect` first validates the caller-supplied document with organization scope | Existing tests prove missing documents are rejected only after upload: successful cleanup leaves a deleted Storage tombstone, while cleanup failure can leave the object `available`. [HAR-98](https://linear.app/coldets/issue/HAR-98/connectorsdocuments-validate-materialization-target-before-storage) adds a Documents-owned preflight before Storage reservation/upload and proves missing/foreign documents create no storage, document-version, or audit side effect. The separately classified external-resource and owner-produced output paths remain supported. |
| Export source pointer | `sourceResourceType`, `sourceResourceId` | Public export create/render and export-tool input | Owner-verified for `evidence_claim`, `document`, `agent_run`, and `agent_artifact`; otherwise descriptive | `packages/exports/src/service/source-resources.ts` owns the fail-closed structural validator. `packages/api/src/modules/exports/source-resources.ts` composes narrow Evidence, Documents, and Agents owner readers without importing their repositories into Exports. Organization and effective workspace must match whenever the owner exposes workspace scope; Documents are currently organization-scoped. | HAR-92 added allow, missing, foreign-organization, and sibling-workspace unit proof; DB-backed no-export/no-audit proof; API/tool error parity; and substituted-foreign Evidence and Agent journey denials. Known types fail closed when composition is absent. Unknown types remain opaque and are never passed to an owner reader. |
| Export storage result | completed `storageObjectId` | Public completion rail or owner-produced render/store orchestration | Owner-validation gap on the public rail; owner-produced in render/store | `packages/exports/src/repository/drizzle.ts` currently embeds a scoped `storageObject` subquery in the guarded Export update. It correctly requires organization, `available` status, `export` purpose, byte size, and checksum, but those are Storage lifecycle semantics rather than stable reference keys. | Existing Export integration tests prove the current query rejects foreign and ineligible objects, so this is not a demonstrated tenant side door. [HAR-93](https://linear.app/coldets/issue/HAR-93/exports-move-storage-completion-validation-behind-a-storage-owned) moves the predicates behind a Storage-owned, transaction-capable reader without weakening the atomic completion guard. Current journeys remain sufficient for the owner-produced render/store path. |
| Export storage cleanup request | `export_storage_cleanup_request.storageObjectId` | Owner-produced render/store compensation after upload succeeds but export completion fails | Owner-produced | `packages/exports/src/service/factory.ts` receives the object ID from the Storage reserve/upload orchestration, persists it through the Exports repository before dispatch, then reloads the cleanup request and calls `StorageService.deleteStorageObjectEffect` with the recorded organization owner | Existing service unit tests prove the exact uploaded object ID becomes retryable compensation state when deletion fails and that completed exports do not create or dispatch cleanup. Repository integration tests prove idempotent request persistence plus retry-readiness and completion transitions. Because no public caller can substitute this ID and deletion remains owner-scoped through Storage, focused unit and integration proof is sufficient; no journey or implementation follow-up is required. |
| Evidence execution links | claim and citation `aiGenerationId` | Public claim-create and citation-attach actions | Unverified typed links across workspace scope | `packages/evidence/src/service/claims.ts` and `citations.ts` call `requireAiGenerationOwnedByOrganizationEffect` before writing. Its Evidence-repository query proves the AI generation belongs to the organization, but does not compare the generation's optional workspace with the claim's normalized workspace or the citation's persisted claim workspace; the database foreign key proves global identity only. | [HAR-96](https://linear.app/coldets/issue/HAR-96/evidence-bind-public-ai-generation-links-to-the-effective-workspace) requires an AI-owned reader shared with the HAR-95 consumers and exact effective-workspace validation before the Evidence/audit transaction. Cover allow, missing, other-organization, sibling-workspace, nullable-scope mismatch, and fail-before-write paths plus a public API or journey denial. |
| Evidence claim source pointer | optional `sourceResourceType`, `sourceResourceId` | Public evidence claim input | Descriptive | `packages/evidence` stores lineage and filters claims by the opaque pair, but does not dereference it or expose target data | Keep it descriptive. A future resolver, target navigation, or target-derived read must add an owner validator and deny proof before changing this contract. |
| Evidence citation source | document, version, chunk, and source-span IDs | Public citation input | Owner-validation gap | `packages/evidence/src/repository/drizzle.ts` directly queries Documents-owned chunk and source-span tables. Its predicates enforce the exact organization and document/version/chunk/span parent chain, but unprojected selects also load chunk content, hashes, token counts, parse-run data, and source offsets/page metadata before Evidence discards everything except relationship keys. | Existing focused Evidence tests prove the current relationship denials, so this is not a demonstrated tenant side door, but the overbroad consumer read is not an allowed scope-constrained reference. [HAR-97](https://linear.app/coldets/issue/HAR-97/documentsevidence-publish-key-only-citation-source-validation) moves validation behind a Documents-owned, key-only reader while preserving fail-before-write citation and audit behavior. |
| Document version storage link | `storageObjectId` | Public document-version actions or connector composition | Owner-verified | `packages/documents/src/service/storage.ts` loads Storage with the document organization and requires an eligible object before the version write | Existing Documents focused tests and connector/document journeys cover the direct and composed paths. |
| Journey step/result IDs | in-memory IDs under `packages/journeys/src/steps` and `flows` | Test orchestration | Not durable links | Journeys pass owner-created IDs between public actions and inspect returned durable rows | Equality assertions prove successful composition. They do not replace an owner-mismatch denial when a public payload can substitute the ID. |

## Validation Boundary

Owner verification happens after the enclosing product action is authorized but
before the transaction that writes the link and required audit event. The
validator must preserve:

- the caller's normalized organization;
- the effective workspace when either side is workspace-scoped;
- the outer action's authorization facts when the owner reader requires them;
- typed not-found and scope failures without leaking the foreign record; and
- fail-before-write behavior for product rows, audit events, storage calls,
  provider calls, queues, and workflows.

Do not import another package's repository to validate a link. Prefer an owner
service resource-reader method. When direct package imports would create a
dependency cycle, the consuming package owns a small structural validator port
and the application composition layer wires owner services into it. The port
must fail closed for every type declared resolvable; unknown types remain
explicitly descriptive and must never be dereferenced accidentally.

A scope-constrained reference query is not a shortcut around this rule. It is
limited to stable identity, organization/workspace scope, and complete parent
relationships. The moment a consumer needs status, purpose, visibility,
eligibility, mutable ownership rules, or other target lifecycle semantics, the
target owner must publish the reader contract. When the validation must share a
transaction with the consuming write, that owner-published reader may accept a
structural query executor so the target semantics remain owner-defined without
opening a check-then-write race.

## Proof Standard

Every new owner-verified surface needs focused tests for:

1. an allowed same-organization and same-workspace link;
2. a missing target;
3. an existing target in another organization;
4. an existing target in another workspace when workspace scope applies; and
5. no durable or external side effect before rejection.

Add a cross-package API or journey denial when transport authorization can pass
while a caller substitutes the linked identifier. Service tests are sufficient
for same-owner repository edges, allowed scope-constrained references, and
package-private owner-produced IDs when there is no independently
caller-controlled transport seam beyond the tested scope check.

## Change Checklist

Before adding or changing a durable resource link:

1. name the target lifecycle owner;
2. classify the link using this document;
3. state whether any public caller can substitute the identifier;
4. identify the owner reader or injected validator port;
5. preserve organization and workspace scope before the write;
6. add the required deny proof; and
7. update this inventory when a descriptive type becomes resolvable or an
   owner-produced value becomes caller-controlled.
