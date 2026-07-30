import { execFileSync, spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const packageDirectory = fileURLToPath(new URL("..", import.meta.url))
const repositoryRoot = fileURLToPath(new URL("../../..", import.meta.url))
const tsxCliPath = fileURLToPath(import.meta.resolve("tsx/cli"))

/**
 * @typedef {import("node:child_process").SpawnSyncReturns<string>} ProbeResult
 * @typedef {{
 *   createEmailService: "function"
 *   createInMemoryEmailTransport: "function"
 *   sendOrganizationInvitationEffect: "function"
 * }} EmailImportProbe
 */

execFileSync("pnpm", ["exec", "turbo", "build", "--filter=@repo/email"], {
  cwd: repositoryRoot,
  stdio: "inherit",
})

const providerFreeProbe = `
  const core = await import("@repo/email/core")
  const capture = await import("@repo/email/capture")
  const transport = capture.createInMemoryEmailTransport({
    from: "Harness Template <no-reply@harness.local>",
  })
  const service = core.createEmailService({ transport })

  process.stdout.write(JSON.stringify({
    createEmailService: typeof core.createEmailService,
    createInMemoryEmailTransport: typeof capture.createInMemoryEmailTransport,
    sendOrganizationInvitationEffect:
      typeof service.sendOrganizationInvitationEffect,
  }))
`
const probeEnvironment = {
  EMAIL_DELIVERY_MODE: "capture",
  RESEND_API_KEY: "malformed-unrelated-provider-key",
  RESEND_FROM: "malformed-unrelated-provider-sender",
}
const providerFreeDenyHook = createDenyImportsUrl([
  "resend",
  "@t3-oss/env-core",
  "./default-service.js",
  "./env.js",
  "./providers/resend.js",
])
const resendDenyHook = createDenyImportsUrl(["resend"])

const sourceProbe = runSuccessfulProbe(
  [tsxCliPath, "--import", providerFreeDenyHook, "--eval", providerFreeProbe],
  probeEnvironment
)
const productionProbe = runSuccessfulProbe(
  [
    "--conditions=production",
    "--import",
    providerFreeDenyHook,
    "--input-type=module",
    "--eval",
    providerFreeProbe,
  ],
  probeEnvironment
)

const sourceResendProbe = runProbe(
  [tsxCliPath, "--import", resendDenyHook, "--eval", 'await import("@repo/email/resend")'],
  {}
)
const productionResendProbe = runProbe(
  [
    "--conditions=production",
    "--import",
    resendDenyHook,
    "--input-type=module",
    "--eval",
    'await import("@repo/email/resend")',
  ],
  {}
)

/** @type {Array<["source" | "production", ProbeResult]>} */
const resendProbes = [
  ["source", sourceResendProbe],
  ["production", productionResendProbe],
]

for (const [mode, probe] of resendProbes) {
  if (probe.status === 0 || !probe.stderr.includes("Denied email import boundary: resend")) {
    throw new Error(
      [
        `Expected the ${mode} Resend adapter entry point to resolve the Resend SDK.`,
        probe.stderr,
      ].join("\n")
    )
  }
}

process.stdout.write(
  `${JSON.stringify({
    modes: ["source", "production"],
    ok: true,
    probes: {
      production: productionProbe,
      source: sourceProbe,
    },
    providerBoundary: "explicit-resend-adapter",
    providerEnvironment: "malformed-and-unrelated",
  })}\n`
)

/**
 * @param {string[]} specifiers
 * @returns {string}
 */
function createDenyImportsUrl(specifiers) {
  const source = `
    import { registerHooks } from "node:module"

    const deniedSpecifiers = new Set(${JSON.stringify(specifiers)})

    registerHooks({
      resolve(specifier, context, nextResolve) {
        if (deniedSpecifiers.has(specifier)) {
          throw new Error(\`Denied email import boundary: \${specifier}\`)
        }

        return nextResolve(specifier, context)
      },
    })
  `

  return `data:text/javascript,${encodeURIComponent(source)}`
}

/**
 * @param {string[]} args
 * @param {Record<string, string>} envOverrides
 * @returns {EmailImportProbe}
 */
function runSuccessfulProbe(args, envOverrides) {
  const probe = runProbe(args, envOverrides)

  if (probe.status !== 0) {
    throw new Error(probe.stderr)
  }

  /** @type {unknown} */
  const parsed = JSON.parse(probe.stdout)

  if (
    !isUnknownRecord(parsed) ||
    parsed.createEmailService !== "function" ||
    parsed.createInMemoryEmailTransport !== "function" ||
    parsed.sendOrganizationInvitationEffect !== "function"
  ) {
    throw new Error("Expected the Email import-boundary probe to return the validated result.")
  }

  return parsed
}

/**
 * @param {string[]} args
 * @param {Record<string, string>} envOverrides
 * @returns {ProbeResult}
 */
function runProbe(args, envOverrides) {
  return spawnSync(process.execPath, args, {
    cwd: packageDirectory,
    encoding: "utf8",
    env: envOverrides,
    stdio: ["ignore", "pipe", "pipe"],
  })
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isUnknownRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
