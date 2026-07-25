import { createDatabaseChatLifecycleTransactionRunner } from "./database.js"
import { createDirectChatLifecycleTransactionRunner } from "./direct.js"
import type {
  ChatLifecycleTransactionRunnerInput,
  RunChatLifecycleTransactionEffect,
} from "./types.js"

export function createChatLifecycleTransactionRunner(
  input: ChatLifecycleTransactionRunnerInput
): RunChatLifecycleTransactionEffect {
  switch (input.mode) {
    case "custom-transaction":
      return input.runLifecycleTransactionEffect
    case "database":
      return createDatabaseChatLifecycleTransactionRunner()
    case "direct":
      return createDirectChatLifecycleTransactionRunner(input)
  }
}
