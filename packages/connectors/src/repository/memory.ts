import { Effect } from "effect"

import { ConnectorsRepositoryError } from "../errors.js"
import type { ListConnectorsRecordsInput, ConnectorsRecord, ConnectorsRepository } from "./types.js"

export type CreateMemoryConnectorsRepositoryOptions = {
  readonly records?: readonly ConnectorsRecord[]
}

export function createMemoryConnectorsRepository(
  options: CreateMemoryConnectorsRepositoryOptions = {}
): ConnectorsRepository {
  const records = new Map<string, ConnectorsRecord>(
    (options.records ?? []).map((record) => [record.id, record])
  )

  return {
    createConnectorsRecordEffect: (input) =>
      Effect.try({
        try: () => {
          const createdAt = input.createdAt ?? new Date()
          const record = {
            createdAt,
            id: input.id,
            name: input.name,
            updatedAt: input.updatedAt ?? createdAt,
          } satisfies ConnectorsRecord

          records.set(record.id, record)

          return record
        },
        catch: (cause) =>
          new ConnectorsRepositoryError({
            cause,
            operation: "createConnectorsRecord",
          }),
      }),
    listConnectorsRecordsEffect: (input: ListConnectorsRecordsInput) =>
      Effect.try({
        try: () =>
          [...records.values()]
            .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
            .slice(0, input.limit),
        catch: (cause) =>
          new ConnectorsRepositoryError({
            cause,
            operation: "listConnectorsRecords",
          }),
      }),
  }
}
