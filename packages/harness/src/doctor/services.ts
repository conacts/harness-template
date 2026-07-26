import { Effect } from "effect"

import type { HarnessContext } from "../context.js"
import { HarnessTcpPort } from "../platform.js"
import { mapServicesAsync, mapServicesEffect } from "./service-map.js"
import type { DirectServiceDoctorReport, HarnessDoctorReport, TcpPortChecker } from "./types.js"

export async function checkDirectServices(
  context: HarnessContext,
  checkPort: TcpPortChecker
): Promise<HarnessDoctorReport["services"]> {
  return mapServicesAsync((serviceKey) =>
    checkDirectService(
      context.resources.services[serviceKey].directUrl,
      context.resources.services[serviceKey].port
    )
  )

  async function checkDirectService(
    directUrl: string,
    port: number
  ): Promise<DirectServiceDoctorReport> {
    const result = await checkPort({
      host: "127.0.0.1",
      port,
      timeoutMs: 250,
    })

    return {
      directUrl,
      error: result.error,
      listening: result.listening,
      port,
      status: result.status,
    }
  }
}

export const checkDirectServicesEffect = Effect.fn("harness.doctor.checkDirectServices")(function* (
  context: HarnessContext
) {
  return yield* mapServicesEffect((serviceKey) =>
    checkDirectServiceEffect(
      context.resources.services[serviceKey].directUrl,
      context.resources.services[serviceKey].port
    )
  )
})

const checkTcpPortEffect = Effect.fn("harness.doctor.checkTcpPort")(function* (options: {
  host: string
  port: number
  timeoutMs: number
}) {
  const port = yield* HarnessTcpPort

  return yield* port.check(options)
})

const checkDirectServiceEffect = Effect.fn("harness.doctor.checkDirectService")(function* (
  directUrl: string,
  port: number
) {
  const result = yield* checkTcpPortEffect({
    host: "127.0.0.1",
    port,
    timeoutMs: 250,
  })

  return {
    directUrl,
    error: result.error,
    listening: result.listening,
    port,
    status: result.status,
  }
})
