import fs from "node:fs"
import http from "node:http"
import https from "node:https"
import os from "node:os"
import path from "node:path"

import { type HarnessContext } from "../context.js"
import { mapServices, mapServicesAsync } from "./service-map.js"
import {
  type PortlessDoctorReport,
  type PortlessRouteDoctorReport,
  type ServiceUrlChecker,
  type ServiceUrlDoctorReport,
  type TcpPortChecker,
} from "./types.js"
import { processExists } from "./utils.js"

export async function checkPortlessState(
  context: HarnessContext,
  options: {
    checkPort: TcpPortChecker
    checkUrl: ServiceUrlChecker
  }
): Promise<PortlessDoctorReport> {
  const stateDir = process.env.PORTLESS_STATE_DIR ?? path.join(os.homedir(), ".portless")
  const proxy = await inspectPortlessProxy(stateDir, options.checkPort)
  const routes = await inspectPortlessRoutes(context, stateDir, options.checkPort)
  const serviceUrls = await mapServicesAsync((serviceKey) =>
    checkCanonicalServiceUrl(
      context.resources.services[serviceKey].url,
      routes[serviceKey],
      options
    )
  )

  return {
    proxy,
    routes,
    serviceUrls,
  }
}

export async function checkServiceUrl(options: {
  timeoutMs: number
  url: string
}): Promise<ServiceUrlDoctorReport> {
  let parsedUrl: URL

  try {
    parsedUrl = new URL(options.url)
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : String(error),
      reachable: false,
      status: "error",
      statusCode: null,
      url: options.url,
    }
  }

  const requestModule = parsedUrl.protocol === "https:" ? https : http

  return new Promise((resolve) => {
    const request = requestModule.request(
      parsedUrl,
      {
        method: "HEAD",
        rejectUnauthorized: false,
        timeout: options.timeoutMs,
      },
      (response) => {
        response.resume()
        resolve({
          error: null,
          reachable: true,
          status: "reachable",
          statusCode: response.statusCode ?? null,
          url: options.url,
        })
      }
    )

    request.once("timeout", () => {
      request.destroy()
      resolve({
        error: `Timed out after ${options.timeoutMs}ms.`,
        reachable: false,
        status: "timeout",
        statusCode: null,
        url: options.url,
      })
    })
    request.once("error", (error) => {
      resolve({
        error: error.message,
        reachable: false,
        status: "error",
        statusCode: null,
        url: options.url,
      })
    })
    request.end()
  })
}

async function inspectPortlessProxy(
  stateDir: string,
  checkPort: TcpPortChecker
): Promise<PortlessDoctorReport["proxy"]> {
  const pidPath = path.join(stateDir, "proxy.pid")
  const portPath = path.join(stateDir, "proxy.port")
  const tlsPath = path.join(stateDir, "proxy.tls")
  const pid = readIntegerFile(pidPath)
  const port = readIntegerFile(portPath)
  const tls = readBooleanFlagFile(tlsPath)

  if (pid === null && port === null) {
    return {
      error: `Portless proxy state is missing at ${stateDir}.`,
      pid: null,
      port: null,
      running: false,
      stateDir,
      status: "stopped",
      tls,
    }
  }

  if (pid === null || port === null) {
    return {
      error: "Portless proxy state is incomplete.",
      pid,
      port,
      running: false,
      stateDir,
      status: "invalid-state",
      tls,
    }
  }

  const pidAlive = processExists(pid)
  const portReport = await checkPort({
    host: "127.0.0.1",
    port,
    timeoutMs: 250,
  })
  const running = pidAlive && portReport.listening

  return {
    error: running
      ? null
      : !pidAlive
        ? `Portless proxy PID ${pid} is not running.`
        : portReport.error,
    pid,
    port,
    running,
    stateDir,
    status: running ? "running" : pidAlive ? "unreachable" : "stale-pid",
    tls,
  }
}

async function inspectPortlessRoutes(
  context: HarnessContext,
  stateDir: string,
  checkPort: TcpPortChecker
): Promise<PortlessDoctorReport["routes"]> {
  const routesPath = path.join(stateDir, "routes.json")

  if (!fs.existsSync(routesPath)) {
    return {
      error: `Portless routes are missing at ${routesPath}.`,
      exists: false,
      ...mapServices((serviceKey) =>
        createMissingPortlessRoute(context.resources.services[serviceKey].host)
      ),
      validJson: false,
    }
  }

  try {
    const routes = parsePortlessRoutes(JSON.parse(fs.readFileSync(routesPath, "utf8")))
    const currentRoutes = await mapServicesAsync((serviceKey) =>
      inspectPortlessRoute(context.resources.services[serviceKey].host, routes, checkPort)
    )

    return {
      error: null,
      exists: true,
      ...currentRoutes,
      validJson: true,
    }
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : String(error),
      exists: true,
      ...mapServices((serviceKey) =>
        createMissingPortlessRoute(context.resources.services[serviceKey].host)
      ),
      validJson: false,
    }
  }
}

async function inspectPortlessRoute(
  hostname: string,
  routes: PortlessRouteRecord[],
  checkPort: TcpPortChecker
): Promise<PortlessRouteDoctorReport> {
  const route = routes.find((candidate) => candidate.hostname === hostname)

  if (!route) {
    return createMissingPortlessRoute(hostname)
  }

  if (route.pid === null || route.port === null) {
    return {
      hostname,
      pid: route.pid,
      port: route.port,
      portListening: null,
      processAlive: null,
      registered: true,
      stale: true,
      status: "invalid-route",
    }
  }

  const processAlive = route.pid > 0 ? processExists(route.pid) : true
  const portReport = await checkPort({
    host: "127.0.0.1",
    port: route.port,
    timeoutMs: 250,
  })
  const stale = !processAlive || !portReport.listening

  return {
    hostname,
    pid: route.pid,
    port: route.port,
    portListening: portReport.listening,
    processAlive,
    registered: true,
    stale,
    status: stale ? "stale" : "registered",
  }
}

function createMissingPortlessRoute(hostname: string): PortlessRouteDoctorReport {
  return {
    hostname,
    pid: null,
    port: null,
    portListening: null,
    processAlive: null,
    registered: false,
    stale: false,
    status: "not-registered",
  }
}

async function checkCanonicalServiceUrl(
  url: string,
  route: PortlessRouteDoctorReport,
  options: {
    checkUrl: ServiceUrlChecker
  }
): Promise<ServiceUrlDoctorReport> {
  if (!route.registered) {
    return {
      error: "Portless route is not registered.",
      reachable: false,
      status: "not-registered",
      statusCode: null,
      url,
    }
  }

  if (route.stale) {
    return {
      error: "Portless route is stale.",
      reachable: false,
      status: "stale-route",
      statusCode: null,
      url,
    }
  }

  return options.checkUrl({
    timeoutMs: 1000,
    url,
  })
}

type PortlessRouteRecord = {
  hostname: string
  pid: number | null
  port: number | null
}

function parsePortlessRoutes(value: unknown): PortlessRouteRecord[] {
  if (!Array.isArray(value)) {
    throw new Error("Portless routes file must contain an array.")
  }

  return value.flatMap((route) => {
    if (typeof route !== "object" || route === null) {
      return []
    }

    const hostname = (route as { hostname?: unknown }).hostname
    const pid = (route as { pid?: unknown }).pid
    const port = (route as { port?: unknown }).port

    if (typeof hostname !== "string") {
      return []
    }

    return [
      {
        hostname,
        pid: typeof pid === "number" && Number.isInteger(pid) ? pid : null,
        port: typeof port === "number" && Number.isInteger(port) ? port : null,
      },
    ]
  })
}

function readIntegerFile(filePath: string): number | null {
  if (!fs.existsSync(filePath)) {
    return null
  }

  const value = Number(fs.readFileSync(filePath, "utf8").trim())

  return Number.isInteger(value) ? value : null
}

function readBooleanFlagFile(filePath: string): boolean | null {
  if (!fs.existsSync(filePath)) {
    return null
  }

  const value = fs.readFileSync(filePath, "utf8").trim()

  if (value === "1") {
    return true
  }

  if (value === "0") {
    return false
  }

  return null
}
