import { z } from "zod"

import type { QueueEventNameInput } from "./events.js"

const emailEventPrefix = "email."
const workspaceEventPrefix = "workspace."

export const queueTopicNames = {
  emailEvents: "email-events",
  events: "events",
  workspaceEvents: "workspace-events",
} as const

export type QueueTopicName = (typeof queueTopicNames)[keyof typeof queueTopicNames]

export type QueueTopicNameInput = QueueTopicName | (string & {})

export const queueTopicNameSchema = z
  .string()
  .min(1)
  .regex(/^[A-Za-z0-9_-]+$/, {
    message: "Expected a Vercel Queue topic name containing only letters, numbers, _ or -.",
  })

export const queueTopicPrefixSchema = z
  .string()
  .min(1)
  .regex(/^[A-Za-z0-9_-]+$/, {
    message: "Expected a Vercel Queue topic prefix containing only letters, numbers, _ or -.",
  })

export function parseQueueTopicName(value: string): string {
  return queueTopicNameSchema.parse(value)
}

export function resolveQueueTopicName(
  topicName: QueueTopicNameInput,
  options: {
    readonly prefix?: string | null
  } = {}
): string {
  const parsedTopicName = parseQueueTopicName(topicName)

  if (options.prefix === undefined || options.prefix === null || options.prefix.length === 0) {
    return parsedTopicName
  }

  const parsedPrefix = queueTopicPrefixSchema.parse(options.prefix)

  return parseQueueTopicName(`${parsedPrefix}-${parsedTopicName}`)
}

export function getQueueTopicForEvent(event: QueueEventNameInput): QueueTopicName {
  if (event.startsWith(workspaceEventPrefix)) {
    return queueTopicNames.workspaceEvents
  }

  if (event.startsWith(emailEventPrefix)) {
    return queueTopicNames.emailEvents
  }

  return queueTopicNames.events
}
