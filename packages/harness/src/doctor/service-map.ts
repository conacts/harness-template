import { HARNESS_SERVICE_KEYS, type HarnessServiceKey } from "../resources.js"

export function mapServices<T>(
  callback: (serviceKey: HarnessServiceKey) => T
): Record<HarnessServiceKey, T> {
  return Object.fromEntries(
    HARNESS_SERVICE_KEYS.map((serviceKey) => [serviceKey, callback(serviceKey)])
  ) as Record<HarnessServiceKey, T>
}

export async function mapServicesAsync<T>(
  callback: (serviceKey: HarnessServiceKey) => Promise<T>
): Promise<Record<HarnessServiceKey, T>> {
  const entries = await Promise.all(
    HARNESS_SERVICE_KEYS.map(
      async (serviceKey) => [serviceKey, await callback(serviceKey)] as const
    )
  )

  return Object.fromEntries(entries) as Record<HarnessServiceKey, T>
}
