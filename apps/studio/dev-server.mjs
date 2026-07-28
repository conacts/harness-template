#!/usr/bin/env node
import { spawn } from "node:child_process"
import http from "node:http"
import path from "node:path"
import { fileURLToPath } from "node:url"

const routePort = readPort(process.env.PORT ?? process.env.HARNESS_STUDIO_PORT, "PORT")
const bridgePort = readPort(
  process.env.HARNESS_STUDIO_BRIDGE_PORT ?? String(routePort + 1000),
  "HARNESS_STUDIO_BRIDGE_PORT"
)
const drizzleUrl =
  process.env.HARNESS_STUDIO_DRIZZLE_URL ?? `https://local.drizzle.studio?port=${bridgePort}`

if (routePort === bridgePort) {
  throw new Error("Studio launcher port and Drizzle bridge port must be different.")
}

const appDir = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(appDir, "../..")
const bridge = spawn("pnpm", ["--filter", "@repo/db", "db:studio"], {
  cwd: repoRoot,
  env: {
    ...process.env,
    HARNESS_STUDIO_PORT: String(bridgePort),
    PORT: String(bridgePort),
  },
  stdio: "inherit",
})
let shuttingDown = false
let bridgeExited = false

const server = http.createServer((request, response) => {
  if (request.url === "/health" || request.url === "/healthz") {
    response.writeHead(200, {
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
    })
    response.end("ok\n")
    return
  }

  response.writeHead(302, {
    "Cache-Control": "no-store",
    "Content-Type": "text/plain; charset=utf-8",
    Location: drizzleUrl,
  })
  response.end(`Redirecting to ${drizzleUrl}\n`)
})

bridge.once("error", (error) => {
  console.error(error instanceof Error ? error.message : String(error))
  server.close(() => {
    process.exit(1)
  })
})

server.on("error", (error) => {
  console.error(error instanceof Error ? error.message : String(error))
  bridge.kill("SIGTERM")
  process.exitCode = 1
})

server.listen(routePort, "127.0.0.1", () => {
  console.log(`Studio launcher is up on http://127.0.0.1:${routePort}`)
  console.log(`Drizzle Studio UI: ${drizzleUrl}`)
  console.log(`Drizzle bridge port: ${bridgePort}`)
})

bridge.once("exit", (code, signal) => {
  bridgeExited = true

  if (shuttingDown) {
    return
  }

  shuttingDown = true
  server.close(() => {
    if (typeof signal === "string" && signal.length > 0) {
      console.error(`Drizzle Studio exited with signal ${signal}`)
      process.exit(1)
    }

    process.exit(code ?? 0)
  })
})

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    shutdownFromSignal(signal)
  })
}

/** @param {NodeJS.Signals} signal */
function shutdownFromSignal(signal) {
  if (shuttingDown) {
    return
  }

  shuttingDown = true
  const timeout = setTimeout(() => {
    bridge.kill("SIGKILL")
    process.exit(1)
  }, 3000)

  const finish = () => {
    clearTimeout(timeout)
    server.close(() => {
      process.exit(0)
    })
  }

  if (bridgeExited) {
    finish()
    return
  }

  bridge.once("exit", finish)
  bridge.kill(signal)
}

/**
 * @param {string | undefined} value
 * @param {string} name
 */
function readPort(value, name) {
  const port = Number(value)

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${name} must be a TCP port between 1 and 65535.`)
  }

  return port
}
