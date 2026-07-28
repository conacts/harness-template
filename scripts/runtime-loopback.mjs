import { networkInterfaces } from "node:os"

const loopbackHosts = new Set(["127.0.0.1", "::1"])
export const tcpListenerCommand = Object.freeze({
  args: Object.freeze(["-nP", "-a", "-iTCP", "-sTCP:LISTEN", "-Fn"]),
  file: "lsof",
})

/**
 * @param {ReturnType<typeof networkInterfaces>} [interfaces]
 * @returns {string | undefined}
 */
export function findNonLoopbackIpv4(interfaces = networkInterfaces()) {
  for (const addresses of Object.values(interfaces)) {
    for (const address of addresses ?? []) {
      if (address.family === "IPv4" && !address.internal) {
        return address.address
      }
    }
  }

  return undefined
}

/**
 * @param {string} directUrl
 * @param {string} networkHost
 */
export function toNetworkUrl(directUrl, networkHost) {
  const url = new URL(directUrl)
  url.hostname = networkHost
  return url.toString()
}

/**
 * @param {string} output
 * @param {readonly number[]} ports
 */
export function parseListenerHosts(output, ports) {
  const requestedPorts = new Set(ports)
  /** @type {Map<number, string[]>} */
  const hostsByPort = new Map(ports.map((port) => [port, []]))

  for (const line of output.split(/\r?\n/u)) {
    if (!line.startsWith("n")) {
      continue
    }

    const endpoint = parseEndpoint(line.slice(1))
    if (endpoint === undefined || !requestedPorts.has(endpoint.port)) {
      continue
    }

    hostsByPort.get(endpoint.port)?.push(endpoint.host)
  }

  return hostsByPort
}

/** @param {string} host */
export function isLoopbackHost(host) {
  return loopbackHosts.has(host.split("%", 1)[0] ?? host)
}

/** @param {string} endpoint */
function parseEndpoint(endpoint) {
  if (endpoint.startsWith("[")) {
    const closingBracket = endpoint.indexOf("]")
    if (closingBracket < 0 || endpoint[closingBracket + 1] !== ":") {
      return undefined
    }

    const port = Number(endpoint.slice(closingBracket + 2))
    return Number.isInteger(port)
      ? {
          host: endpoint.slice(1, closingBracket),
          port,
        }
      : undefined
  }

  const separator = endpoint.lastIndexOf(":")
  if (separator < 0) {
    return undefined
  }

  const port = Number(endpoint.slice(separator + 1))
  return Number.isInteger(port)
    ? {
        host: endpoint.slice(0, separator),
        port,
      }
    : undefined
}
