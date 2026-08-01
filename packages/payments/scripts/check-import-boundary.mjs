import { execFileSync, spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const packageDirectory = fileURLToPath(new URL("..", import.meta.url))
const repositoryRoot = fileURLToPath(new URL("../../..", import.meta.url))
const tsxCliPath = fileURLToPath(import.meta.resolve("tsx/cli"))

/**
 * @typedef {import("node:child_process").SpawnSyncReturns<string>} ProbeResult
 * @typedef {{
 *   actions: string[]
 *   checkoutStatus: "completed"
 *   coreService: "function"
 *   memoryRepository: "function"
 *   providerSessionId: "cs_import_boundary"
 *   testingProvider: "function"
 *   webhookHandled: true
 * }} PaymentsImportProbe
 */

execFileSync("pnpm", ["exec", "turbo", "build", "--filter=@repo/payments"], {
  cwd: repositoryRoot,
  stdio: "inherit",
})

const providerFreeProbe = String.raw`
  void (async () => {
    const { Effect } = await import("effect")
    const payments = await import("@repo/payments/core")
    const testing = await import("@repo/payments/testing")

    const now = new Date("2026-01-01T00:00:00.000Z")
    const organizationId = "org_payments_import_boundary"
    const auditEvents = []
    const audit = {
      checkHealthEffect: () => Effect.succeed({ ok: true, packageName: "audit-probe" }),
      getResourceTimelineEffect: () => Effect.succeed([]),
      listAuditEventsEffect: (input) =>
        Effect.succeed(
          auditEvents.filter(
            (event) =>
              event.organizationId === input.organizationId &&
              (input.action === undefined || event.action === input.action) &&
              (input.idempotencyKey === undefined ||
                event.idempotencyKey === input.idempotencyKey) &&
              (input.resource === undefined ||
                (event.resourceId === input.resource.id &&
                  event.resourceType === input.resource.type))
          )
        ),
      recordAuditEventEffect: (input) => {
        const record = {
          action: input.action,
          actorId: input.actor.id ?? null,
          actorType: input.actor.type,
          correlationId: input.context?.correlationId ?? null,
          createdAt: now,
          id: "audit_import_boundary_" + String(auditEvents.length + 1),
          idempotencyKey: input.context?.idempotencyKey ?? null,
          message: input.message ?? null,
          metadataJson: input.metadata ?? null,
          occurredAt: input.occurredAt ?? now,
          organizationId: input.organizationId,
          outcome: input.outcome,
          requestId: input.context?.requestId ?? null,
          resourceId: input.resource.id,
          resourceType: input.resource.type,
          targetId: input.target?.id ?? null,
          targetType: input.target?.type ?? null,
          workflowRunId: input.context?.workflowRunId ?? null,
        }

        auditEvents.push(record)

        return Effect.succeed(record)
      },
    }
    const repository = testing.createMemoryPaymentsRepository({ now: () => now })
    const stripe = testing.createFakeStripeBillingProvider({
      constructWebhookEventEffect: () =>
        Effect.succeed({
          checkoutSession: {
            billingCheckoutSessionId: "billing_checkout_import_boundary",
            billingCustomerId: "billing_customer_import_boundary",
            completedAt: now,
            metadataJson: { source: "import-boundary" },
            organizationId,
            providerCheckoutSessionId: "cs_import_boundary",
            providerCustomerId: "cus_import_boundary",
            providerSubscriptionId: null,
          },
          eventCreatedAt: now,
          eventId: "evt_import_boundary",
          eventType: "checkout.session.completed",
          kind: "checkout_session_completed",
        }),
      createCheckoutSessionEffect: () =>
        Effect.succeed({
          expiresAt: new Date("2026-01-01T23:00:00.000Z"),
          providerCheckoutSessionId: "cs_import_boundary",
          providerSubscriptionId: null,
          url: "https://checkout.stripe.test/cs_import_boundary",
        }),
      createCustomerEffect: () =>
        Effect.succeed({ providerCustomerId: "cus_import_boundary" }),
    })
    const service = payments.createPaymentsService({
      audit,
      createCheckoutSessionId: () => "billing_checkout_import_boundary",
      createCustomerId: () => "billing_customer_import_boundary",
      getRepository: () => repository,
      now: () => now,
      persistenceMode: "direct",
      stripe,
    })
    const authorization = {
      actor: {
        apiKeyId: "key_payments_import_boundary",
        configId: organizationId,
        environment: "test",
        organizationId,
        type: "api_key",
      },
      permissionGrants: [
        { permissions: ["create"], resource: "billing_checkout_session" },
      ],
    }
    const hosted = await Effect.runPromise(
      service.createHostedCheckoutSessionEffect({
        authorization,
        cancelUrl: "https://example.test/cancel",
        organizationId,
        successUrl: "https://example.test/success",
      })
    )
    const webhook = await Effect.runPromise(
      service.syncStripeWebhookEventEffect({
        payload: '{"id":"evt_import_boundary"}',
        signature: "verified-by-fake-provider",
      })
    )
    const checkout = await Effect.runPromise(
      repository.findCheckoutSessionByIdEffect({
        checkoutSessionId: hosted.checkoutSession.id,
        organizationId,
      })
    )

    process.stdout.write(JSON.stringify({
      actions: auditEvents.map((event) => event.action),
      checkoutStatus: checkout?.status,
      coreService: typeof payments.createPaymentsService,
      memoryRepository: typeof testing.createMemoryPaymentsRepository,
      providerSessionId: hosted.provider.providerCheckoutSessionId,
      testingProvider: typeof testing.createFakeStripeBillingProvider,
      webhookHandled: webhook.handled,
    }))
  })()
`

const denyHook = createDenyImportsUrl([
  "@repo/db",
  "@repo/db/client",
  "@repo/db/schema",
  "@repo/db/transaction",
  "@repo/payments/env",
  "@repo/payments/providers/stripe",
  "drizzle-orm",
  "stripe",
])
const sourceRejectedRelativeImports = [
  "./src/env.ts",
  "./src/providers/stripe/billing.ts",
  "./src/repository/default.ts",
].map((specifier) =>
  runRejectedProbe(
    [tsxCliPath, "--import", denyHook, "--eval", rejectedImportProbe(specifier)],
    specifier
  )
)
const productionRejectedRelativeImports = [
  "./dist/env.js",
  "./dist/providers/stripe/billing.js",
  "./dist/repository/default.js",
].map((specifier) =>
  runRejectedProbe(
    [
      "--conditions=production",
      "--import",
      denyHook,
      "--input-type=module",
      "--eval",
      rejectedImportProbe(specifier),
    ],
    specifier
  )
)
const source = runSuccessfulProbe([tsxCliPath, "--import", denyHook, "--eval", providerFreeProbe])
const production = runSuccessfulProbe([
  "--conditions=production",
  "--import",
  denyHook,
  "--input-type=module",
  "--eval",
  providerFreeProbe,
])

process.stdout.write(
  `${JSON.stringify({
    modes: ["source", "production"],
    ok: true,
    probes: { production, source },
    providerBoundary: "payments-core-plus-explicit-runtime-adapters",
    rejectedRelativeImports: {
      production: productionRejectedRelativeImports,
      source: sourceRejectedRelativeImports,
    },
  })}\n`
)

/**
 * @param {string[]} specifiers
 * @returns {string}
 */
function createDenyImportsUrl(specifiers) {
  const hookSource = `
    import { registerHooks } from "node:module"
    import { isAbsolute, relative, sep } from "node:path"
    import { fileURLToPath } from "node:url"

    const deniedSpecifiers = new Set(${JSON.stringify(specifiers)})
    const packageDirectory = ${JSON.stringify(packageDirectory)}
    const repositoryRoot = ${JSON.stringify(repositoryRoot)}
    const deniedPaymentsFiles = new Set([
      "dist/env.js",
      "dist/repository/default.js",
      "src/env.ts",
      "src/repository/default.ts",
    ])
    const deniedPaymentsDirectories = [
      "dist/providers/stripe/",
      "src/providers/stripe/",
    ]

    registerHooks({
      resolve(specifier, context, nextResolve) {
        if (deniedSpecifiers.has(specifier)) {
          throw new Error(\`Denied Payments core import boundary: \${specifier}\`)
        }

        const result = nextResolve(specifier, context)
        const paymentsPath = relativeFilePath(packageDirectory, result.url)
        const repositoryPath = relativeFilePath(repositoryRoot, result.url)
        const resolvedPath = filePath(result.url)
        const normalizedResolvedPath = resolvedPath?.split(sep).join("/") ?? null
        const deniedPaymentsPath =
          paymentsPath !== null &&
          (deniedPaymentsFiles.has(paymentsPath) ||
            deniedPaymentsDirectories.some((directory) => paymentsPath.startsWith(directory)))
        const deniedDatabasePath =
          repositoryPath !== null &&
          (repositoryPath === "packages/db" || repositoryPath.startsWith("packages/db/"))
        const deniedProviderDependency =
          normalizedResolvedPath !== null &&
          /\\/node_modules\\/(?:\\.pnpm\\/[^/]+\\/node_modules\\/)?(?:drizzle-orm|stripe)(?:\\/|$)/.test(
            normalizedResolvedPath
          )

        if (deniedPaymentsPath || deniedDatabasePath || deniedProviderDependency) {
          throw new Error(
            \`Denied Payments core import boundary: \${specifier} -> \${result.url}\`
          )
        }

        return result
      },
    })

    function relativeFilePath(root, url) {
      const resolvedPath = filePath(url)

      if (resolvedPath === null) {
        return null
      }

      const relativePath = relative(root, resolvedPath)

      if (
        relativePath === "" ||
        relativePath === ".." ||
        relativePath.startsWith(\`..\${sep}\`) ||
        isAbsolute(relativePath)
      ) {
        return null
      }

      return relativePath.split(sep).join("/")
    }

    function filePath(url) {
      return url.startsWith("file:") ? fileURLToPath(url) : null
    }
  `

  return `data:text/javascript,${encodeURIComponent(hookSource)}`
}

/**
 * @param {string} specifier
 * @returns {string}
 */
function rejectedImportProbe(specifier) {
  return `void (async () => { await import(${JSON.stringify(specifier)}) })()`
}

/**
 * @param {string[]} args
 * @param {string} specifier
 * @returns {string}
 */
function runRejectedProbe(args, specifier) {
  const probe = spawnSync(process.execPath, args, {
    cwd: packageDirectory,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  })

  if (
    probe.status === 0 ||
    !probe.stderr.includes(`Denied Payments core import boundary: ${specifier} ->`)
  ) {
    throw new Error(
      `Expected the Payments provider-free boundary to reject relative import ${specifier}.\n${probe.stderr}`
    )
  }

  return specifier
}

/**
 * @param {string[]} args
 * @returns {PaymentsImportProbe}
 */
function runSuccessfulProbe(args) {
  const probe = spawnSync(process.execPath, args, {
    cwd: packageDirectory,
    encoding: "utf8",
    env: {
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "malformed-provider-env",
      STRIPE_SECRET_KEY: "malformed-provider-env",
    },
    stdio: ["ignore", "pipe", "pipe"],
  })

  if (probe.status !== 0) {
    throw new Error(probe.stderr)
  }

  /** @type {unknown} */
  const parsed = JSON.parse(probe.stdout)
  const expectedActions = [
    "billing.customer.created",
    "billing.checkout.started",
    "billing.checkout.completed",
  ]

  if (
    !isUnknownRecord(parsed) ||
    !isStringArray(parsed.actions) ||
    parsed.checkoutStatus !== "completed" ||
    parsed.coreService !== "function" ||
    parsed.memoryRepository !== "function" ||
    parsed.providerSessionId !== "cs_import_boundary" ||
    parsed.testingProvider !== "function" ||
    parsed.webhookHandled !== true ||
    JSON.stringify(parsed.actions) !== JSON.stringify(expectedActions)
  ) {
    throw new Error("Expected the Payments provider-free lifecycle probe to pass.")
  }

  return parsed
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isUnknownRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * @param {unknown} value
 * @returns {value is string[]}
 */
function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string")
}
