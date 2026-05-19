import net from "node:net"

import { type HarnessContext } from "../context.js"
import { mapServicesAsync } from "./service-map.js"
import {
  type DirectServiceDoctorReport,
  type HarnessDoctorReport,
  type TcpPortChecker,
  type TcpPortReport,
} from "./types.js"
import { getErrorCode } from "./utils.js"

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

export function checkTcpPort(options: {
  host: string
  port: number
  timeoutMs: number
}): Promise<TcpPortReport> {
  return new Promise((resolve) => {
    const socket = net.createConnection({
      host: options.host,
      port: options.port,
    })
    let settled = false

    const finish = (report: TcpPortReport) => {
      if (settled) {
        return
      }

      settled = true
      socket.destroy()
      resolve(report)
    }

    socket.setTimeout(options.timeoutMs)
    socket.once("connect", () =>
      finish({
        error: null,
        listening: true,
        status: "listening",
      })
    )
    socket.once("timeout", () =>
      finish({
        error: `Timed out after ${options.timeoutMs}ms.`,
        listening: false,
        status: "timeout",
      })
    )
    socket.once("error", (error) => {
      const code = getErrorCode(error)

      finish({
        error: code === "ECONNREFUSED" ? null : error.message,
        listening: false,
        status: code === "ECONNREFUSED" ? "closed" : "error",
      })
    })
  })
}
