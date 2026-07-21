# Durable Resource Link Contract

This document classifies cross-package identifiers that durable records retain.
It defines when a link is already safe, when the owning package must verify it,
and when a value is only descriptive lineage. Read it before adding a durable
`resourceId`, source pointer, document link, storage link, or similar field.

The governing rule is simple: accepting an identifier is not proof that the
referenced record belongs to the same organization or workspace. A service that
will expose, navigate to, mutate, or otherwise rely on linked tenant data must
verify the target through its owning package before persisting the link.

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
- **Descriptive**: the value records opaque lineage only. No service may
  dereference it, expose target data from it, use it for authorization, or turn
  it into navigation. If a descriptive type later gains a resolver, it must
  become owner-verified first.
- **Unverified typed link**: the value claims to identify durable tenant data,
  but the current write path proves only string shape or enclosing action
  access. This is a gap, not a supported steady state.

A trusted tool output is owner-produced only while it remains inside the
orchestration that received it. Passing the same value through a public API or
another caller-controlled payload makes it caller-supplied again and requires
owner verification.

## Current Inventory

| Surface | Durable fields | Input origin | Classification | Owner and validation path | Required proof or disposition |
| --- | --- | --- | --- | --- | --- |
| Chat attachment and citation links | `resourceType`, `resourceId`, optional document/chunk/span and storage IDs | Public chat actions | Owner-verified for supported Documents, Evidence, and Storage types; unknown types remain descriptive | `packages/chat/src/service/resource-validation.ts` composes the Documents, Evidence, and Storage services before the chat write | HAR-38 is the completed comparison slice. Keep its focused missing/foreign-resource tests; a new journey is unnecessary unless a new transport path can bypass the same validator. |
| Agent run chat relationships | `chatId`, `triggerMessageId`, `chatStreamId`, artifact `chatMessageId` | Public agent actions | Same-owner | `packages/agents/src/service/links.ts` resolves the mirrored chat records and checks organization/workspace and parent-chat consistency before lifecycle writes | Package service tests are sufficient because the relationship is resolved inside the same repository boundary before persistence. |
| Agent artifact primary link | `resourceType`, `resourceId` | Public `recordAgentArtifact` input, including values copied from tool output | Unverified typed link when the type resolves to tenant data; otherwise descriptive | `packages/agents` must own an injected artifact-link validator that dispatches supported types to their owner readers without making Agents a repository owner for those records | Add allow, missing, other-organization, and other-workspace service proof. The agent-export journey must include a substituted foreign ID denial because the transport action can otherwise pass. |
| Agent artifact document and storage links | optional `documentId`, `storageObjectId` | Public `recordAgentArtifact` input | Unverified typed links | Documents and Storage owner readers, invoked through the Agents artifact-link validator before the artifact/audit transaction | Cover each optional field independently and together; reject before the artifact row and audit event are written. Include the load-bearing cross-package denial in the agent-export journey. |
| Connector artifact relationships | `externalResourceId`, optional `syncJobId`, derived `connectionId` | Connector provider workflow or authorized artifact action | Same-owner | `packages/connectors/src/service/artifacts.ts` reloads the external resource in the organization and validates any sync-job relationship before creating the artifact | Existing focused connector service tests are sufficient; these IDs never leave the connector ownership boundary for validation. |
| Connector materialization inputs and outputs | input `externalResourceId`, input `documentId`, returned storage object and document-version IDs | Authorized materialization action plus owner service results | Owner-verified for the input document; same-owner for the external resource; owner-produced for storage/document outputs | `packages/connectors/src/service/materialization.ts` reads the connector resource, creates Storage bytes through `StorageService`, and creates the version through `DocumentsService` with organization scope | Connector materialization unit tests plus `packages/journeys/src/journeys/connectors.e2e.test.ts` prove the composed owner path. No additional generic link validator is needed. |
| Export source pointer | `sourceResourceType`, `sourceResourceId` | Public export create/render input | Unverified typed link when the type resolves to tenant data; otherwise descriptive | `packages/exports` must own an injected source-resource validator. Application composition dispatches supported source types to owner readers so Exports and Agents do not form a package dependency cycle | Add focused missing/foreign source denial before the export/audit transaction. Exports and agent-export journeys must prove a foreign source cannot be persisted through the public route. |
| Export storage result | completed `storageObjectId` | Public completion rail or owner-produced render/store orchestration | Owner-verified on the public rail; owner-produced in render/store | `packages/exports/src/service/factory.ts` reads Storage and requires the export organization, export purpose, available status, byte size, and checksum before completion | Existing Export unit/integration tests cover foreign and invalid storage objects; current export journeys prove the owner-produced render/store path. |
| Evidence claim source pointer | optional `sourceResourceType`, `sourceResourceId` | Public evidence claim input | Descriptive | `packages/evidence` stores lineage and filters claims by the opaque pair, but does not dereference it or expose target data | Keep it descriptive. A future resolver, target navigation, or target-derived read must add an owner validator and deny proof before changing this contract. |
| Evidence citation source | document, version, chunk, and source-span IDs | Public citation input | Owner-verified | `packages/evidence/src/service/citations.ts` resolves one matching citation source under the claim organization before persistence | Existing focused Evidence citation tests are sufficient because the public action and source check meet in the service boundary. |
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

## Proof Standard

Every new owner-verified surface needs focused tests for:

1. an allowed same-organization and same-workspace link;
2. a missing target;
3. an existing target in another organization;
4. an existing target in another workspace when workspace scope applies; and
5. no durable or external side effect before rejection.

Add a cross-package API or journey denial when transport authorization can pass
while a caller substitutes the linked identifier. Service tests are sufficient
for same-owner repository edges and package-private owner-produced IDs because
there is no independently caller-controlled seam to exercise.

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
