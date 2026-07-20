import os from "node:os"
import path from "node:path"

import { Effect } from "effect"

import { type HarnessContext } from "../context.js"
import { HarnessFileSystem, HarnessHttpHead, HarnessProcess, HarnessTcpPort } from "../platform.js"
import { mapServices, mapServicesEffect } from "./service-map.js"
import {
  type PortlessDoctorReport,
  type PortlessRouteDoctorReport,
  type PortlessProxyStatus,
  type ServiceUrlChecker,
  type ServiceUrlDoctorReport,
  type TcpPortChecker,
  type TcpPortReport,
} from "./types.js"

export const checkPortlessStateEffect = Effect.fn("harness.doctor.checkPortlessState")(function* (
  context: HarnessContext,
  options: {
    checkPort?: TcpPortChecker
    checkUrl?: ServiceUrlChecker
  } = {}
) {
  const stateDir = process.env.PORTLESS_STATE_DIR ?? path.join(os.homedir(), ".portless")
  const proxy = yield* inspectPortlessProxyEffect(
    stateDir,
    context.resources.portlessProxyPort,
    options.checkPort
  )
  const routes = yield* inspectPortlessRoutesEffect(context, stateDir, options.checkPort)
  const serviceUrls = yield* mapServicesEffect((serviceKey) =>
    checkCanonicalServiceUrlEffect(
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
})

const checkServiceUrlEffect = Effect.fn("harness.doctor.checkServiceUrl")(function* (options: {
  timeoutMs: number
  url: string
}) {
  const httpHead = yield* HarnessHttpHead

  return yield* httpHead.check(options)
})

const inspectPortlessProxyEffect = Effect.fn("harness.doctor.inspectPortlessProxy")(function* (
  stateDir: string,
  expectedPort: number,
  checkPort?: TcpPortChecker
) {
  const pidPath = path.join(stateDir, "proxy.pid")
  const portPath = path.join(stateDir, "proxy.port")
  const tlsPath = path.join(stateDir, "proxy.tls")
  const pid = yield* readIntegerFileEffect(pidPath)
  const port = yield* readIntegerFileEffect(portPath)
  const tls = yield* readBooleanFlagFileEffect(tlsPath)

  if (pid === null && port === null) {
    const report: PortlessDoctorReport["proxy"] = {
      error: `Portless proxy state is missing at ${stateDir}.`,
      expectedPort,
      pid: null,
      port: null,
      portMatches: null,
      running: false,
      stateDir,
      status: "stopped",
      tls,
    }

    return report
  }

  if (pid === null || port === null) {
    const report: PortlessDoctorReport["proxy"] = {
      error: "Portless proxy state is incomplete.",
      expectedPort,
      pid,
      port,
      portMatches: port === null ? null : port === expectedPort,
      running: false,
      stateDir,
      status: "invalid-state",
      tls,
    }

    return report
  }

  const process = yield* HarnessProcess
  const pidAlive = yield* process.exists(pid)
  const portReport = yield* runTcpPortCheckEffect(checkPort, {
    host: "127.0.0.1",
    port,
    timeoutMs: 250,
  })
  const running = pidAlive && portReport.listening
  const portMatches = port === expectedPort
  const status: PortlessProxyStatus = !portMatches
    ? "misconfigured"
    : running
      ? "running"
      : pidAlive
        ? "unreachable"
        : "stale-pid"
  const report: PortlessDoctorReport["proxy"] = {
    error: !portMatches
      ? `Portless proxy is configured on port ${port}; expected ${expectedPort}.`
      : running
        ? null
        : !pidAlive
          ? `Portless proxy PID ${pid} is not running.`
          : portReport.error,
    expectedPort,
    pid,
    port,
    portMatches,
    running,
    stateDir,
    status,
    tls,
  }

  return report
})

const inspectPortlessRoutesEffect = Effect.fn("harness.doctor.inspectPortlessRoutes")(function* (
  context: HarnessContext,
  stateDir: string,
  checkPort?: TcpPortChecker
) {
  const fs = yield* HarnessFileSystem
  const routesPath = path.join(stateDir, "routes.json")

  if (!(yield* fs.exists(routesPath))) {
    const report: PortlessDoctorReport["routes"] = {
      error: `Portless routes are missing at ${routesPath}.`,
      exists: false,
      ...mapServices((serviceKey) =>
        createMissingPortlessRoute(context.resources.services[serviceKey].host)
      ),
      validJson: false,
    }

    return report
  }

  try {
    const routes = parsePortlessRoutes(
      JSON.parse(
        yield* fs.readText(routesPath, {
          operation: "Reading portless routes",
        })
      )
    )
    const currentRoutes = yield* mapServicesEffect((serviceKey) =>
      inspectPortlessRouteEffect(context.resources.services[serviceKey].host, routes, checkPort)
    )

    const report: PortlessDoctorReport["routes"] = {
      error: null,
      exists: true,
      ...currentRoutes,
      validJson: true,
    }

    return report
  } catch (error) {
    const report: PortlessDoctorReport["routes"] = {
      error: error instanceof Error ? error.message : String(error),
      exists: true,
      ...mapServices((serviceKey) =>
        createMissingPortlessRoute(context.resources.services[serviceKey].host)
      ),
      validJson: false,
    }

    return report
  }
})

const inspectPortlessRouteEffect = Effect.fn("harness.doctor.inspectPortlessRoute")(function* (
  hostname: string,
  routes: PortlessRouteRecord[],
  checkPort?: TcpPortChecker
) {
  const route = routes.find((candidate) => candidate.hostname === hostname)

  if (!route) {
    return createMissingPortlessRoute(hostname)
  }

  if (route.pid === null || route.port === null) {
    const report: PortlessRouteDoctorReport = {
      hostname,
      pid: route.pid,
      port: route.port,
      portListening: null,
      processAlive: null,
      registered: true,
      stale: true,
      status: "invalid-route",
    }

    return report
  }

  const process = yield* HarnessProcess
  const processAlive = route.pid > 0 ? yield* process.exists(route.pid) : true
  const portReport = yield* runTcpPortCheckEffect(checkPort, {
    host: "127.0.0.1",
    port: route.port,
    timeoutMs: 250,
  })
  const stale = !processAlive || !portReport.listening

  const report: PortlessRouteDoctorReport = {
    hostname,
    pid: route.pid,
    port: route.port,
    portListening: portReport.listening,
    processAlive,
    registered: true,
    stale,
    status: stale ? "stale" : "registered",
  }

  return report
})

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

const checkCanonicalServiceUrlEffect = Effect.fn("harness.doctor.checkCanonicalServiceUrl")(
  function* (
    url: string,
    route: PortlessRouteDoctorReport,
    options: {
      checkUrl?: ServiceUrlChecker
    }
  ) {
    if (!route.registered) {
      const report: ServiceUrlDoctorReport = {
        error: "Portless route is not registered.",
        reachable: false,
        status: "not-registered",
        statusCode: null,
        url,
      }

      return report
    }

    if (route.stale) {
      const report: ServiceUrlDoctorReport = {
        error: "Portless route is stale.",
        reachable: false,
        status: "stale-route",
        statusCode: null,
        url,
      }

      return report
    }

    return yield* runServiceUrlCheckEffect(options.checkUrl, {
      timeoutMs: 1000,
      url,
    })
  }
)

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

const readIntegerFileEffect = Effect.fn("harness.doctor.readIntegerFile")(function* (
  filePath: string
) {
  const contents = yield* readTextFileIfExistsEffect(filePath)

  if (contents === null) {
    return null
  }

  const value = Number(contents.trim())

  return Number.isInteger(value) ? value : null
})

const readBooleanFlagFileEffect = Effect.fn("harness.doctor.readBooleanFlagFile")(function* (
  filePath: string
) {
  const contents = yield* readTextFileIfExistsEffect(filePath)

  if (contents === null) {
    return null
  }

  const value = contents.trim()

  if (value === "1") {
    return true
  }

  if (value === "0") {
    return false
  }

  return null
})

const readTextFileIfExistsEffect = Effect.fn("harness.doctor.readTextFileIfExists")(function* (
  filePath: string
) {
  const fs = yield* HarnessFileSystem
  const exists = yield* fs.exists(filePath)

  if (!exists) {
    return null
  }

  return yield* fs.readText(filePath, {
    operation: `Reading ${filePath}`,
  })
})

function runTcpPortCheckEffect(
  checkPort: TcpPortChecker | undefined,
  options: {
    host: string
    port: number
    timeoutMs: number
  }
): Effect.Effect<TcpPortReport, unknown, HarnessTcpPort> {
  if (checkPort) {
    return Effect.tryPromise({
      try: () => checkPort(options),
      catch: (cause) => cause,
    })
  }

  return Effect.gen(function* () {
    const tcp = yield* HarnessTcpPort

    return yield* tcp.check(options)
  })
}

function runServiceUrlCheckEffect(
  checkUrl: ServiceUrlChecker | undefined,
  options: {
    timeoutMs: number
    url: string
  }
): Effect.Effect<ServiceUrlDoctorReport, unknown, HarnessHttpHead> {
  if (checkUrl) {
    return Effect.tryPromise({
      try: () => checkUrl(options),
      catch: (cause) => cause,
    })
  }

  return checkServiceUrlEffect(options)
}
