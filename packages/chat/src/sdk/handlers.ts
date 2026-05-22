import type {
  ActionHandler,
  AppHomeOpenedHandler,
  AssistantContextChangedHandler,
  AssistantThreadStartedHandler,
  DirectMessageHandler,
  EmojiValue,
  MemberJoinedChannelHandler,
  MentionHandler,
  MessageHandler,
  ModalCloseHandler,
  ModalSubmitHandler,
  OptionsLoadHandler,
  ReactionHandler,
  SlashCommandHandler,
  SubscribedMessageHandler,
} from "chat"
import { Effect } from "effect"

import { ChatSdkError } from "../errors.js"
import type { ChatSdk } from "./factory.js"

export type ChatSdkEmojiFilter = EmojiValue | string

export type ChatSdkPatternMessageHandler = {
  readonly handler: MessageHandler
  readonly pattern: RegExp
}

export type ChatSdkReactionHandler = {
  readonly emoji?: ChatSdkEmojiFilter[]
  readonly handler: ReactionHandler
}

export type ChatSdkFilteredActionHandler = {
  readonly actionIds?: string | string[]
  readonly handler: ActionHandler
}

export type ChatSdkOptionsLoadHandler = {
  readonly actionIds?: string | string[]
  readonly handler: OptionsLoadHandler
}

export type ChatSdkModalSubmitHandler = {
  readonly callbackIds?: string | string[]
  readonly handler: ModalSubmitHandler
}

export type ChatSdkModalCloseHandler = {
  readonly callbackIds?: string | string[]
  readonly handler: ModalCloseHandler
}

export type ChatSdkSlashCommandHandler = {
  readonly commands?: string | string[]
  readonly handler: SlashCommandHandler
}

export type ChatSdkHandlers = {
  readonly actions?: readonly ChatSdkFilteredActionHandler[]
  readonly appHomeOpened?: readonly AppHomeOpenedHandler[]
  readonly assistantContextChanged?: readonly AssistantContextChangedHandler[]
  readonly assistantThreadStarted?: readonly AssistantThreadStartedHandler[]
  readonly directMessages?: readonly DirectMessageHandler[]
  readonly memberJoinedChannel?: readonly MemberJoinedChannelHandler[]
  readonly mentions?: readonly MentionHandler[]
  readonly modalCloses?: readonly ChatSdkModalCloseHandler[]
  readonly modalSubmits?: readonly ChatSdkModalSubmitHandler[]
  readonly optionsLoads?: readonly ChatSdkOptionsLoadHandler[]
  readonly patternMessages?: readonly ChatSdkPatternMessageHandler[]
  readonly reactions?: readonly ChatSdkReactionHandler[]
  readonly slashCommands?: readonly ChatSdkSlashCommandHandler[]
  readonly subscribedMessages?: readonly SubscribedMessageHandler[]
}

export const registerChatSdkHandlersEffect = Effect.fn("chat.sdk.handlers.register")(
  (chat: ChatSdk, handlers: ChatSdkHandlers = {}) =>
    Effect.try({
      try: () => {
        for (const handler of handlers.mentions ?? []) {
          chat.onNewMention(handler)
        }

        for (const handler of handlers.directMessages ?? []) {
          chat.onDirectMessage(handler)
        }

        for (const handler of handlers.subscribedMessages ?? []) {
          chat.onSubscribedMessage(handler)
        }

        for (const registration of handlers.patternMessages ?? []) {
          chat.onNewMessage(registration.pattern, registration.handler)
        }

        for (const registration of handlers.reactions ?? []) {
          if (registration.emoji !== undefined) {
            chat.onReaction(registration.emoji, registration.handler)
          } else {
            chat.onReaction(registration.handler)
          }
        }

        for (const registration of handlers.actions ?? []) {
          if (registration.actionIds !== undefined) {
            chat.onAction(registration.actionIds, registration.handler)
          } else {
            chat.onAction(registration.handler)
          }
        }

        for (const registration of handlers.optionsLoads ?? []) {
          if (registration.actionIds !== undefined) {
            chat.onOptionsLoad(registration.actionIds, registration.handler)
          } else {
            chat.onOptionsLoad(registration.handler)
          }
        }

        for (const registration of handlers.modalSubmits ?? []) {
          if (registration.callbackIds !== undefined) {
            chat.onModalSubmit(registration.callbackIds, registration.handler)
          } else {
            chat.onModalSubmit(registration.handler)
          }
        }

        for (const registration of handlers.modalCloses ?? []) {
          if (registration.callbackIds !== undefined) {
            chat.onModalClose(registration.callbackIds, registration.handler)
          } else {
            chat.onModalClose(registration.handler)
          }
        }

        for (const registration of handlers.slashCommands ?? []) {
          if (registration.commands !== undefined) {
            chat.onSlashCommand(registration.commands, registration.handler)
          } else {
            chat.onSlashCommand(registration.handler)
          }
        }

        for (const handler of handlers.assistantThreadStarted ?? []) {
          chat.onAssistantThreadStarted(handler)
        }

        for (const handler of handlers.assistantContextChanged ?? []) {
          chat.onAssistantContextChanged(handler)
        }

        for (const handler of handlers.appHomeOpened ?? []) {
          chat.onAppHomeOpened(handler)
        }

        for (const handler of handlers.memberJoinedChannel ?? []) {
          chat.onMemberJoinedChannel(handler)
        }
      },
      catch: (cause) =>
        new ChatSdkError({
          operation: "registerHandlers",
          cause,
        }),
    })
)
