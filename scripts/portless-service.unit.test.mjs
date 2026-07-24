import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import fs from "node:fs"
import http from "node:http"
import os from "node:os"
import path from "node:path"

const repoRoot = path.resolve(import.meta.dirname, "..")

async function main() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "harness-portless-race-"))
  let proxy
  let children = []
  try {
    const stateDir = path.join(directory, "state")
    const fakePortless = writeFixture(
      directory,
      "fake-portless.mjs",
      `#!/usr/bin/env node
    import { spawn } from "node:child_process"
    import fs from "node:fs"
    import path from "node:path"
    const [serviceName, , , port, , ...command] = process.argv.slice(2)
    const hostname = serviceName + ".localhost"
    const routesPath = path.join(process.env.PORTLESS_STATE_DIR, "routes.json")
    const routes = fs.existsSync(routesPath) ? JSON.parse(fs.readFileSync(routesPath, "utf8")) : []
    await new Promise((resolve) => setTimeout(resolve, 75))
    routes.push({ hostname, pid: process.pid, port: Number(port) })
    fs.mkdirSync(path.dirname(routesPath), { recursive: true })
    fs.writeFileSync(routesPath, JSON.stringify(routes))
    const child = spawn(command[0], command.slice(1), { stdio: "inherit" })
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => child.kill(signal))
    child.on("exit", (code) => process.exit(code ?? 1))
  `
    )
    const service = writeFixture(
      directory,
      "service.mjs",
      `
    import http from "node:http"
    const [port, name] = process.argv.slice(2)
    http.createServer((_request, response) => response.end(name)).listen(Number(port), "127.0.0.1")
  `
    )
    proxy = await startProxy(stateDir)

    const ports = await Promise.all([
      reservePort(),
      reservePort(),
      reservePort(),
      reservePort(),
      reservePort(),
    ])
    const serviceNames = [
      "api.concurrent",
      "app.concurrent",
      "web.concurrent",
      "email.concurrent",
      "studio.concurrent",
    ]
    const names = [
      "api.concurrent.localhost",
      "app.concurrent.localhost",
      "web.concurrent.localhost",
      "email.concurrent.localhost",
      "studio.concurrent.localhost",
    ]
    children = names.map((name, index) =>
      spawn(
        process.execPath,
        [
          "scripts/portless-service.mjs",
          serviceNames[index],
          name,
          String(ports[index]),
          "--",
          process.execPath,
          service,
          String(ports[index]),
          name,
        ],
        {
          cwd: repoRoot,
          env: { ...process.env, HARNESS_PORTLESS_BIN: fakePortless, PORTLESS_STATE_DIR: stateDir },
          stdio: "ignore",
        }
      )
    )

    await waitFor(() => fs.existsSync(path.join(stateDir, "routes.json")))
    await waitFor(
      () =>
        JSON.parse(fs.readFileSync(path.join(stateDir, "routes.json"), "utf8")).length ===
        names.length
    )

    for (const name of names) {
      await waitFor(async () => (await requestCanonicalUrl(proxy.port, name)) === name)
    }
  } finally {
    children.forEach((child) => child.kill("SIGTERM"))
    await new Promise((resolve) => setTimeout(resolve, 100))
    await new Promise((resolve) => proxy?.close(resolve) ?? resolve())
    fs.rmSync(directory, { force: true, recursive: true })
  }
}

function writeFixture(directory, name, contents) {
  const fixturePath = path.join(directory, name)
  fs.writeFileSync(fixturePath, contents, { mode: 0o755 })
  return fixturePath
}

async function startProxy(stateDir) {
  const server = http.createServer((request, response) => {
    const hostname = request.headers.host?.split(":")[0]
    const routes = JSON.parse(fs.readFileSync(path.join(stateDir, "routes.json"), "utf8"))
    const route = routes.find((candidate) => candidate.hostname === hostname)
    if (!route) return response.writeHead(404).end()
    const upstreamRequest = http.get(`http://127.0.0.1:${route.port}`, (upstream) =>
      upstream.pipe(response)
    )
    upstreamRequest.on("error", () => response.writeHead(502).end())
  })
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  return { close: () => server.close(), port: server.address().port }
}

function reservePort() {
  return new Promise((resolve) => {
    const server = http.createServer()
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

function requestCanonicalUrl(port, hostname) {
  return new Promise((resolve, reject) => {
    const request = http.get(
      { host: "127.0.0.1", port, headers: { host: hostname } },
      (response) => {
        let body = ""
        response.on("data", (chunk) => (body += chunk))
        response.on("end", () => resolve(body))
      }
    )
    request.on("error", reject)
  })
}

async function waitFor(predicate) {
  const deadline = Date.now() + 5_000
  while (true) {
    try {
      if (await predicate()) return
    } catch {
      // The service can be registered before its child starts listening.
    }
    if (Date.now() > deadline)
      throw new Error("Timed out waiting for concurrent Portless registration.")
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

void main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`)
  process.exitCode = 1
})
