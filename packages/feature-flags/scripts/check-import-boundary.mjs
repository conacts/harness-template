import { execFileSync, spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

/**
 * @typedef {import("node:child_process").SpawnSyncReturns<string>} ProbeResult
 */

const packageDirectory = fileURLToPath(new URL("..", import.meta.url))
const repositoryRoot = fileURLToPath(new URL("../../..", import.meta.url))

execFileSync("pnpm", ["exec", "turbo", "build", "--filter=@repo/feature-flags"], {
  cwd: repositoryRoot,
  stdio: "inherit",
})

const providerlessProbe = runSuccessfulProbe(
  `
    const { createFlag } = await import("@repo/feature-flags/lib/create-flag")
    const providerlessFlag = createFlag("providerless", { defaultValue: true })
    const decision = await providerlessFlag.decide({ cookies: {}, headers: {} })

    process.stdout.write(JSON.stringify({
      decision,
      hasAdapter: providerlessFlag.adapter !== undefined,
    }))
  `,
  {
    NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: "invalid-provider-token",
  }
)

if (providerlessProbe.decision !== true || providerlessProbe.hasAdapter !== false) {
  throw new Error(
    `Unexpected providerless production probe result: ${JSON.stringify(providerlessProbe)}`
  )
}

const invalidAdapterProbe = runProbe('await import("@repo/feature-flags/adapters/posthog")', {
  NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: "invalid-provider-token",
})

if (
  invalidAdapterProbe.status === 0 ||
  !invalidAdapterProbe.stderr.includes("Invalid analytics environment.") ||
  !invalidAdapterProbe.stderr.includes("Expected a PostHog project token starting with phc_.")
) {
  throw new Error(
    [
      "Expected the production PostHog adapter boundary to reject invalid provider configuration.",
      invalidAdapterProbe.stderr,
    ].join("\n")
  )
}

const missingAdapterProbe = runProbe(
  `
    const { requirePostHogFeatureFlagAdapter } =
      await import("@repo/feature-flags/adapters/posthog")

    requirePostHogFeatureFlagAdapter()
  `,
  {}
)

if (
  missingAdapterProbe.status === 0 ||
  !missingAdapterProbe.stderr.includes(
    "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is required when the PostHog feature flag adapter is selected."
  )
) {
  throw new Error(
    [
      "Expected explicit production PostHog adapter selection to reject missing configuration.",
      missingAdapterProbe.stderr,
    ].join("\n")
  )
}

const configuredAdapterProbe = runSuccessfulProbe(
  `
    const { postHogFeatureFlagAdapter } =
      await import("@repo/feature-flags/adapters/posthog")

    const decision = await postHogFeatureFlagAdapter.decide({
      cookies: {},
      defaultValue: true,
      entities: undefined,
      headers: {},
      key: "show-beta-feature",
    })

    process.stdout.write(JSON.stringify({
      adapterId: postHogFeatureFlagAdapter.adapterId,
      decide: typeof postHogFeatureFlagAdapter.decide,
      decision,
    }))
  `,
  {
    NEXT_PUBLIC_POSTHOG_HOST: "https://us.posthog.com",
    NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: "phc_import_boundary_probe",
  }
)

if (
  configuredAdapterProbe.adapterId !== "posthog-feature-flags" ||
  configuredAdapterProbe.decide !== "function" ||
  configuredAdapterProbe.decision !== true
) {
  throw new Error(
    `Unexpected configured adapter probe result: ${JSON.stringify(configuredAdapterProbe)}`
  )
}

process.stdout.write(
  `${JSON.stringify({
    adapterBoundary: "explicit-and-validating",
    modes: ["source-unit", "production"],
    ok: true,
    providerlessDecision: providerlessProbe.decision,
  })}\n`
)

/**
 * @param {string} source
 * @param {Record<string, string>} envOverrides
 * @returns {Record<string, unknown>}
 */
function runSuccessfulProbe(source, envOverrides) {
  const probe = runProbe(source, envOverrides)

  if (probe.status !== 0) {
    throw new Error(probe.stderr)
  }

  /** @type {unknown} */
  const parsed = JSON.parse(probe.stdout)

  if (!isUnknownRecord(parsed)) {
    throw new Error("Expected the feature-flags import probe to return a JSON object.")
  }

  return parsed
}

/**
 * @param {string} source
 * @param {Record<string, string>} envOverrides
 * @returns {ProbeResult}
 */
function runProbe(source, envOverrides) {
  return spawnSync(
    process.execPath,
    [
      "--conditions=production",
      "--conditions=react-server",
      "--input-type=module",
      "--eval",
      source,
    ],
    {
      cwd: packageDirectory,
      encoding: "utf8",
      env: {
        NEXT_PUBLIC_GA_MEASUREMENT_ID: "",
        NEXT_PUBLIC_POSTHOG_HOST: "",
        NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: "",
        NEXT_PUBLIC_POSTHOG_PROXY_PATH: "",
        ...envOverrides,
      },
      stdio: ["ignore", "pipe", "pipe"],
    }
  )
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isUnknownRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
