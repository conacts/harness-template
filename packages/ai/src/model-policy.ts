import { Effect } from "effect"

import type { AiEnv } from "./env.js"
import { AiConfigurationError } from "./errors.js"

type AiGatewayModelSource = "default" | "profile"

type AiGatewayModelSelection = {
  readonly model: string
  readonly source: AiGatewayModelSource
}

export const resolveAiGatewayModelEffect = Effect.fn("ai.modelPolicy.resolveGatewayModel")(
  function* (args: { readonly aiEnv: AiEnv; readonly modelProfile: string }) {
    const profileModel = args.aiEnv.AI_GATEWAY_MODEL_PROFILES[args.modelProfile]

    if (profileModel) {
      return {
        model: profileModel,
        source: "profile",
      } satisfies AiGatewayModelSelection
    }

    if (args.aiEnv.AI_GATEWAY_DEFAULT_MODEL) {
      return {
        model: args.aiEnv.AI_GATEWAY_DEFAULT_MODEL,
        source: "default",
      } satisfies AiGatewayModelSelection
    }

    return yield* Effect.fail(
      new AiConfigurationError({
        reason: `No AI Gateway model is configured for model profile ${args.modelProfile}`,
      })
    )
  }
)

export const requireAiGatewayAuthenticationEffect = Effect.fn(
  "ai.modelPolicy.requireGatewayAuthentication"
)(function* (aiEnv: AiEnv) {
  if (aiEnv.AI_GATEWAY_API_KEY) {
    return "api_key" satisfies AiGatewayAuthenticationMode
  }

  if (aiEnv.VERCEL_OIDC_TOKEN) {
    return "oidc" satisfies AiGatewayAuthenticationMode
  }

  return yield* Effect.fail(
    new AiConfigurationError({
      reason: "AI_MODE=live requires AI_GATEWAY_API_KEY or VERCEL_OIDC_TOKEN",
    })
  )
})

type AiGatewayAuthenticationMode = "api_key" | "oidc"
