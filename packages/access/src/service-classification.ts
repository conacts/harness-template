type NonEmptyReadonlyArray<T> = readonly [T, ...T[]]

export type ServiceInternalPortBoundary = "callback" | "diagnostic" | "provider" | "workflow"

export type ServiceMethodAccessClassification<ActionId extends string = string> =
  | {
      readonly actionIds: NonEmptyReadonlyArray<ActionId>
      readonly enforcement: "composed-action" | "provider-verification" | "required-authorization"
      readonly kind: "public-action"
    }
  | {
      readonly allowedCallers: NonEmptyReadonlyArray<string>
      readonly boundary: ServiceInternalPortBoundary
      readonly constraint: string
      readonly kind: "internal-port"
    }
  | {
      readonly allowedCallers: NonEmptyReadonlyArray<string>
      readonly constraint: string
      readonly kind: "resource-reader"
    }
  | {
      readonly allowedCallers: NonEmptyReadonlyArray<string>
      readonly constraint: string
      readonly kind: "test-only"
    }

type ServiceMethodKey<Service> = {
  [Key in keyof Service]: Service[Key] extends (...arguments_: never[]) => unknown ? Key : never
}[keyof Service]

type IsAny<Value> = 0 extends 1 & Value ? true : false

type IsNever<Value> = [Value] extends [never] ? true : false

type MethodBranchRequiresAuthorization<Method> =
  IsAny<Method> extends true
    ? false
    : IsNever<Method> extends true
      ? false
      : Method extends (...arguments_: infer Arguments) => unknown
        ? Arguments extends [infer First, ...unknown[]]
          ? IsAny<First> extends true
            ? false
            : IsNever<First> extends true
              ? false
              : [First] extends [{ readonly authorization: unknown }]
                ? true
                : false
          : false
        : false

type MethodRequiresAuthorization<Method> =
  IsAny<Method> extends true
    ? false
    : IsNever<Method> extends true
      ? false
      : false extends MethodBranchRequiresAuthorization<Method>
        ? false
        : true

type PublicActionClassification<ActionId extends string> = Extract<
  ServiceMethodAccessClassification<ActionId>,
  { readonly kind: "public-action" }
>

type RequiredAuthorizationClassification<ActionId extends string> = Omit<
  PublicActionClassification<ActionId>,
  "enforcement"
> & {
  readonly enforcement: "required-authorization"
}

type ClassificationWithoutRequiredAuthorization<ActionId extends string> =
  | Exclude<ServiceMethodAccessClassification<ActionId>, { readonly kind: "public-action" }>
  | (Omit<PublicActionClassification<ActionId>, "enforcement"> & {
      readonly enforcement: Exclude<
        PublicActionClassification<ActionId>["enforcement"],
        "required-authorization"
      >
    })

type ServiceMethodAccessClassificationFor<Method, ActionId extends string> =
  | ClassificationWithoutRequiredAuthorization<ActionId>
  | (MethodRequiresAuthorization<Method> extends true
      ? RequiredAuthorizationClassification<ActionId>
      : never)

/**
 * Exhaustively classifies the callable property-function members of `Service`.
 *
 * The `required-authorization` guard can inspect single-signature property
 * functions, including every branch of an explicit union of those functions.
 * Multi-signature callables are unsupported, whether they come from a method
 * declaration, an overloaded callable property, or an intersection, because
 * TypeScript conditional inference exposes only their final call signature.
 * Classified service contracts must use separate properties or an explicit
 * union of single-signature property functions.
 */
export type ServiceMethodAccessClassifications<Service, ActionId extends string = string> = {
  readonly [Key in ServiceMethodKey<Service>]: ServiceMethodAccessClassificationFor<
    Service[Key],
    ActionId
  >
}
