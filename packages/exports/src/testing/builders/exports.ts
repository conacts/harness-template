import { buildExportsRecord } from "../factories/exports.js"
import type { ExportArtifactTestRecord } from "../types.js"

export type ExportsBuilder = {
  readonly id: (value: string) => ExportsBuilder
  readonly organizationId: (value: string) => ExportsBuilder
  readonly title: (value: string) => ExportsBuilder
  readonly build: () => ExportArtifactTestRecord
}

export function exportsBuilder(overrides: Partial<ExportArtifactTestRecord> = {}): ExportsBuilder {
  let values = buildExportsRecord(overrides)

  const builder: ExportsBuilder = {
    id(value) {
      values = {
        ...values,
        id: value,
      }

      return builder
    },
    organizationId(value) {
      values = {
        ...values,
        organizationId: value,
      }

      return builder
    },
    title(value) {
      values = {
        ...values,
        title: value,
      }

      return builder
    },
    build() {
      return { ...values }
    },
  }

  return builder
}
