import { buildToolExecutionContext } from "../factories/tools.js"
import type { ToolActorTestInput, ToolExecutionContextTestInput } from "../types.js"

export type ToolExecutionContextBuilder = {
  readonly actorId: (value: string | undefined) => ToolExecutionContextBuilder
  readonly actorType: (value: ToolActorTestInput["type"]) => ToolExecutionContextBuilder
  readonly build: () => ToolExecutionContextTestInput
  readonly organizationId: (value: string) => ToolExecutionContextBuilder
  readonly workspaceId: (value: string | null) => ToolExecutionContextBuilder
}

export function toolExecutionContextBuilder(
  overrides: Partial<ToolExecutionContextTestInput> = {}
): ToolExecutionContextBuilder {
  let values = buildToolExecutionContext(overrides)

  const builder: ToolExecutionContextBuilder = {
    actorId(value) {
      values = {
        ...values,
        actor: {
          ...values.actor,
          id: value,
          type: values.actor?.type ?? "user",
        },
      }

      return builder
    },
    actorType(value) {
      values = {
        ...values,
        actor: {
          ...values.actor,
          type: value,
        },
      }

      return builder
    },
    build() {
      return { ...values }
    },
    organizationId(value) {
      values = {
        ...values,
        organizationId: value,
      }

      return builder
    },
    workspaceId(value) {
      values = {
        ...values,
        workspaceId: value,
      }

      return builder
    },
  }

  return builder
}
