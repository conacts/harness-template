import type { PlopTypes } from "@turbo/gen"

export type RequiredModifyActionConfig = PlopTypes.CustomActionConfig<"required-modify"> & {
  readonly path: string
  readonly pattern: RegExp | string
  readonly template: string
}

type GeneratorConfig = Omit<PlopTypes.PlopGeneratorConfig, "actions"> & {
  readonly actions: readonly (PlopTypes.ActionType | RequiredModifyActionConfig)[]
}

export interface GeneratorRegistry {
  setActionType(name: string, action: PlopTypes.CustomActionFunction): void
  setGenerator(name: string, config: Partial<GeneratorConfig>): PlopTypes.PlopGenerator
}

export function createGeneratorRegistry(plop: PlopTypes.NodePlopAPI): GeneratorRegistry {
  return {
    setActionType: (name, action) => {
      plop.setActionType(name, action)
    },
    setGenerator: (name, config) =>
      plop.setGenerator(name, config as Partial<PlopTypes.PlopGeneratorConfig>),
  }
}
