import type { ApplicationSessionContext } from "@repo/auth"
import { z } from "zod"

import { mergeServerApiRequestHeaders } from "./api-request-headers"

const permissionSetSchema = z.record(z.string(), z.array(z.string()))
const organizationSchema = z.object({
  id: z.string(),
  logo: z.string().nullable(),
  name: z.string(),
  slug: z.string(),
})
const actorSchema = z.object({
  actorType: z.literal("user"),
  membership: z.object({
    id: z.string(),
    role: z.string(),
  }),
  organizationId: z.string(),
  permissions: permissionSetSchema,
  userId: z.string(),
})
const applicationSessionContextSchema: z.ZodType<ApplicationSessionContext> = z.object({
  actor: actorSchema.nullable(),
  activeOrganization: organizationSchema.nullable(),
  organizations: z.array(organizationSchema),
  user: z.object({
    email: z.email(),
    id: z.string(),
    image: z.string().nullable(),
    name: z.string(),
  }),
})

export type ApplicationContextState =
  | { readonly status: "authenticated"; readonly context: ApplicationSessionContext }
  | { readonly status: "failure" }
  | { readonly status: "unauthenticated" }
  | { readonly status: "unauthorized" }

type LoadApplicationContextOptions = {
  readonly apiUrl: string
  readonly fetch?: typeof fetch
  readonly trustedHeaders?: HeadersInit
}

export async function loadApplicationContext(
  cookie: string,
  options: LoadApplicationContextOptions
): Promise<ApplicationContextState> {
  const request = options.fetch ?? fetch
  let response: Response

  try {
    response = await request(new URL("/identity/session/application-context", options.apiUrl), {
      cache: "no-store",
      headers: mergeServerApiRequestHeaders(cookie, options.trustedHeaders),
    })
  } catch {
    return { status: "failure" }
  }

  if (response.status === 401) {
    return { status: "unauthenticated" }
  }

  if (response.status === 403) {
    return { status: "unauthorized" }
  }

  if (!response.ok) {
    return { status: "failure" }
  }

  let body: unknown

  try {
    body = await response.json()
  } catch {
    return { status: "failure" }
  }

  const parsed = applicationSessionContextSchema.safeParse(body)

  return parsed.success ? { context: parsed.data, status: "authenticated" } : { status: "failure" }
}
