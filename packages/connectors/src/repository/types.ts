import type { Effect } from "effect"

import type { ConnectorsRepositoryError } from "../errors.js"

export type ConnectorsRecord = {
  readonly createdAt: Date
  readonly id: string
  readonly name: string
  readonly updatedAt: Date
}

export type CreateConnectorsRecordInput = {
  readonly createdAt?: Date
  readonly id: string
  readonly name: string
  readonly updatedAt?: Date
}

export type ListConnectorsRecordsInput = {
  readonly limit: number
}

export type ConnectorsRepository = {
  readonly createConnectorsRecordEffect: (
    input: CreateConnectorsRecordInput
  ) => Effect.Effect<ConnectorsRecord, ConnectorsRepositoryError>
  readonly listConnectorsRecordsEffect: (
    input: ListConnectorsRecordsInput
  ) => Effect.Effect<readonly ConnectorsRecord[], ConnectorsRepositoryError>
}
