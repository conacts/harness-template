import assert from "node:assert/strict"
import test from "node:test"

import {
  findNonLoopbackIpv4,
  getTcpListenerCommand,
  isLoopbackHost,
  parseListenerHosts,
  toNetworkUrl,
} from "./runtime-loopback.mjs"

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
