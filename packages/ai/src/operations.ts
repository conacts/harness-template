import { z } from "zod"

export const aiOperationKinds = ["generate_text", "generate_object"] as const

export const aiOperationModes = ["fake", "recorded", "live"] as const

export const aiOperationStatuses = ["pending", "completed", "failed"] as const

export type AiOperationKind = (typeof aiOperationKinds)[number]

export type AiOperationMode = (typeof aiOperationModes)[number]

export type AiOperationStatus = (typeof aiOperationStatuses)[number]

export const aiOperationKindSchema = z.enum(aiOperationKinds)

export const aiOperationModeSchema = z.enum(aiOperationModes)

export const aiOperationStatusSchema = z.enum(aiOperationStatuses)
