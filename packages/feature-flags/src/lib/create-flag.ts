import "server-only"

import type { Adapter } from "flags"
import { flag } from "flags/next"

export type FeatureFlagActor = {
  readonly key: string
}

export type CreateFeatureFlagOptions = {
  readonly adapter?: Adapter<boolean, FeatureFlagActor>
  readonly defaultValue?: boolean
  readonly description?: string
  readonly identify?: () => Promise<FeatureFlagActor | null | undefined>
}

export function createFlag(key: string, options: CreateFeatureFlagOptions = {}) {
  const defaultValue = options.defaultValue ?? false
  const identify =
    options.identify === undefined
      ? undefined
      : async () => {
          return (await options.identify?.()) ?? undefined
        }
  const definition = {
    key,
    defaultValue,
    description: options.description,
    identify,
    options: [
      { value: false, label: "Off" },
      { value: true, label: "On" },
    ],
  }

  if (options.adapter !== undefined) {
    const adapter = options.adapter

    return flag<boolean, FeatureFlagActor>({
      ...definition,
      adapter: {
        ...adapter,
        decide: (context) =>
          adapter.decide({
            ...context,
            defaultValue,
          }),
      },
    })
  }

  return flag<boolean, FeatureFlagActor>({
    ...definition,
    decide: () => defaultValue,
  })
}
