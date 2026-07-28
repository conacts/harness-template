import type { DocumentSourceType } from "../../documents.js"
import type { CreateDocumentRecordInput } from "../../repository.js"
import { buildCreateDocumentRecordInput } from "../factories/documents.js"

export class DocumentRecordInputBuilder {
  private constructor(private readonly value: Partial<CreateDocumentRecordInput>) {}

  static create(overrides: Partial<CreateDocumentRecordInput> = {}): DocumentRecordInputBuilder {
    return new DocumentRecordInputBuilder(buildCreateDocumentRecordInput(overrides))
  }

  with(overrides: Partial<CreateDocumentRecordInput>): DocumentRecordInputBuilder {
    return new DocumentRecordInputBuilder({
      ...this.value,
      ...overrides,
    })
  }

  forOrganization(organizationId: string): DocumentRecordInputBuilder {
    return this.with({ organizationId })
  }

  id(id: string): DocumentRecordInputBuilder {
    return this.with({ id })
  }

  sourceType(sourceType: DocumentSourceType): DocumentRecordInputBuilder {
    return this.with({ sourceType })
  }

  title(title: string): DocumentRecordInputBuilder {
    return this.with({ title })
  }

  build(): CreateDocumentRecordInput {
    assertDocumentRecordInput(this.value)

    return { ...this.value }
  }
}

export function documentRecordInputBuilder(
  overrides: Partial<CreateDocumentRecordInput> = {}
): DocumentRecordInputBuilder {
  return DocumentRecordInputBuilder.create(overrides)
}

function assertDocumentRecordInput(
  value: Partial<CreateDocumentRecordInput>
): asserts value is CreateDocumentRecordInput {
  const missing = [
    value.id !== undefined && value.id.length > 0 ? undefined : "id",
    value.organizationId !== undefined && value.organizationId.length > 0
      ? undefined
      : "organizationId",
    value.sourceType ? undefined : "sourceType",
    value.title !== undefined && value.title.length > 0 ? undefined : "title",
  ].filter((key): key is string => Boolean(key))

  if (missing.length > 0) {
    throw new Error(`documentRecordInputBuilder requires ${missing.join(", ")} before build().`)
  }
}
