import { z } from "zod"

import { mergeServerApiRequestHeaders } from "./api-request-headers"

const billingSubscriptionStatusSchema = z.enum([
  "incomplete",
  "incomplete_expired",
  "trialing",
  "active",
  "past_due",
  "canceled",
  "unpaid",
  "paused",
])

const billingStatusResponseSchema = z.object({
  access: z.object({
    active: z.boolean(),
    reason: z.enum(["active_subscription", "inactive_subscription", "no_subscription"]),
  }),
  customer: z.object({ organizationId: z.string() }).nullable(),
  subscription: z
    .object({
      cancelAtPeriodEnd: z.boolean(),
      currentPeriodEnd: z.iso.datetime().nullable(),
      organizationId: z.string(),
      status: billingSubscriptionStatusSchema,
    })
    .nullable(),
})

export type BillingSettingsState =
  | {
      readonly cancelAtPeriodEnd: boolean
      readonly currentPeriodEnd: string | null
      readonly status: "active"
    }
  | { readonly status: "canceled" }
  | { readonly status: "failure" }
  | { readonly status: "incomplete" }
  | { readonly status: "no-subscription" }
  | { readonly status: "past-due" }
  | { readonly status: "unauthorized" }
  | { readonly status: "unconfigured" }

export async function loadBillingSettings(
  cookie: string,
  organizationId: string,
  options: {
    readonly apiUrl: string
    readonly fetch?: typeof fetch
    readonly trustedHeaders?: HeadersInit
  }
): Promise<BillingSettingsState> {
  const request = options.fetch ?? fetch
  const url = new URL("/payments/status", options.apiUrl)
  url.searchParams.set("organizationId", organizationId)

  let response: Response

  try {
    response = await request(url, {
      cache: "no-store",
      headers: mergeServerApiRequestHeaders(cookie, options.trustedHeaders),
    })
  } catch {
    return { status: "failure" }
  }

  if (response.status === 401 || response.status === 403) {
    return { status: "unauthorized" }
  }
  if (response.status === 404) {
    return { status: "unconfigured" }
  }
  if (!response.ok) {
    return { status: "failure" }
  }

  try {
    const parsed = billingStatusResponseSchema.safeParse(await response.json())

    if (!parsed.success) {
      return { status: "failure" }
    }
    if (
      (parsed.data.customer && parsed.data.customer.organizationId !== organizationId) ||
      (parsed.data.subscription && parsed.data.subscription.organizationId !== organizationId)
    ) {
      return { status: "failure" }
    }

    return toBillingSettingsState(parsed.data)
  } catch {
    return { status: "failure" }
  }
}

function toBillingSettingsState(
  data: z.infer<typeof billingStatusResponseSchema>
): BillingSettingsState {
  if (!data.subscription) {
    return { status: "no-subscription" }
  }

  switch (data.subscription.status) {
    case "active":
    case "trialing":
      return {
        cancelAtPeriodEnd: data.subscription.cancelAtPeriodEnd,
        currentPeriodEnd: data.subscription.currentPeriodEnd,
        status: "active",
      }
    case "incomplete":
    case "incomplete_expired":
      return { status: "incomplete" }
    case "past_due":
    case "unpaid":
    case "paused":
      return { status: "past-due" }
    case "canceled":
      return { status: "canceled" }
  }
}
