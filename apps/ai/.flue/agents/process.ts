import type { FlueContext } from "@flue/runtime"
import * as v from "valibot"

import { parseFlueApiEnv } from "../env.js"

export const triggers = { webhook: true }

const nonEmptyStringSchema = v.pipe(v.string(), v.minLength(1))

const processPayloadSchema = v.object({
  instructions: v.optional(nonEmptyStringSchema),
  prompt: nonEmptyStringSchema,
  role: v.optional(nonEmptyStringSchema),
  session: v.optional(nonEmptyStringSchema),
})

const processResultSchema = v.object({
  status: v.picklist(["completed", "needs_follow_up"]),
  summary: nonEmptyStringSchema,
})

type ProcessPayload = v.InferOutput<typeof processPayloadSchema>

export default async function ({
  env,
  init,
  payload,
}: FlueContext<ProcessPayload, Record<string, unknown>>) {
  const input = v.parse(processPayloadSchema, payload)
  const appEnv = parseFlueApiEnv(env)
  const harness = await init({
    model: appEnv.FLUE_DEFAULT_MODEL ?? "anthropic/claude-sonnet-4-6",
  })
  const session = await harness.session(input.session ?? "default")
  const prompt = input.instructions
    ? `${input.instructions}\n\nTask:\n${input.prompt}`
    : input.prompt
  const promptOptions = {
    result: processResultSchema,
    ...(input.role ? { role: input.role } : {}),
  }
  const { data } = await session.prompt(prompt, promptOptions)

  return data
}
