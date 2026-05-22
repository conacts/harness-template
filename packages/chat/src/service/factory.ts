import { createCheckHealthEffect, createChatServiceDependencies } from "./dependencies.js"
import { createChatOperations } from "./chats.js"
import { createMessageOperations } from "./messages.js"
import { createParticipantOperations } from "./participants.js"
import { createResourceOperations } from "./resources.js"
import { createStreamOperations } from "./streams.js"
import type { ChatService, CreateChatServiceOptions } from "./types.js"

export function createChatService(options: CreateChatServiceOptions = {}): ChatService {
  const dependencies = createChatServiceDependencies(options)

  return {
    ...createChatOperations(dependencies),
    ...createParticipantOperations(dependencies),
    ...createMessageOperations(dependencies),
    ...createResourceOperations(dependencies),
    ...createStreamOperations(dependencies),
    checkHealthEffect: createCheckHealthEffect(dependencies),
  }
}
