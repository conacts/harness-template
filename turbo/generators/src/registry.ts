import type { PlopTypes } from "@turbo/gen"

export type RequiredModifyActionConfig = PlopTypes.CustomActionConfig<"required-modify"> & {
  readonly path: string
  readonly pattern: RegExp | string
  readonly template: string
}

type GeneratorActionConfig = {
  readonly [key: string]: unknown
  readonly skip?: (answers: Record<string, unknown>) => boolean | string
  readonly type: string
}

type GeneratorAction = GeneratorActionConfig | PlopTypes.CustomActionFunction | string

type GeneratorConfig = Omit<PlopTypes.PlopGeneratorConfig, "actions"> & {
  readonly actions: readonly GeneratorAction[]
}

export interface GeneratorRegistry {
  setActionType(name: string, action: PlopTypes.CustomActionFunction): void
  setGenerator(name: string, config: Partial<GeneratorConfig>): void
}

export function createGeneratorRegistry(plop: PlopTypes.NodePlopAPI): GeneratorRegistry {
  return {
    setActionType: (name, action) => {
      plop.setActionType(name, action)
    },
    setGenerator: (name, config) => {
      plop.setGenerator(name, {
        ...config,
        actions: config.actions ? [...config.actions] : undefined,
      })
    },
  }
}
