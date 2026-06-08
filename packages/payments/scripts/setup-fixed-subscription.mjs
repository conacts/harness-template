import Stripe from "stripe"

const stripeApiVersion = "2026-04-22.dahlia"
const productMetadataKey = "harness_template_fixed_subscription"
const runtimeEnv = readRuntimeEnv()

const secretKey = readRequiredEnv("STRIPE_SECRET_KEY")
const lookupKey = runtimeEnv.STRIPE_FIXED_MONTHLY_PRICE_LOOKUP_KEY ?? "harness_business_monthly"
const productName = runtimeEnv.STRIPE_FIXED_MONTHLY_PRODUCT_NAME ?? "Business Subscription"
const currency = (runtimeEnv.STRIPE_FIXED_MONTHLY_CURRENCY ?? "usd").toLowerCase()
const unitAmount = readPositiveIntegerEnv("STRIPE_FIXED_MONTHLY_AMOUNT_CENTS", 4900)
const stripe = new Stripe(secretKey, {
  apiVersion: stripeApiVersion,
  typescript: true,
})

const existingPrice = await findPriceByLookupKey(lookupKey)
const price = existingPrice ?? (await createMonthlyPrice())

process.stdout.write(
  [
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
)

async function createMonthlyPrice() {
  const product = await findOrCreateProduct()

  return stripe.prices.create({
    currency,
    lookup_key: lookupKey,
    metadata: {
      [productMetadataKey]: "true",
    },
    product: product.id,
    recurring: {
      interval: "month",
    },
    unit_amount: unitAmount,
  })
}

async function findPriceByLookupKey(value) {
  const prices = await stripe.prices.list({
    active: true,
    limit: 1,
    lookup_keys: [value],
  })

  return prices.data[0] ?? null
}

async function findOrCreateProduct() {
  if (runtimeEnv.STRIPE_FIXED_MONTHLY_PRODUCT_ID) {
    return stripe.products.retrieve(runtimeEnv.STRIPE_FIXED_MONTHLY_PRODUCT_ID)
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
    name: productName,
  })
}

function readRequiredEnv(name) {
  const value = runtimeEnv[name]

  if (!value) {
    throw new Error(`${name} is required.`)
  }

  if (name === "STRIPE_SECRET_KEY" && !value.startsWith("sk_")) {
    throw new Error("STRIPE_SECRET_KEY must start with sk_.")
  }

  return value
}

function readPositiveIntegerEnv(name, defaultValue) {
  const rawValue = runtimeEnv[name]

  if (!rawValue) {
    return defaultValue
  }

  const value = Number(rawValue)

  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer.`)
  }

  return value
}

function readRuntimeEnv() {
  // oxlint-disable-next-line node/no-process-env -- this CLI script is the process edge.
  return process.env
}
