import { describe, expect, expectTypeOf, it } from "vitest"

import type {
  CreateDocumentInput,
  DocumentsAccessAuthorizationInput,
  DocumentsService,
  GetDocumentInput,
} from "../index.js"
import { documentServiceAccessClassifications } from "./access-classification.js"
import { createDocumentsService } from "./factory.js"

type ClassifiedDocumentServiceMethod = keyof typeof documentServiceAccessClassifications &
  keyof DocumentsService

type DocumentServiceMethodInput<Method extends keyof DocumentsService> =
  DocumentsService[Method] extends (input: infer Input) => unknown ? Input : never

type RequiredAuthorizationMethod = {
  readonly [Method in ClassifiedDocumentServiceMethod]: (typeof documentServiceAccessClassifications)[Method] extends {
    readonly enforcement: "required-authorization"
    readonly kind: "public-action"
  }
    ? Method
    : never
}[ClassifiedDocumentServiceMethod]

type RequiredAuthorizationInput = {
  readonly [Method in RequiredAuthorizationMethod]: DocumentServiceMethodInput<Method>
}[RequiredAuthorizationMethod]

type ResourceReaderMethod = {
  readonly [Method in ClassifiedDocumentServiceMethod]: (typeof documentServiceAccessClassifications)[Method] extends {
    readonly kind: "resource-reader"
  }
    ? Method
    : never
}[ClassifiedDocumentServiceMethod]

type ResourceReaderWithAuthorization = {
  readonly [Method in ResourceReaderMethod]: "authorization" extends keyof DocumentServiceMethodInput<Method>
    ? Method
    : never
}[ResourceReaderMethod]

const validCreateDocumentInput = {
  authorization: {
    actor: {
      apiKeyId: "key_documents_contract",
      configId: "org_test",
      environment: "test",
      organizationId: "org_1",
      type: "api_key",
    },
  },
  organizationId: "org_1",
  sourceType: "fixture",
  title: "Security Policy",
} satisfies CreateDocumentInput

// @ts-expect-error Public Documents actions require authorization at the type boundary.
const invalidCreateDocumentInput: CreateDocumentInput = {
  organizationId: "org_1",
  sourceType: "fixture",
  title: "Security Policy",
}

const validGetDocumentInput = {
  documentId: "doc_1",
  organizationId: "org_1",
} satisfies GetDocumentInput

describe("document service access classifications", () => {
  it("classifies every exported service method", () => {
    const service = createDocumentsService()

    expect(Object.keys(documentServiceAccessClassifications).sort()).toEqual(
      Object.keys(service).sort()
    )
  })

  it("requires resource-reader callers to authorize the enclosing product action", () => {
    expect(documentServiceAccessClassifications.validateDocumentCitationSourceEffect).toEqual({
      allowedCallers: ["resource-link validators"],
      constraint:
        "The caller must authorize the citation or attachment action before validating source ownership.",
      kind: "resource-reader",
    })
  })

  it("keeps authorization types aligned with service access classifications", () => {
    expectTypeOf<
      Exclude<
        RequiredAuthorizationInput,
        { readonly authorization: DocumentsAccessAuthorizationInput }
      >
    >().toEqualTypeOf<never>()
    expectTypeOf<ResourceReaderWithAuthorization>().toEqualTypeOf<never>()
    expectTypeOf(validCreateDocumentInput).toMatchTypeOf<CreateDocumentInput>()
    expectTypeOf(validGetDocumentInput).toMatchTypeOf<GetDocumentInput>()
    expect(invalidCreateDocumentInput.authorization).toBeUndefined()
  })
})
