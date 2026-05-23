import { createDatabaseChatLifecycleTransactionRunner } from "./database.js"
import { createDirectChatLifecycleTransactionRunner } from "./direct.js"
import type {
  ChatLifecycleTransactionRunnerInput,
  RunChatLifecycleTransactionEffect,
} from "./types.js"

export function createChatLifecycleTransactionRunner(
  input: ChatLifecycleTransactionRunnerInput
): RunChatLifecycleTransactionEffect {
  if (input.useDefaultTransaction) {
    return createDatabaseChatLifecycleTransactionRunner()
  }

  return createDirectChatLifecycleTransactionRunner(input)
}
