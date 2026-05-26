import type { Effect } from "effect"

import type { ConnectorsServiceError } from "../errors.js"
import type { ConnectorsRecord, ConnectorsRepository } from "../repository/index.js"

export type ConnectorsHealth = {
  readonly ok: true
  readonly packageName: string
}

export type CreateConnectorsRecordServiceInput = {
  readonly name: string
}

export type ConnectorsServiceEffect<T> = Effect.Effect<T, ConnectorsServiceError>

export type ConnectorsService = {
  readonly checkHealthEffect: () => ConnectorsServiceEffect<ConnectorsHealth>
  readonly createConnectorsRecordEffect: (
    input: CreateConnectorsRecordServiceInput
  ) => ConnectorsServiceEffect<ConnectorsRecord>
  readonly listConnectorsRecordsEffect: () => ConnectorsServiceEffect<readonly ConnectorsRecord[]>
}

export type CreateConnectorsServiceOptions = {
  readonly createId?: () => string
  readonly getRepository?: () => ConnectorsRepository | Promise<ConnectorsRepository>
  readonly now?: () => Date
  readonly packageName?: string
}
