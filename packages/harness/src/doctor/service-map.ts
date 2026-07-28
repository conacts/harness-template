import { Effect } from "effect"

import type { HarnessServiceKey } from "../resources.js"

export function mapServices<T>(
  callback: (serviceKey: HarnessServiceKey) => T
): Record<HarnessServiceKey, T> {
  return {
    api: callback("api"),
    app: callback("app"),
    email: callback("email"),
    studio: callback("studio"),
    web: callback("web"),
  }
}

export async function mapServicesAsync<T>(
  callback: (serviceKey: HarnessServiceKey) => Promise<T>
): Promise<Record<HarnessServiceKey, T>> {
  const [api, app, email, studio, web] = await Promise.all([
    callback("api"),
    callback("app"),
    callback("email"),
    callback("studio"),
    callback("web"),
  ])
  return { api, app, email, studio, web }
}

export function mapServicesEffect<T, E, R>(
  callback: (serviceKey: HarnessServiceKey) => Effect.Effect<T, E, R>
): Effect.Effect<Record<HarnessServiceKey, T>, E, R> {
  return Effect.all({
    api: callback("api"),
    app: callback("app"),
    email: callback("email"),
    studio: callback("studio"),
    web: callback("web"),
  })
}
