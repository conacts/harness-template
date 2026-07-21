export const apiKeyPermissions = {
  apiKey: ["create", "read", "update", "delete"],
  member: ["read", "write"],
  organization: ["read", "write"],
} as const

export type ApiPermissionSet = Record<string, string[]>

export type ApiKeyReferenceType = "organization" | "user"

const secondsPerDay = 60 * 60 * 24

export const apiKeyConstraints = {
  expiration: {
    maximumDays: 365,
    maximumSeconds: secondsPerDay * 365,
    minimumDays: 1,
    minimumSeconds: secondsPerDay,
  },
  name: {
    maximumLength: 128,
    minimumLength: 1,
  },
  startingCharactersLength: 12,
} as const

export const defaultApiKeyPermissions = {
  member: ["read"],
  organization: ["read"],
} satisfies ApiPermissionSet

export const organizationApiKeyGrantVocabulary = {
  member: ["read"],
  organization: ["read", "write"],
  workspace: ["create", "delete", "read", "update"],
} as const

export type OrganizationApiKeyGrantResource = keyof typeof organizationApiKeyGrantVocabulary

export type OrganizationApiKeyGrantSelection = {
  [Resource in OrganizationApiKeyGrantResource]: {
    readonly action: (typeof organizationApiKeyGrantVocabulary)[Resource][number]
    readonly resource: Resource
  }
}[OrganizationApiKeyGrantResource]

export const organizationApiKeySelectableGrants = [
  { action: "read", resource: "organization" },
  { action: "read", resource: "member" },
  { action: "read", resource: "workspace" },
  { action: "create", resource: "workspace" },
  { action: "update", resource: "workspace" },
  { action: "delete", resource: "workspace" },
] satisfies readonly OrganizationApiKeyGrantSelection[]

export type OrganizationApiKeySelectableGrant = (typeof organizationApiKeySelectableGrants)[number]

type ApiKeyRateLimitConfig = {
  enabled: true
  maxRequests: number
  timeWindow: number
}

type ApiKeyConfigDefinition = {
  configId: string
  defaultPermissions: ApiPermissionSet
  environment: string
  keyExpirationSeconds?: number
  prefix: string
  rateLimit: ApiKeyRateLimitConfig
  referenceType: ApiKeyReferenceType
}

export const apiKeyConfigDefinitions = {
  orgLive: {
    configId: "org_live",
    defaultPermissions: defaultApiKeyPermissions,
    environment: "live",
    prefix: "org_live_",
    rateLimit: {
      enabled: true,
      maxRequests: 600,
      timeWindow: 60_000,
    },
    referenceType: "organization",
  },
  orgTest: {
    configId: "org_test",
    defaultPermissions: defaultApiKeyPermissions,
    environment: "test",
    keyExpirationSeconds: secondsPerDay * 30,
    prefix: "org_test_",
    rateLimit: {
      enabled: true,
      maxRequests: 300,
      timeWindow: 60_000,
    },
    referenceType: "organization",
  },
  userDev: {
    configId: "user_dev",
    defaultPermissions: defaultApiKeyPermissions,
    environment: "dev",
    keyExpirationSeconds: secondsPerDay * 14,
    prefix: "usr_dev_",
    rateLimit: {
      enabled: true,
      maxRequests: 120,
      timeWindow: 60_000,
    },
    referenceType: "user",
  },
} as const satisfies Record<string, ApiKeyConfigDefinition>

export const apiKeyConfigs = Object.values(apiKeyConfigDefinitions)

export type ApiKeyConfig = (typeof apiKeyConfigs)[number]

export const apiKeyConfigIds = {
  orgLive: apiKeyConfigDefinitions.orgLive.configId,
  orgTest: apiKeyConfigDefinitions.orgTest.configId,
  userDev: apiKeyConfigDefinitions.userDev.configId,
} as const

export type ApiKeyConfigId = (typeof apiKeyConfigIds)[keyof typeof apiKeyConfigIds]

export type ApiKeyEnvironment = (typeof apiKeyConfigs)[number]["environment"] | "internal"

export const apiKeyPrefixes = {
  [apiKeyConfigDefinitions.orgLive.configId]: apiKeyConfigDefinitions.orgLive.prefix,
  [apiKeyConfigDefinitions.orgTest.configId]: apiKeyConfigDefinitions.orgTest.prefix,
  [apiKeyConfigDefinitions.userDev.configId]: apiKeyConfigDefinitions.userDev.prefix,
} as const satisfies Record<ApiKeyConfigId, string>

export const apiKeyEnvironments = {
  [apiKeyConfigDefinitions.orgLive.configId]: apiKeyConfigDefinitions.orgLive.environment,
  [apiKeyConfigDefinitions.orgTest.configId]: apiKeyConfigDefinitions.orgTest.environment,
  [apiKeyConfigDefinitions.userDev.configId]: apiKeyConfigDefinitions.userDev.environment,
} as const satisfies Record<ApiKeyConfigId, Exclude<ApiKeyEnvironment, "internal">>

export function findApiKeyConfig(configId: string): ApiKeyConfig | null {
  return apiKeyConfigs.find((config) => config.configId === configId) ?? null
}
