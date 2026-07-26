import { z } from "zod"
import {
  apiKeyConstraints,
  organizationApiKeyGrantVocabulary,
  type ApiPermissionSet,
} from "@repo/auth/organization-api-key-policy"

import { getRequestCorrelationId } from "./request-correlation"
import { mergeServerApiRequestHeaders } from "./api-request-headers"

const permissionSetSchema = z.record(z.string(), z.array(z.string()))
const organizationApiKeyGrantSchema = z
  .strictObject({
    member: z.array(z.enum(organizationApiKeyGrantVocabulary.member)).min(1).optional(),
    organization: z.array(z.enum(organizationApiKeyGrantVocabulary.organization)).min(1).optional(),
    workspace: z.array(z.enum(organizationApiKeyGrantVocabulary.workspace)).min(1).optional(),
  })
  .refine((permissions) => Object.keys(permissions).length > 0, {
    message: "Select at least one permission.",
  })

const organizationApiKeySchema = z.object({
  configId: z.enum(["org_live", "org_test"]),
  createdAt: z.iso.datetime(),
  enabled: z.boolean(),
  expiresAt: z.iso.datetime().nullable(),
  id: z.string(),
  lastRequest: z.iso.datetime().nullable(),
  name: z.string().nullable(),
  permissions: permissionSetSchema.nullable(),
  prefix: z.string().nullable(),
  updatedAt: z.iso.datetime(),
})

const createdOrganizationApiKeySchema = organizationApiKeySchema.extend({ key: z.string().min(1) })
const organizationApiKeyListSchema = z.object({
  apiKeys: z.array(organizationApiKeySchema),
  total: z.number().int().nonnegative(),
})
const createOrganizationApiKeySchema = z.object({
  configId: z.enum(["org_live", "org_test"]),
  expiresIn: z
    .number()
    .int()
    .min(apiKeyConstraints.expiration.minimumSeconds)
    .max(apiKeyConstraints.expiration.maximumSeconds),
  name: z
    .string()
    .trim()
    .min(apiKeyConstraints.name.minimumLength, "Enter a key name.")
    .max(
      apiKeyConstraints.name.maximumLength,
      `Use ${apiKeyConstraints.name.maximumLength} characters or fewer.`
    ),
  permissions: organizationApiKeyGrantSchema,
})
const updateOrganizationApiKeySchema = z
  .strictObject({
    expiresIn: z
      .number()
      .int()
      .min(apiKeyConstraints.expiration.minimumSeconds)
      .max(apiKeyConstraints.expiration.maximumSeconds)
      .optional(),
    name: z
      .string()
      .trim()
      .min(apiKeyConstraints.name.minimumLength, "Enter a key name.")
      .max(
        apiKeyConstraints.name.maximumLength,
        `Use ${apiKeyConstraints.name.maximumLength} characters or fewer.`
      )
      .optional(),
    permissions: organizationApiKeyGrantSchema.optional(),
  })
  .refine(
    (update) =>
      update.expiresIn !== undefined ||
      update.name !== undefined ||
      update.permissions !== undefined,
    {
      message: "Change at least one API key setting.",
    }
  )
const apiErrorSchema = z.object({ error: z.string().optional() })

export type OrganizationApiKey = z.infer<typeof organizationApiKeySchema>
type ParsedCreateOrganizationApiKeyInput = z.infer<typeof createOrganizationApiKeySchema>
export type CreateOrganizationApiKeyInput = Omit<
  ParsedCreateOrganizationApiKeyInput,
  "permissions"
> & {
  readonly permissions: ApiPermissionSet
}
export type CreatedOrganizationApiKey = z.infer<typeof createdOrganizationApiKeySchema>
type ParsedUpdateOrganizationApiKeyInput = z.infer<typeof updateOrganizationApiKeySchema>
export type UpdateOrganizationApiKeyInput = Omit<
  ParsedUpdateOrganizationApiKeyInput,
  "permissions"
> & {
  readonly permissions?: ApiPermissionSet
}

export type ApiKeyListState =
  | { readonly apiKeys: readonly OrganizationApiKey[]; readonly status: "ready" }
  | { readonly status: "authorization" | "failure" }

export type ApiKeyMutationResult<T> =
  | { readonly message: string; readonly status: "authorization" | "failure" | "validation" }
  | { readonly message: string; readonly status: "success"; readonly value: T }

export async function loadOrganizationApiKeys(
  cookie: string,
  options: {
    readonly apiUrl: string
    readonly fetch?: typeof fetch
    readonly trustedHeaders?: HeadersInit
  }
): Promise<ApiKeyListState> {
  const request = options.fetch ?? fetch
  const response = await request(new URL("/api-keys", options.apiUrl), {
    cache: "no-store",
    headers: mergeServerApiRequestHeaders(cookie, options.trustedHeaders),
  }).catch(() => null)

  if (!response) {
    return { status: "failure" }
  }
  if (response.status === 401 || response.status === 403) {
    return { status: "authorization" }
  }
  if (!response.ok) {
    return { status: "failure" }
  }

  try {
    const parsed = organizationApiKeyListSchema.safeParse(await response.json())
    return parsed.success
      ? { apiKeys: parsed.data.apiKeys, status: "ready" }
      : { status: "failure" }
  } catch {
    return { status: "failure" }
  }
}

export async function createOrganizationApiKey(
  input: CreateOrganizationApiKeyInput,
  request: typeof fetch = fetch
): Promise<ApiKeyMutationResult<CreatedOrganizationApiKey>> {
  const parsed = createOrganizationApiKeySchema.safeParse(input)

  if (!parsed.success) {
    return validationFailure(parsed.error.issues[0]?.message)
  }

  const response = await request("/api/product/api-keys", {
    body: JSON.stringify(parsed.data),
    credentials: "same-origin",
    headers: createBrowserApiHeaders({ "content-type": "application/json" }),
    method: "POST",
  }).catch(() => null)

  return response
    ? mapMutationResponse(response, createdOrganizationApiKeySchema, "API key created.")
    : providerFailure()
}

export async function revokeOrganizationApiKey(
  keyId: string,
  request: typeof fetch = fetch
): Promise<ApiKeyMutationResult<OrganizationApiKey>> {
  const normalizedId = keyId.trim()

  if (!normalizedId) {
    return validationFailure("API key id is required.")
  }

  const response = await request(
    `/api/product/api-keys/${encodeURIComponent(normalizedId)}/revoke`,
    { credentials: "same-origin", headers: createBrowserApiHeaders(), method: "POST" }
  ).catch(() => null)

  return response
    ? mapMutationResponse(response, organizationApiKeySchema, "API key revoked.")
    : providerFailure()
}

export async function updateOrganizationApiKey(
  keyId: string,
  input: UpdateOrganizationApiKeyInput,
  request: typeof fetch = fetch
): Promise<ApiKeyMutationResult<OrganizationApiKey>> {
  const normalizedId = keyId.trim()

  if (!normalizedId) {
    return validationFailure("API key id is required.")
  }

  const parsed = updateOrganizationApiKeySchema.safeParse(input)

  if (!parsed.success) {
    return validationFailure(parsed.error.issues[0]?.message)
  }

  const response = await request(`/api/product/api-keys/${encodeURIComponent(normalizedId)}`, {
    body: JSON.stringify(parsed.data),
    credentials: "same-origin",
    headers: createBrowserApiHeaders({ "content-type": "application/json" }),
    method: "PATCH",
  }).catch(() => null)

  return response
    ? mapMutationResponse(response, organizationApiKeySchema, "API key updated.")
    : providerFailure()
}

async function mapMutationResponse<T>(
  response: Response,
  schema: z.ZodType<T>,
  message: string
): Promise<ApiKeyMutationResult<T>> {
  if (response.ok) {
    try {
      const parsed = schema.safeParse(await response.json())
      return parsed.success ? { message, status: "success", value: parsed.data } : providerFailure()
    } catch {
      return providerFailure()
    }
  }

  if (response.status === 401 || response.status === 403) {
    return {
      message: "You do not have permission to manage API keys for this organization.",
      status: "authorization",
    }
  }

  if (response.status === 400 || response.status === 404 || response.status === 422) {
    return validationFailure(await readError(response))
  }

  return providerFailure()
}

async function readError(response: Response) {
  try {
    return apiErrorSchema.safeParse(await response.json()).data?.error
  } catch {
    return undefined
  }
}

function validationFailure(message = "Check the API key details and try again.") {
  return { message, status: "validation" } as const
}

function providerFailure() {
  return {
    message: "API key settings are temporarily unavailable. Refresh to confirm persisted state.",
    status: "failure",
  } as const
}

function createBrowserApiHeaders(headers?: HeadersInit): Headers {
  const requestHeaders = new Headers(headers)

  requestHeaders.set("x-request-id", getRequestCorrelationId(requestHeaders))

  return requestHeaders
}
