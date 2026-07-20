import { z } from "zod"

const accountSettingsSchema = z.object({
  name: z.string().trim().min(1, "Enter an account name.").max(128, "Use 128 characters or fewer."),
})

const organizationSettingsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter an organization name.")
    .max(128, "Use 128 characters or fewer."),
})

const betterAuthErrorSchema = z.object({
  code: z.string().optional(),
  message: z.string().optional(),
})

export type SettingsMutationResult =
  | { readonly message: string; readonly status: "authorization" }
  | { readonly message: string; readonly status: "failure" }
  | { readonly message: string; readonly status: "success"; readonly value: string }
  | { readonly message: string; readonly status: "validation" }

export async function updateAccountSettings(
  input: { readonly name: string },
  request: typeof fetch = fetch
): Promise<SettingsMutationResult> {
  const parsed = accountSettingsSchema.safeParse(input)

  if (!parsed.success) {
    return validationFailure(parsed.error.issues[0]?.message)
  }

  const response = await request("/api/auth/update-user", {
    body: JSON.stringify({ name: parsed.data.name }),
    credentials: "same-origin",
    headers: {
      "content-type": "application/json",
    },
    method: "POST",
  }).catch(() => null)

  return response
    ? mapMutationResponse(response, parsed.data.name, "Account profile updated.")
    : providerFailure()
}

export async function updateOrganizationSettings(
  input: { readonly name: string; readonly organizationId: string },
  request: typeof fetch = fetch
): Promise<SettingsMutationResult> {
  const parsed = organizationSettingsSchema.safeParse({ name: input.name })

  if (!parsed.success) {
    return validationFailure(parsed.error.issues[0]?.message)
  }

  const response = await request("/api/auth/organization/update", {
    body: JSON.stringify({
      data: { name: parsed.data.name },
      organizationId: input.organizationId,
    }),
    credentials: "same-origin",
    headers: {
      "content-type": "application/json",
    },
    method: "POST",
  }).catch(() => null)

  return response
    ? mapMutationResponse(response, parsed.data.name, "Organization profile updated.")
    : providerFailure()
}

async function mapMutationResponse(
  response: Response,
  value: string,
  successMessage: string
): Promise<SettingsMutationResult> {
  if (response.ok) {
    return {
      message: successMessage,
      status: "success",
      value,
    }
  }

  if (response.status === 401 || response.status === 403) {
    return {
      message: "You do not have permission to make this change. Refresh and try again.",
      status: "authorization",
    }
  }

  if (response.status === 400 || response.status === 409 || response.status === 422) {
    const body = await readBetterAuthError(response)

    return {
      message: body?.message ?? "Check the value and try again.",
      status: "validation",
    }
  }

  return providerFailure()
}

async function readBetterAuthError(response: Response) {
  try {
    return betterAuthErrorSchema.safeParse(await response.json()).data ?? null
  } catch {
    return null
  }
}

function validationFailure(message = "Check the value and try again."): SettingsMutationResult {
  return {
    message,
    status: "validation",
  }
}

function providerFailure(): SettingsMutationResult {
  return {
    message: "Settings are temporarily unavailable. Refresh to confirm whether the change saved.",
    status: "failure",
  }
}
