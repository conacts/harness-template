export const identityResources = [
  "user",
  "account",
  "session",
  "verification",
  "organization",
  "member",
  "invitation",
  "apikey",
] as const

export type IdentityResource = (typeof identityResources)[number]

export type IdentityOverview = {
  authBasePath: string
  module: "identity"
  provider: "better-auth"
  resources: IdentityResource[]
}

export type IdentityService = {
  getOverview: () => IdentityOverview
}

type CreateIdentityServiceOptions = {
  authBasePath: string
}

export function createIdentityService(options: CreateIdentityServiceOptions): IdentityService {
  return {
    getOverview: () => ({
      authBasePath: options.authBasePath,
      module: "identity",
      provider: "better-auth",
      resources: [...identityResources],
    }),
  }
}
