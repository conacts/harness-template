import { execFileSync } from "node:child_process"
import { existsSync } from "node:fs"
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

const packageDirectory = fileURLToPath(new URL("..", import.meta.url))
const repositoryRoot = fileURLToPath(new URL("../../..", import.meta.url))
const productionEntry = join(packageDirectory, "dist", "env.js")

if (!existsSync(productionEntry)) {
  throw new Error("Missing Payments build output. Run pnpm --filter @repo/payments build.")
}

const consumerDirectory = await realpath(await mkdtemp(join(tmpdir(), "payments-consumer-")))
const typeRoots = join(packageDirectory, "node_modules", "@types")
const typeScriptExecutable = join(packageDirectory, "node_modules", ".bin", "tsc")

try {
  execFileSync(
    "pnpm",
    ["--filter", "@repo/payments", "deploy", "--prod", "--legacy", consumerDirectory],
    {
      cwd: repositoryRoot,
      stdio: ["ignore", "pipe", "pipe"],
    }
  )

  const consumerSource = `
    import {
      createPaymentsEnv,
      getStripeSecretKey,
      type PaymentsRuntimeEnv,
    } from "@repo/payments/env"

    const runtimeEnv: PaymentsRuntimeEnv = {
      STRIPE_SECRET_KEY: "sk_test_consumer",
    }
    const paymentsEnv = createPaymentsEnv(runtimeEnv)

    if (getStripeSecretKey(paymentsEnv) !== "sk_test_consumer") {
      throw new Error("Payments consumer resolved an unexpected Stripe secret key.")
    }
  `
  const runtimeProbe = `
    import {
      createPaymentsEnv,
      getStripeSecretKey,
    } from "@repo/payments/env"

    const configuredEnv = createPaymentsEnv({
      STRIPE_SECRET_KEY: "sk_test_consumer",
    })
    let missingSecret

    try {
      getStripeSecretKey(createPaymentsEnv({}))
    } catch (error) {
      missingSecret = error instanceof Error ? error.message : String(error)
    }

    process.stdout.write(JSON.stringify({
      missingSecret,
      secretKey: getStripeSecretKey(configuredEnv),
    }))
  `

  await Promise.all([
    writeFile(join(consumerDirectory, "consumer.ts"), consumerSource),
    writeFile(join(consumerDirectory, "runtime-probe.mjs"), runtimeProbe),
    writeFile(
      join(consumerDirectory, "tsconfig.source.json"),
      createTypeScriptConfig(typeRoots, [])
    ),
    writeFile(
      join(consumerDirectory, "tsconfig.production.json"),
      createTypeScriptConfig(typeRoots, ["production"])
    ),
  ])

  for (const mode of ["source", "production"]) {
    const project = `tsconfig.${mode}.json`
    const expectedTypeEntrypoint = getExpectedTypeEntrypoint(mode)

    execFileSync(typeScriptExecutable, ["--project", project], {
      cwd: consumerDirectory,
      stdio: ["ignore", "pipe", "pipe"],
    })

    const compiledFiles = execFileSync(
      typeScriptExecutable,
      ["--project", project, "--listFilesOnly"],
      {
        cwd: consumerDirectory,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }
    )

    if (!compiledFiles.split("\n").includes(expectedTypeEntrypoint)) {
      const paymentFiles = compiledFiles
        .split("\n")
        .filter((file) => file.endsWith("/src/env.ts") || file.endsWith("/dist/env.d.ts"))

      throw new Error(
        [
          `The ${mode} consumer did not resolve ${expectedTypeEntrypoint}.`,
          `Observed Payments files: ${JSON.stringify(paymentFiles)}`,
        ].join("\n")
      )
    }
  }

  const runtimeResult = readRuntimeResult(
    execFileSync(
      process.execPath,
      ["--conditions=production", join(consumerDirectory, "runtime-probe.mjs")],
      {
        cwd: consumerDirectory,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }
    )
  )

  if (
    runtimeResult.secretKey !== "sk_test_consumer" ||
    runtimeResult.missingSecret !==
      "STRIPE_SECRET_KEY is required for server-side Stripe API calls."
  ) {
    throw new Error(`Unexpected Payments consumer result: ${JSON.stringify(runtimeResult)}`)
  }

  process.stdout.write(
    `${JSON.stringify({
      modes: ["source", "production"],
      ok: true,
      operationBoundary: "missing-secret-preserved",
    })}\n`
  )
} finally {
  await rm(consumerDirectory, {
    force: true,
    recursive: true,
  })
}

/**
 * @param {string} mode
 */
function getExpectedTypeEntrypoint(mode) {
  if (mode === "production") {
    return join(consumerDirectory, "dist", "env.d.ts")
  }

  if (mode === "source") {
    return join(consumerDirectory, "src", "env.ts")
  }

  throw new Error(`Unsupported Payments consumer mode: ${mode}`)
}

/**
 * @param {string} nodeTypeRoots
 * @param {readonly string[]} customConditions
 */
function createTypeScriptConfig(nodeTypeRoots, customConditions) {
  return `${JSON.stringify(
    {
      compilerOptions: {
        customConditions,
        module: "NodeNext",
        moduleResolution: "NodeNext",
        noEmit: true,
        strict: true,
        target: "ES2024",
        typeRoots: [nodeTypeRoots],
        types: ["node"],
      },
      files: ["consumer.ts"],
    },
    null,
    2
  )}\n`
}

/**
 * @param {string} source
 */
function readRuntimeResult(source) {
  /** @type {unknown} */
  const parsed = JSON.parse(source)

  if (
    !isRecord(parsed) ||
    typeof parsed.secretKey !== "string" ||
    typeof parsed.missingSecret !== "string"
  ) {
    throw new Error("Expected a Payments runtime result with string result fields.")
  }

  return {
    missingSecret: parsed.missingSecret,
    secretKey: parsed.secretKey,
  }
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
