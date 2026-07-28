import { createGateway, generateText as aiSdkGenerateText, Output } from "ai"
import type { LanguageModelUsage } from "ai"
import { Effect } from "effect"

import type { AiGenerationMetadata } from "@repo/db/schema"

import { env, type AiEnv } from "../env.js"
import { AiProviderError } from "../errors.js"
import {
  requireAiGatewayAuthenticationEffect,
  resolveAiGatewayModelEffect,
} from "../model-policy.js"
import type { AiObjectSchema, AiProvider, AiTokenUsage } from "../provider.js"

export type VercelAiGatewayTextCall = {
  readonly auth: VercelAiGatewayAuth
  readonly model: string
  readonly prompt: string
}

type VercelAiGatewayObjectCall<TOutput> = VercelAiGatewayTextCall & {
  readonly schema: AiObjectSchema<TOutput>
}

type VercelAiGatewayTextResponse = {
  readonly metadata?: AiGenerationMetadata
  readonly text: string
  readonly usage?: AiTokenUsage
}

type VercelAiGatewayObjectResponse = {
  readonly metadata?: AiGenerationMetadata
  readonly usage?: AiTokenUsage
  readonly value: unknown
}

type VercelAiGatewayTextExecutor = (
  input: VercelAiGatewayTextCall
) => Promise<VercelAiGatewayTextResponse>

type VercelAiGatewayObjectExecutor = <TOutput>(
  input: VercelAiGatewayObjectCall<TOutput>
) => Promise<VercelAiGatewayObjectResponse>

export type CreateVercelAiGatewayProviderOptions = {
  readonly aiEnv?: AiEnv
  readonly generateObject?: VercelAiGatewayObjectExecutor
  readonly generateText?: VercelAiGatewayTextExecutor
  readonly providerName?: string
}

type GatewayResponseMetadata = {
  readonly id: string
  readonly modelId: string
  readonly timestamp: Date
}

export type VercelAiGatewayAuth = {
  readonly apiKey: string | null
  readonly oidcToken: string | null
}

export function createVercelAiGatewayProvider(
  options: CreateVercelAiGatewayProviderOptions = {}
): AiProvider {
  const aiEnv = options.aiEnv ?? env
  const provider = options.providerName ?? "vercel-ai-gateway"
  const generateText = options.generateText ?? generateTextWithAiSdk
  const generateObject = options.generateObject ?? generateObjectWithAiSdk
  const auth = createGatewayAuth(aiEnv)

  return {
    mode: "live",
    name: provider,
    selectModelEffect: Effect.fn("ai.provider.vercelGateway.selectModel")(function* (input) {
      yield* requireAiGatewayAuthenticationEffect(aiEnv)

      const selection = yield* resolveAiGatewayModelEffect({
        aiEnv,
        modelProfile: input.modelProfile,
      })

      return selection.model
    }),
    generateObjectEffect: Effect.fn("ai.provider.vercelGateway.generateObject")(function* (input) {
      return yield* Effect.tryPromise({
        try: () =>
          generateObject({
            auth,
            model: input.model,
            prompt: input.prompt,
            schema: input.schema,
          }),
        catch: (cause) =>
          new AiProviderError({
            cause,
            operation: "generateObject",
            provider,
          }),
      })
    }),
    generateTextEffect: Effect.fn("ai.provider.vercelGateway.generateText")(function* (input) {
      return yield* Effect.tryPromise({
        try: () =>
          generateText({
            auth,
            model: input.model,
            prompt: input.prompt,
          }),
        catch: (cause) =>
          new AiProviderError({
            cause,
            operation: "generateText",
            provider,
          }),
      })
    }),
  }
}

async function generateTextWithAiSdk(
  input: VercelAiGatewayTextCall
): Promise<VercelAiGatewayTextResponse> {
  const result = await aiSdkGenerateText({
    model: createGatewayModel(input),
    prompt: input.prompt,
  })

  return {
    metadata: createGatewayMetadata({
      finishReason: result.finishReason,
      outputKind: "text",
      requestedModel: input.model,
      response: result.finalStep.response,
    }),
    text: result.text,
    usage: mapUsage(result.usage),
  }
}

async function generateObjectWithAiSdk<TOutput>(
  input: VercelAiGatewayObjectCall<TOutput>
): Promise<VercelAiGatewayObjectResponse> {
  const result = await aiSdkGenerateText({
    model: createGatewayModel(input),
    output: Output.object({
      schema: input.schema,
    }),
    prompt: input.prompt,
  })

  return {
    metadata: createGatewayMetadata({
      finishReason: result.finishReason,
      outputKind: "object",
      requestedModel: input.model,
      response: result.finalStep.response,
    }),
    usage: mapUsage(result.usage),
    value: result.output,
  }
}

function mapUsage(usage: LanguageModelUsage): AiTokenUsage {
  return {
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    totalTokens: usage.totalTokens,
  }
}

function createGatewayAuth(aiEnv: AiEnv): VercelAiGatewayAuth {
  return {
    apiKey: aiEnv.AI_GATEWAY_API_KEY ?? null,
    oidcToken: aiEnv.VERCEL_OIDC_TOKEN ?? null,
  }
}

function createGatewayModel(input: VercelAiGatewayTextCall) {
  return createGateway(createGatewayOptions(input.auth))(input.model)
}

function createGatewayOptions(auth: VercelAiGatewayAuth): Parameters<typeof createGateway>[0] {
  if (auth.apiKey !== null && auth.apiKey.length > 0) {
    return {
      apiKey: auth.apiKey,
    }
  }

  if (auth.oidcToken !== null && auth.oidcToken.length > 0) {
    return {
      // The Gateway SDK's explicit token hook is named apiKey; set the auth-method header
      // so injected OIDC tokens do not fall back to process-scoped OIDC lookup.
      apiKey: auth.oidcToken,
      headers: {
        "ai-gateway-auth-method": "oidc",
      },
    }
  }

  return {}
}

function createGatewayMetadata(args: {
  readonly finishReason: string
  readonly outputKind: "object" | "text"
  readonly requestedModel: string
  readonly response: GatewayResponseMetadata
}): AiGenerationMetadata {
  return {
    aiSdk: "vercel-ai-sdk",
    finishReason: args.finishReason,
    gateway: true,
    outputKind: args.outputKind,
    requestedModel: args.requestedModel,
    responseId: args.response.id,
    responseModelId: args.response.modelId,
    responseTimestamp: args.response.timestamp.toISOString(),
  }
}
