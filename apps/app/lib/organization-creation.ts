import { z } from "zod"

const organizationCreationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter an organization name.")
    .max(128, "Use 128 characters or fewer."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Enter an organization URL.")
    .max(64, "Use 64 characters or fewer.")
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers, and single hyphens."),
})

const betterAuthErrorSchema = z.object({
  code: z.string().optional(),
})

export type OrganizationCreationResult =
  | { readonly status: "authorization"; readonly message: string }
  | { readonly status: "failure"; readonly message: string }
  | { readonly status: "success" }
  | { readonly status: "uncertain"; readonly message: string }
  | { readonly status: "validation"; readonly message: string }

export function createOrganizationSlug(name: string): string {
  return name
    .normalize("NFKD")
    .replaceAll(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "")
    .slice(0, 64)
    .replaceAll(/-+$/g, "")
}

export async function createOrganization(
  input: { readonly name: string; readonly slug: string },
  request: typeof fetch = fetch
): Promise<OrganizationCreationResult> {
  const parsed = organizationCreationSchema.safeParse(input)

  if (!parsed.success) {
    return {
      message: parsed.error.issues[0]?.message ?? "Check the organization details and try again.",
      status: "validation",
    }
  }

  let response: Response

  try {
    response = await request("/api/auth/organization/create", {
      body: JSON.stringify({
        keepCurrentActiveOrganization: false,
        name: parsed.data.name,
        slug: parsed.data.slug,
      }),
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
      },
      method: "POST",
    })
  } catch {
    return uncertainCreationResult()
  }

  if (response.ok) {
    return { status: "success" }
  }

  if (response.status === 401) {
    return {
      message: "Your session expired. Sign in again, then retry.",
      status: "authorization",
    }
  }

  if (response.status === 403) {
    return {
      message: "This account is not allowed to create another organization.",
      status: "authorization",
    }
  }

  if (response.status === 400 || response.status === 409 || response.status === 422) {
    const body = await readBetterAuthError(response)

    return {
      message:
        body?.code === "ORGANIZATION_ALREADY_EXISTS" ||
        body?.code === "ORGANIZATION_SLUG_ALREADY_TAKEN"
          ? "That organization URL is already in use. Choose another."
          : "Check the organization details and try again.",
      status: "validation",
    }
  }

  if (response.status >= 500) {
    return uncertainCreationResult()
  }

  return providerFailure()
}

export function shouldReconcileOrganizationCreation(result: OrganizationCreationResult): boolean {
  return result.status === "success" || result.status === "uncertain"
}

async function readBetterAuthError(response: Response) {
  try {
    return betterAuthErrorSchema.safeParse(await response.json()).data ?? null
  } catch {
    return null
  }
}

function providerFailure(): OrganizationCreationResult {
  return {
    message: "Organization creation is temporarily unavailable. Try again.",
    status: "failure",
  }
}

function uncertainCreationResult(): OrganizationCreationResult {
  return {
    message:
      "We could not confirm whether the organization was created. Check the refreshed page before trying again.",
    status: "uncertain",
  }
}
