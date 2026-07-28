import { describe, expect, it } from "vitest"

import type {
  ServiceMethodAccessClassification,
  ServiceMethodAccessClassifications,
} from "./service-classification.js"

type ActionId = "thing:read" | "thing:write"

const requiredAuthorization = {
  actionIds: ["thing:write"],
  enforcement: "required-authorization",
  kind: "public-action",
} as const

const composedAction = {
  actionIds: ["thing:write"],
  enforcement: "composed-action",
  kind: "public-action",
} as const

const providerVerification = {
  actionIds: ["thing:read"],
  enforcement: "provider-verification",
  kind: "public-action",
} as const

describe("service method access classifications", () => {
  it("accepts required authorization when every method branch requires it first", () => {
    type Service = {
      readonly authorizationFirst: (
        input: { readonly authorization: unknown },
        options?: { readonly traceId: string }
      ) => void
      readonly contextFirst: (context: {
        readonly authorization: unknown
        readonly requestId: string
      }) => void
      readonly genericInput: <Input extends { readonly authorization: unknown }>(
        input: Input
      ) => Input
      readonly unionInput:
        | ((input: {
            readonly authorization: { readonly actorId: string }
            readonly kind: "actor"
          }) => void)
        | ((input: {
            readonly authorization: { readonly apiKeyId: string }
            readonly kind: "api-key"
          }) => void)
    }

    const classifications = {
      authorizationFirst: requiredAuthorization,
      contextFirst: requiredAuthorization,
      genericInput: requiredAuthorization,
      unionInput: requiredAuthorization,
    } satisfies ServiceMethodAccessClassifications<Service, ActionId>

    expect(Object.keys(classifications)).toHaveLength(4)
  })

  it("documents overloaded declarations as outside the property-function contract", () => {
    interface UnsupportedOverloadedService {
      overloaded(input: { readonly id: string }): void
      overloaded(input: { readonly authorization: unknown }): void
    }

    // TypeScript conditional inference sees only the final overload, so this compiles even
    // though the earlier overload has no authorization. Classified services must instead use
    // separate property functions or a property-function union, whose branches are all checked.
    const classifications = {
      overloaded: requiredAuthorization,
    } satisfies ServiceMethodAccessClassifications<UnsupportedOverloadedService, ActionId>

    expect(classifications.overloaded.enforcement).toBe("required-authorization")
  })

  it("rejects required authorization for uninspectable or insufficient method inputs", () => {
    type Service = {
      // oxlint-disable-next-line typescript/no-explicit-any -- The contract must reject `any`.
      readonly anyMethod: any
      readonly laterArgumentOnly: (
        input: { readonly id: string },
        context: { readonly authorization: unknown }
      ) => void
      readonly missingAuthorization: (input: { readonly id: string }) => void
      readonly mixedUnion:
        | ((input: { readonly authorization: unknown; readonly kind: "authorized" }) => void)
        | ((input: { readonly kind: "missing" }) => void)
      readonly neverMethod: never
      readonly optionalAuthorization: (input: { readonly authorization?: unknown }) => void
      readonly zeroArguments: () => void
    }

    const classifications = {
      // @ts-expect-error `any` cannot prove a required first authorization input.
      anyMethod: requiredAuthorization,
      // @ts-expect-error Authorization in a later argument does not satisfy the contract.
      laterArgumentOnly: requiredAuthorization,
      // @ts-expect-error A missing first-input authorization cannot be classified as required.
      missingAuthorization: requiredAuthorization,
      // @ts-expect-error Every union branch must require first-input authorization.
      mixedUnion: requiredAuthorization,
      // @ts-expect-error `never` cannot prove an inspectable method contract.
      neverMethod: requiredAuthorization,
      // @ts-expect-error Optional authorization does not satisfy a required field contract.
      optionalAuthorization: requiredAuthorization,
      // @ts-expect-error A zero-argument method has no required authorization input.
      zeroArguments: requiredAuthorization,
    } satisfies ServiceMethodAccessClassifications<Service, ActionId>

    expect(Object.keys(classifications)).toHaveLength(7)
  })

  it("leaves other classifications and the standalone vocabulary unchanged", () => {
    type Service = {
      readonly authorizedComposedAction: (input: { readonly authorization: unknown }) => void
      readonly callback: (payload: { readonly id: string }) => void
      readonly providerVerified: (input: { readonly id: string }) => void
      readonly resourceReader: (id: string) => Promise<unknown>
    }

    const classifications = {
      authorizedComposedAction: composedAction,
      callback: {
        allowedCallers: ["provider webhook"],
        boundary: "callback",
        constraint: "The provider signature is verified before dispatch.",
        kind: "internal-port",
      },
      providerVerified: providerVerification,
      resourceReader: {
        allowedCallers: ["thing:read"],
        constraint: "The enclosing action authorizes the organization first.",
        kind: "resource-reader",
      },
    } satisfies ServiceMethodAccessClassifications<Service, ActionId>

    const standalone: ServiceMethodAccessClassification<ActionId> = requiredAuthorization

    expect(classifications.providerVerified.enforcement).toBe("provider-verification")
    expect(standalone.enforcement).toBe("required-authorization")
  })
})
