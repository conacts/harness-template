import { createAuditService } from "@repo/audit"

import { createStripeBillingProvider } from "../providers/stripe/billing.js"
import { createDefaultPaymentsRepositoryEffect } from "../repository/default.js"
import { createDatabasePaymentsLifecycleTransactionRunner } from "./transactions/database.js"
import { createPaymentsService as createProviderFreePaymentsService } from "./factory.js"
import type { CreatePaymentsServiceOptions, PaymentsService } from "./types.js"

export function createPaymentsService(options: CreatePaymentsServiceOptions = {}): PaymentsService {
  return createProviderFreePaymentsService(options, {
    createAuditService,
    createDatabaseLifecycleTransactionRunner: createDatabasePaymentsLifecycleTransactionRunner,
    createDefaultRepositoryEffect: createDefaultPaymentsRepositoryEffect,
    createStripeBillingProvider,
  })
}
