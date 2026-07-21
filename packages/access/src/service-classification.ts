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

export type ServiceMethodAccessClassifications<Service, ActionId extends string = string> = {
  readonly [Key in ServiceMethodKey<Service>]: ServiceMethodAccessClassification<ActionId>
}
