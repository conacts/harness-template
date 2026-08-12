import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import test from "node:test"
import { promisify } from "node:util"

import {
  findNonLoopbackIpv4,
  getTcpListenerCommand,
  isLoopbackHost,
  parseListenerHosts,
  resolveReachabilityHost,
  toNetworkUrl,
} from "./runtime-loopback.mjs"

const execFileAsync = promisify(execFile)

void test("dev smoke observes an existing development process", async () => {
  const packageJson = await readFile(
    fileURLToPath(new URL("../package.json", import.meta.url)),
    "utf8"
  )

  assert.match(packageJson, /"dev:smoke": [^\n]*smoke-existing-development\.mjs/)
  assert.doesNotMatch(packageJson, /"dev:smoke": "pnpm runtime:smoke:loopback"/)
  assert.match(
    packageJson,
    /"runtime:smoke:isolated": [^\n]*smoke-local-runtime-loopback\.mjs --isolated-network/
  )
})

void test("isolated smoke does not inspect unavailable host network interfaces", () => {
  assert.equal(
    resolveReachabilityHost(true, () => {
      throw new Error("network interface enumeration must not run")
    }),
    undefined
  )
})

void test("dev smoke waits for the worktree Portless CA", async () => {
  const portlessStateDirectory = await mkdtemp(join(tmpdir(), "harness-portless-ca-"))
  const environment = {
    ...process.env,
    PORTLESS_HTTPS: "1",
    PORTLESS_STATE_DIR: portlessStateDirectory,
  }
  delete environment.NODE_EXTRA_CA_CERTS
  for (const name of [
    "HARNESS_APP_URL",
    "HARNESS_APP_DIRECT_URL",
    "HARNESS_WEB_URL",
    "HARNESS_WEB_DIRECT_URL",
  ]) {
    delete environment[name]
  }

  const smoke = execFileAsync(
    process.execPath,
    [fileURLToPath(new URL("./smoke-existing-development.mjs", import.meta.url))],
    { detached: true, env: environment }
  )
  let settled = false
  void smoke.then(
    () => {
      settled = true
      return undefined
    },
    () => {
      settled = true
      return undefined
    }
  )
  await new Promise((resolve) => {
    setTimeout(resolve, 150)
  })
  assert.equal(settled, false)
  await writeFile(join(portlessStateDirectory, "ca.pem"), "")

  try {
    await assert.rejects(smoke, (error) => {
      assert.ok(isExecFileError(error))
      assert.equal(error.code, 1)
      assert.match(error.stderr, /Missing HARNESS_APP_URL/)
      return true
    })
  } finally {
    await rm(portlessStateDirectory, { force: true, recursive: true })
  }
})

void test("dev smoke skips Portless CA readiness in HTTP mode", async () => {
  const portlessStateDirectory = await mkdtemp(join(tmpdir(), "harness-portless-http-"))
  const environment = {
    ...process.env,
    PORTLESS_HTTPS: "0",
    PORTLESS_STATE_DIR: portlessStateDirectory,
  }
  delete environment.NODE_EXTRA_CA_CERTS
  for (const name of [
    "HARNESS_APP_URL",
    "HARNESS_APP_DIRECT_URL",
    "HARNESS_WEB_URL",
    "HARNESS_WEB_DIRECT_URL",
  ]) {
    delete environment[name]
  }

  try {
    await assert.rejects(
      execFileAsync(
        process.execPath,
        [fileURLToPath(new URL("./smoke-existing-development.mjs", import.meta.url))],
        { env: environment, timeout: 1_000 }
      ),
      (error) => {
        assert.ok(isExecFileError(error))
        assert.equal(error.code, 1)
        assert.match(error.stderr, /Missing HARNESS_APP_URL/)
        return true
      }
    )
  } finally {
    await rm(portlessStateDirectory, { force: true, recursive: true })
  }
})

/** @type {readonly NodeJS.Signals[]} */
const smokeTerminationSignals = ["SIGHUP", "SIGTERM"]

for (const terminationSignal of smokeTerminationSignals) {
  void test(
    `dev smoke forwards ${terminationSignal} to its observer`,
    { skip: process.platform === "win32" },
    async () => {
      const portlessStateDirectory = await mkdtemp(join(tmpdir(), "harness-portless-ca-"))
      const caPath = join(portlessStateDirectory, "ca.pem")
      await writeFile(caPath, "")
      const environment = {
        ...process.env,
        HARNESS_APP_DIRECT_URL: "http://127.0.0.1:1",
        HARNESS_APP_URL: "http://127.0.0.1:1",
        HARNESS_WEB_DIRECT_URL: "http://127.0.0.1:1",
        HARNESS_WEB_URL: "http://127.0.0.1:1",
        PORTLESS_HTTPS: "0",
        PORTLESS_STATE_DIR: portlessStateDirectory,
      }
      delete environment.NODE_EXTRA_CA_CERTS
      const child = execFile(
        process.execPath,
        [fileURLToPath(new URL("./smoke-existing-development.mjs", import.meta.url))],
        { detached: true, env: environment }
      )
      /** @type {Promise<{ code: number | null, signal: NodeJS.Signals | null }>} */
      const closed = new Promise((resolve) => {
        child.once("close", (code, signal) => {
          resolve({ code, signal })
        })
      })

      try {
        await new Promise((resolve) => {
          setTimeout(resolve, 500)
        })
        assert.equal(child.exitCode, null)
        child.kill(terminationSignal)
        /** @type {Promise<"timeout">} */
        const timedOut = new Promise((resolve) => {
          setTimeout(() => {
            resolve("timeout")
          }, 2_000)
        })
        const result = await Promise.race([closed, timedOut])
        assert.notEqual(result, "timeout")
        assert.deepEqual(result, { code: null, signal: terminationSignal })
      } finally {
        if (child.exitCode === null && child.signalCode === null) {
          child.kill("SIGTERM")
        }
        if (!(await settlesWithin(closed, 1_000)) && child.pid !== undefined) {
          try {
            process.kill(-child.pid, "SIGKILL")
          } catch (error) {
            assert.ok(error instanceof Error && "code" in error && error.code === "ESRCH")
          }
          await closed
        }
        await rm(portlessStateDirectory, { force: true, recursive: true })
      }
    }
  )
}

/**
 * @param {Promise<unknown>} promise
 * @param {number} timeoutMs
 * @returns {Promise<boolean>}
 */
async function settlesWithin(promise, timeoutMs) {
  /** @type {NodeJS.Timeout | undefined} */
  let timer
  /** @type {Promise<boolean>} */
  const settled = promise.then(() => true)
  /** @type {Promise<boolean>} */
  const timedOut = new Promise((resolve) => {
    timer = setTimeout(() => {
      resolve(false)
    }, timeoutMs)
  })
  const result = await Promise.race([settled, timedOut])
  if (timer !== undefined) {
    clearTimeout(timer)
  }
  return result
}

void test("runtime smoke reports missing generated URLs as redacted JSON", async () => {
  const env = { ...process.env }
  for (const name of [
    "HARNESS_APP_URL",
    "HARNESS_APP_DIRECT_URL",
    "HARNESS_WEB_URL",
    "HARNESS_WEB_DIRECT_URL",
  ]) {
    delete env[name]
  }
  env.BETTER_AUTH_SECRET = "must-not-appear"

  await assert.rejects(
    execFileAsync(
      process.execPath,
      [fileURLToPath(new URL("./smoke-local-runtime-loopback.mjs", import.meta.url))],
      { env }
    ),
    (error) => {
      assert.ok(isExecFileError(error))
      assert.equal(error.code, 1)
      assert.equal(error.stdout, "")
      assert.deepEqual(JSON.parse(error.stderr), {
        error: "Missing HARNESS_APP_URL. Run pnpm runtime:setup before this smoke.",
        ok: false,
      })
      assert.doesNotMatch(error.stderr, /must-not-appear|at requireUrl|file:\/\//)
      return true
    }
  )
})

/** @returns {error is Error & { code: number, stderr: string, stdout: string }} */
function isExecFileError(error) {
  return (
    error instanceof Error &&
    "code" in error &&
    typeof error.code === "number" &&
    "stderr" in error &&
    typeof error.stderr === "string" &&
    "stdout" in error &&
    typeof error.stdout === "string"
  )
}

void test("findNonLoopbackIpv4 ignores internal addresses", () => {
  assert.equal(
    findNonLoopbackIpv4({
      lo: [
        {
          address: "127.0.0.1",
          cidr: "127.0.0.1/8",
          family: "IPv4",
          internal: true,
          mac: "00:00:00:00:00:00",
          netmask: "255.0.0.0",
        },
      ],
      wifi: [
        {
          address: "10.0.0.149",
          cidr: "10.0.0.149/24",
          family: "IPv4",
          internal: false,
          mac: "00:00:00:00:00:01",
          netmask: "255.255.255.0",
        },
      ],
    }),
    "10.0.0.149"
  )
})

void test("toNetworkUrl preserves the direct port and path", () => {
  assert.equal(
    toNetworkUrl("http://127.0.0.1:3421/ready?mode=local", "10.0.0.149"),
    "http://10.0.0.149:3421/ready?mode=local"
  )
})

void test("parseListenerHosts finds IPv4 and IPv6 listeners for selected ports", () => {
  const listeners = parseListenerHosts(
    [
      "LISTEN 0 511 127.0.0.1:3421 0.0.0.0:*",
      "LISTEN 0 511 [::1]:3421 [::]:*",
      "LISTEN 0 511 0.0.0.0:7618 0.0.0.0:*",
      "LISTEN 0 511 127.0.0.1:9999 0.0.0.0:*",
    ].join("\n"),
    [3421, 7618]
  )

  assert.deepEqual(listeners.get(3421), ["127.0.0.1", "::1"])
  assert.deepEqual(listeners.get(7618), ["0.0.0.0"])
})

void test("parseListenerHosts accepts the macOS lsof field format", () => {
  const listeners = parseListenerHosts(
    ["p123", "n127.0.0.1:3421", "n[::1]:3421", "p456", "n*:7618"].join("\n"),
    [3421, 7618]
  )

  assert.deepEqual(listeners.get(3421), ["127.0.0.1", "::1"])
  assert.deepEqual(listeners.get(7618), ["*"])
})

void test("getTcpListenerCommand selects supported platform tools", () => {
  assert.deepEqual(getTcpListenerCommand("linux"), {
    args: ["-H", "-ltn"],
    file: "ss",
  })
  assert.deepEqual(getTcpListenerCommand("darwin"), {
    args: ["-nP", "-a", "-iTCP", "-sTCP:LISTEN", "-Fn"],
    file: "lsof",
  })
})

void test("isLoopbackHost accepts only IPv4 and IPv6 loopback listeners", () => {
  assert.equal(isLoopbackHost("127.0.0.1"), true)
  assert.equal(isLoopbackHost("::1"), true)
  assert.equal(isLoopbackHost("127.0.0.53%lo"), false)
  assert.equal(isLoopbackHost("0.0.0.0"), false)
  assert.equal(isLoopbackHost("*"), false)
})
