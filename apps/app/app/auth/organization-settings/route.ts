import { z } from "zod"

import { deploymentRuntime, env } from "../../../env"
import {
  OrganizationInvitationResolutionError,
  resolveOrganizationInvitationId,
} from "../../../lib/organization-access-settings.server"
import { organizationRoleSchema } from "../../../lib/organization-access-settings"
import { getRequestCorrelationId } from "../../../lib/request-correlation"
import { resolveServerRequestClientIp } from "../../../lib/request-client-ip.server"
import { createServerApiRequestHeaders } from "../../../lib/server-api-headers.server"

const organizationIdSchema = z.string().trim().min(1).max(255)
const organizationSettingsMutationSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("invite"),
    email: z.email(),
    organizationId: organizationIdSchema,
    role: organizationRoleSchema,
  }),
  z.object({
    action: z.literal("cancel-invitation"),
    organizationId: organizationIdSchema,
    reference: z.string().regex(/^[a-f0-9]{64}$/),
  }),
  z.object({
    action: z.literal("update-member-role"),
    memberId: z.string().trim().min(1).max(255),
    organizationId: organizationIdSchema,
    role: organizationRoleSchema,
  }),
  z.object({
    action: z.literal("remove-member"),
    memberId: z.string().trim().min(1).max(255),
    organizationId: organizationIdSchema,
  }),
])

export async function POST(request: Request): Promise<Response> {
  const requestUrl = new URL(request.url)
  const browserOrigin = request.headers.get("origin")
  const canonicalOrigin = new URL(env.NEXT_PUBLIC_APP_URL).origin
  const requestOrigin =
    browserOrigin === requestUrl.origin ||
    (isLoopbackHost(requestUrl.hostname) && browserOrigin === canonicalOrigin)
      ? browserOrigin
      : null

  if (requestOrigin === null || requestOrigin.length === 0) {
    return errorResponse("ORGANIZATION_SETTINGS_FORBIDDEN", 403)
  }

  const cookie = request.headers.get("cookie") ?? ""
  const requestId = getRequestCorrelationId(request.headers)
  const trustedHeaders = createServerApiRequestHeaders(request.headers, {
    clientIp: resolveServerRequestClientIp(request.headers, deploymentRuntime.kind),
    headers: {
      "content-type": "application/json",
      origin: requestOrigin,
      "x-request-id": requestId,
    },
    secret: env.INGRESS_RATE_LIMIT_IDENTITY_SECRET,
  })

  if (!cookie || cookie.length > 16 * 1024) {
    return errorResponse("ORGANIZATION_SETTINGS_UNAUTHENTICATED", 401)
  }

  const input = await parseInput(request)

  if (!input) {
    return errorResponse("ORGANIZATION_SETTINGS_INVALID", 422)
  }

  let target: Awaited<ReturnType<typeof resolveMutationTarget>>

  try {
    target = await resolveMutationTarget(input, cookie, trustedHeaders)
  } catch (error) {
    if (error instanceof OrganizationInvitationResolutionError) {
      return errorResponse(
        error.reason === "authorization"
          ? "ORGANIZATION_SETTINGS_FORBIDDEN"
          : "ORGANIZATION_SETTINGS_UNAVAILABLE",
        error.reason === "authorization" ? 403 : 503
      )
    }

    return errorResponse("ORGANIZATION_SETTINGS_UNAVAILABLE", 503)
  }

  if (!target) {
    return errorResponse("ORGANIZATION_SETTINGS_INVALID", 422)
  }

  let response: Response

  try {
    response = await fetch(new URL(target.pathname, env.NEXT_PUBLIC_API_URL), {
      body: JSON.stringify(target.body),
      cache: "no-store",
      headers: trustedHeaders,
      method: "POST",
      redirect: "manual",
    })
  } catch {
    return errorResponse("ORGANIZATION_SETTINGS_UNAVAILABLE", 503)
  }

  if (response.ok) {
    return Response.json({ status: "success" })
  }

  if (response.status === 401 || response.status === 403) {
    return errorResponse("ORGANIZATION_SETTINGS_FORBIDDEN", response.status)
  }

  if ([400, 409, 422].includes(response.status)) {
    return errorResponse("ORGANIZATION_SETTINGS_INVALID", 422)
  }

  return errorResponse("ORGANIZATION_SETTINGS_UNAVAILABLE", 503)
}

function isLoopbackHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1"
}

async function parseInput(request: Request) {
  try {
    return organizationSettingsMutationSchema.safeParse(await request.json()).data
  } catch {
    return undefined
  }
}

async function resolveMutationTarget(
  input: z.infer<typeof organizationSettingsMutationSchema>,
  cookie: string,
  trustedHeaders: Headers
) {
  switch (input.action) {
    case "invite":
      return {
        body: {
          email: input.email.toLowerCase(),
          organizationId: input.organizationId,
          role: input.role,
        },
        pathname: "/api/auth/organization/invite-member",
      }
    case "cancel-invitation": {
      const invitationId = await resolveOrganizationInvitationId(
        cookie,
        input.organizationId,
        input.reference,
        { apiUrl: env.NEXT_PUBLIC_API_URL, trustedHeaders }
      )

      return invitationId !== null && invitationId.length > 0
        ? {
            body: { invitationId },
            pathname: "/api/auth/organization/cancel-invitation",
          }
        : null
    }
    case "update-member-role":
      return {
        body: {
          memberId: input.memberId,
          organizationId: input.organizationId,
          role: input.role,
        },
        pathname: "/api/auth/organization/update-member-role",
      }
    case "remove-member":
      return {
        body: {
          memberIdOrEmail: input.memberId,
          organizationId: input.organizationId,
        },
        pathname: "/api/auth/organization/remove-member",
      }
  }
}

function errorResponse(code: string, status: number): Response {
  return Response.json({ code }, { status })
}
