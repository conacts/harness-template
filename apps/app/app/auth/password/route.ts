import { isIP } from "node:net"

import { z } from "zod"

import { env } from "../../../env"
import {
  getPasswordAuthReturnTo,
  type PasswordAuthErrorCode,
} from "../../../lib/password-auth-errors"
import { getTrustedRequestOrigin } from "../../../lib/trusted-request-origin"
import { getRequestCorrelationId } from "../../../lib/request-correlation"

const passwordSchema = z.string().min(8).max(128)
const passwordAuthInputSchema = z.discriminatedUnion("mode", [
  z.object({
    email: z.email(),
    mode: z.literal("sign-in"),
    password: passwordSchema,
    returnTo: z.string().max(2048).optional(),
  }),
  z.object({
    email: z.email(),
    mode: z.literal("sign-up"),
    name: z.string().trim().min(1).max(128),
    password: passwordSchema,
    returnTo: z.string().max(2048).optional(),
  }),
])

export async function POST(request: Request): Promise<Response> {
  const requestOrigin = getTrustedRequestOrigin(request)

  if (!requestOrigin) {
    return new Response(null, { status: 403 })
  }

  const parsed = await parsePasswordAuthInput(request)

  if (!parsed.input) {
    return redirectWithError(parsed.mode, "invalid-request", requestOrigin, parsed.returnTo)
  }

  const { input } = parsed

  let response: Response

  try {
    response = await fetch(
      new URL(
        `/api/auth/${input.mode === "sign-up" ? "sign-up" : "sign-in"}/email`,
        env.NEXT_PUBLIC_API_URL
      ),
      {
        body: JSON.stringify({
          email: input.email,
          ...(input.mode === "sign-up" ? { name: input.name } : {}),
          password: input.password,
        }),
        cache: "no-store",
        headers: createBetterAuthHeaders(request, requestOrigin),
        method: "POST",
        redirect: "manual",
      }
    )
  } catch {
    return redirectWithError(input.mode, "unavailable", requestOrigin, parsed.returnTo)
  }

  if (!response.ok) {
    const code =
      input.mode === "sign-in" && response.status === 401
        ? "invalid-credentials"
        : input.mode === "sign-up" && response.status >= 400 && response.status < 500
          ? "account-unavailable"
          : "unavailable"

    return redirectWithError(input.mode, code, requestOrigin, parsed.returnTo)
  }

  const headers = new Headers({
    location: new URL(getPasswordAuthReturnTo(input.returnTo) ?? "/", requestOrigin).toString(),
  })

  for (const cookie of response.headers.getSetCookie()) {
    const cookieName = cookie.slice(0, cookie.indexOf("="))

    if (
      cookieName === "better-auth.session_token" ||
      cookieName === "__Secure-better-auth.session_token"
    ) {
      headers.append("set-cookie", cookie)
    }
  }

  return new Response(null, {
    headers,
    status: 303,
  })
}

function createBetterAuthHeaders(request: Request, requestOrigin: string): Headers {
  const headers = new Headers({
    "content-type": "application/json",
    origin: requestOrigin,
  })
  const clientIp = request.headers.get("x-vercel-forwarded-for")?.trim()
  const userAgent = request.headers.get("user-agent")?.trim()

  headers.set("x-request-id", getRequestCorrelationId(request.headers))

  if (clientIp && isIP(clientIp)) {
    headers.set("x-vercel-forwarded-for", clientIp)
  }

  if (userAgent) {
    headers.set("user-agent", userAgent)
  }

  return headers
}

async function parsePasswordAuthInput(request: Request) {
  try {
    const formData = await request.formData()
    const mode = formData.get("mode")

    const input = passwordAuthInputSchema.safeParse({
      email: String(formData.get("email") ?? "").trim(),
      mode,
      ...(mode === "sign-up" ? { name: String(formData.get("name") ?? "").trim() } : {}),
      password: String(formData.get("password") ?? ""),
      returnTo: String(formData.get("returnTo") ?? "") || undefined,
    }).data
    const returnTo = getPasswordAuthReturnTo(formData.get("returnTo"))

    return {
      input,
      mode: mode === "sign-up" ? "sign-up" : "sign-in",
      returnTo,
    } as const
  } catch {
    return {
      input: undefined,
      mode: "sign-in",
      returnTo: undefined,
    } as const
  }
}

function redirectWithError(
  mode: "sign-in" | "sign-up",
  code: PasswordAuthErrorCode,
  requestOrigin: string,
  returnTo?: string
): Response {
  const location = new URL(mode === "sign-up" ? "/sign-up" : "/sign-in", requestOrigin)
  location.searchParams.set("error", code)

  if (returnTo) {
    location.searchParams.set("returnTo", returnTo)
  }

  return new Response(null, {
    headers: { location: location.toString() },
    status: 303,
  })
}
