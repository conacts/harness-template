export async function setActiveOrganization(
  organizationId: string,
  request: typeof fetch = fetch
): Promise<void> {
  const response = await request("/api/auth/organization/set-active", {
    body: JSON.stringify({ organizationId }),
    credentials: "same-origin",
    headers: {
      "content-type": "application/json",
    },
    method: "POST",
  })

  if (!response.ok) {
    throw new Error("Active organization could not be changed.")
  }
}
