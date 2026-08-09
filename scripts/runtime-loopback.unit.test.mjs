import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import test from "node:test"
import { promisify } from "node:util"

import {
  findNonLoopbackIpv4,
  getTcpListenerCommand,
  isLoopbackHost,
  parseListenerHosts,
  toNetworkUrl,
} from "./runtime-loopback.mjs"

const execFileAsync = promisify(execFile)

void test("dev smoke observes an existing development process", async () => {
  const packageJson = JSON.parse(
    await readFile(fileURLToPath(new URL("../package.json", import.meta.url)), "utf8")
  )

  assert.match(packageJson.scripts["dev:smoke"], /--observe-development/)
  assert.doesNotMatch(packageJson.scripts["dev:smoke"], /runtime:smoke:loopback/)
})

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
