import type { CronJobResponse } from "./schemas.js"

export type CronService = {
  triggerOrganizationDigest: () => Promise<CronJobResponse>
}

export function createCronService(): CronService {
  return {
    triggerOrganizationDigest: async () => ({
      job: "organization-digest",
      ok: true,
      status: "accepted",
    }),
  }
}
