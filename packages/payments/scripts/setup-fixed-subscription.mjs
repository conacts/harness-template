import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

import Stripe from "stripe"

export const stripeApiVersion = "2026-06-24.dahlia"
export const productMetadataKey = "harness_template_fixed_subscription"

/** @typedef {import("stripe").default} StripeClient */
/** @typedef {import("stripe").Stripe.Price} StripePrice */
/** @typedef {import("stripe").Stripe.Product} StripeProduct */
/** @typedef {Readonly<Record<string, string | undefined>>} RuntimeEnv */
/**
 * @typedef {object} StripeSetupConfig
 * @property {string} currency
 * @property {string} lookupKey
 * @property {string | undefined} productId
 * @property {string} productName
 * @property {string} secretKey
 * @property {number} unitAmount
 */
/**
 * @typedef {object} StripeSetupOptions
 * @property {RuntimeEnv} [runtimeEnv]
 * @property {StripeClient} [stripe]
 */

/**
 * @param {StripeSetupOptions} [options]
 * @returns {Promise<void>}
 */
export async function main(options = {}) {
  const runtimeEnv = options.runtimeEnv ?? readRuntimeEnv()
  const config = readStripeSetupConfig(runtimeEnv)
  const stripe =
    options.stripe ??
    new Stripe(config.secretKey, {
      apiVersion: stripeApiVersion,
      typescript: true,
    })

  const existingPrice = await findPriceByLookupKey(stripe, config.lookupKey)
  const price = existingPrice ?? (await createMonthlyPrice(stripe, config))

  process.stdout.write(formatReadyOutput(price, config.lookupKey))
}

/**
 * @param {RuntimeEnv} runtimeEnv
 * @returns {StripeSetupConfig}
 */
export function readStripeSetupConfig(runtimeEnv) {
  return {
    currency: (runtimeEnv.STRIPE_FIXED_MONTHLY_CURRENCY ?? "usd").toLowerCase(),
    lookupKey: runtimeEnv.STRIPE_FIXED_MONTHLY_PRICE_LOOKUP_KEY ?? "harness_business_monthly",
    productId: runtimeEnv.STRIPE_FIXED_MONTHLY_PRODUCT_ID,
    productName: runtimeEnv.STRIPE_FIXED_MONTHLY_PRODUCT_NAME ?? "Business Subscription",
    secretKey: readRequiredStripeSecretKey(runtimeEnv),
    unitAmount: readPositiveIntegerEnv(runtimeEnv, "STRIPE_FIXED_MONTHLY_AMOUNT_CENTS", 4900),
  }
}

/**
 * @param {StripePrice} price
 * @param {string} lookupKey
 * @returns {string}
 */
export function formatReadyOutput(price, lookupKey) {
  return [
    "Stripe fixed monthly subscription is ready.",
    "",
    `Product: ${typeof price.product === "string" ? price.product : price.product.id}`,
    `Price: ${price.id}`,
    `Lookup key: ${lookupKey}`,
    "",
    "Add this to the API environment:",
    `STRIPE_FIXED_MONTHLY_PRICE_ID=${price.id}`,
    "",
  ].join("\n")
}

/**
 * @param {StripeClient} stripe
 * @param {StripeSetupConfig} config
 * @returns {Promise<StripePrice>}
 */
async function createMonthlyPrice(stripe, config) {
  const product = await findOrCreateProduct(stripe, config)

  return stripe.prices.create({
    currency: config.currency,
    lookup_key: config.lookupKey,
    metadata: {
      [productMetadataKey]: "true",
    },
    product: product.id,
    recurring: {
      interval: "month",
    },
    unit_amount: config.unitAmount,
  })
}

/**
 * @param {StripeClient} stripe
 * @param {string} value
 * @returns {Promise<StripePrice | null>}
 */
async function findPriceByLookupKey(stripe, value) {
  const prices = await stripe.prices.list({
    active: true,
    limit: 1,
    lookup_keys: [value],
  })

  return prices.data[0] ?? null
}

/**
 * @param {StripeClient} stripe
 * @param {StripeSetupConfig} config
 * @returns {Promise<StripeProduct>}
 */
async function findOrCreateProduct(stripe, config) {
  if (typeof config.productId === "string" && config.productId.length > 0) {
    return stripe.products.retrieve(config.productId)
  }

  const products = await stripe.products.list({
    active: true,
    limit: 100,
  })
  const existing = products.data.find((product) => product.metadata[productMetadataKey] === "true")

  if (existing) {
    return existing
  }

  return stripe.products.create({
    metadata: {
      [productMetadataKey]: "true",
    },
    name: config.productName,
  })
}

/**
 * @param {RuntimeEnv} runtimeEnv
 * @returns {string}
 */
function readRequiredStripeSecretKey(runtimeEnv) {
  const value = runtimeEnv.STRIPE_SECRET_KEY

  if (typeof value !== "string" || value.length === 0) {
    throw new Error(
      [
        "STRIPE_SECRET_KEY is required.",
        "Load it from the API app environment; Stripe CLI login alone is not used by this Node script.",
      ].join(" ")
    )
  }

  if (!value.startsWith("sk_")) {
    throw new Error("STRIPE_SECRET_KEY must start with sk_.")
  }

  return value
}

/**
 * @param {RuntimeEnv} runtimeEnv
 * @param {string} name
 * @param {number} defaultValue
 * @returns {number}
 */
function readPositiveIntegerEnv(runtimeEnv, name, defaultValue) {
  const rawValue = runtimeEnv[name]

  if (typeof rawValue !== "string" || rawValue.length === 0) {
    return defaultValue
  }

  const value = Number(rawValue)

  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer.`)
  }

  return value
}

/** @returns {NodeJS.ProcessEnv} */
function readRuntimeEnv() {
  // oxlint-disable-next-line node/no-process-env -- this CLI script is the process edge.
  return process.env
}

/**
 * @param {string} metaUrl
 * @param {string | undefined} argvPath
 * @returns {boolean}
 */
function isMainModule(metaUrl, argvPath) {
  return Boolean(argvPath) && fileURLToPath(metaUrl) === resolve(argvPath)
}

if (isMainModule(import.meta.url, process.argv[1])) {
  await main()
}
