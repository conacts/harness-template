import { z } from "zod"

import { deploymentRuntime, env } from "../../../env"
import {
  getInvitationReturnTo,
  type InvitationAcceptanceErrorCode,
} from "../../../lib/invitation-acceptance"
import { getTrustedRequestOrigin } from "../../../lib/trusted-request-origin"
import { getRequestCorrelationId } from "../../../lib/request-correlation"
import { resolveServerRequestClientIp } from "../../../lib/request-client-ip.server"
import { createServerApiRequestHeaders } from "../../../lib/server-api-headers.server"
import { readFormDataString } from "../form-data"

const invitationInputSchema = z.object({
  invitationId: z.string().trim().min(1).max(512),
})

export async function POST(request: Request): Promise<Response> {
  const requestOrigin = getTrustedRequestOrigin(request)

  if (requestOrigin === undefined || requestOrigin.length === 0) {
    return new Response(null, { status: 403 })
  }

  const invitationId = await parseInvitationId(request)

  if (invitationId === undefined || invitationId.length === 0) {
    return redirectWithError(undefined, "invalid-invitation", requestOrigin)
  }

  const cookie = request.headers.get("cookie")

  if (cookie !== null && cookie.length > 16 * 1024) {
    return redirectWithError(invitationId, "sign-in-required", requestOrigin)
  }

  const headers = createServerApiRequestHeaders(request.headers, {
    clientIp: resolveServerRequestClientIp(request.headers, deploymentRuntime.kind),
    headers: {
      "content-type": "application/json",
      origin: requestOrigin,
      "x-request-id": getRequestCorrelationId(request.headers),
    },
    secret: env.INGRESS_RATE_LIMIT_IDENTITY_SECRET,
  })

  let response: Response

  try {
    response = await fetch(
      new URL("/api/auth/organization/accept-invitation", env.NEXT_PUBLIC_API_URL),
      {
        body: JSON.stringify({ invitationId }),
        cache: "no-store",
        headers,
        method: "POST",
        redirect: "manual",
      }
    )
  } catch {
    return redirectWithError(invitationId, "unavailable", requestOrigin)
  }

  if (!response.ok) {
    const code =
      response.status === 401
        ? "sign-in-required"
        : response.status === 400 || response.status === 403
          ? "invitation-unavailable"
          : "unavailable"

    return redirectWithError(invitationId, code, requestOrigin)
  }

  const responseHeaders = new Headers({
    location: new URL("/", requestOrigin).toString(),
  })

  for (const responseCookie of response.headers.getSetCookie()) {
    const separator = responseCookie.indexOf("=")
    const cookieName = separator > 0 ? responseCookie.slice(0, separator) : ""

    if (
      cookieName === "better-auth.session_token" ||
      cookieName === "__Secure-better-auth.session_token"
    ) {
      responseHeaders.append("set-cookie", responseCookie)
    }
  }

  return new Response(null, {
    headers: responseHeaders,
    status: 303,
  })
}

async function parseInvitationId(request: Request): Promise<string | undefined> {
  try {
    const formData = await request.formData()

    return invitationInputSchema.safeParse({
      invitationId: readFormDataString(formData.get("invitationId")),
    }).data?.invitationId
  } catch {
    return undefined
  }
}

function redirectWithError(
  invitationId: string | undefined,
  code: InvitationAcceptanceErrorCode,
  requestOrigin: string
): Response {
  const location = new URL(
    invitationId !== undefined && invitationId.length > 0
      ? getInvitationReturnTo(invitationId)
      : "/accept-invitation",
    requestOrigin
  )
  location.searchParams.set("error", code)

  return new Response(null, {
    headers: { location: location.toString() },
    status: 303,
  })
}
