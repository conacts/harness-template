/**
 * @param {string | undefined} value
 * @param {number} fallback
 */
export function parsePositiveInteger(value, fallback) {
  const parsed = Number.parseInt(value ?? "", 10)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

/** @param {string} serviceScript */
export function getSupervisorOwnershipRecordName(serviceScript) {
  if (serviceScript === "dev:services") {
    return "dev-supervisor-dev-services.owner"
  }

  if (serviceScript === "dev:services:all") {
    return "dev-supervisor-dev-services-all.owner"
  }

  return null
}

/**
 * @param {string} output
 * @param {number} rootPid
 */
export function summarizeProcessTree(output, rootPid) {
  /** @type {Array<{ command: string, parentPid: number, pid: number, rssKb: number }>} */
  const processes = []
  for (const line of output.split("\n")) {
    const match = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/)
    if (
      match?.[1] !== undefined &&
      match[2] !== undefined &&
      match[3] !== undefined &&
      match[4] !== undefined
    ) {
      processes.push({
        command: match[4],
        parentPid: Number(match[2]),
        pid: Number(match[1]),
        rssKb: Number(match[3]),
      })
    }
  }
  const descendantPids = new Set([rootPid])
  let foundDescendant = true

  while (foundDescendant) {
    foundDescendant = false

    for (const processInfo of processes) {
      if (!descendantPids.has(processInfo.pid) && descendantPids.has(processInfo.parentPid)) {
        descendantPids.add(processInfo.pid)
        foundDescendant = true
      }
    }
  }

  let rssKb = 0
  let postcssWorkers = 0

  for (const processInfo of processes) {
    if (!descendantPids.has(processInfo.pid)) {
      continue
    }

    rssKb += processInfo.rssKb

    if (processInfo.command.includes(".next/dev/build/postcss.js")) {
      postcssWorkers += 1
    }
  }

  return { postcssWorkers, rssMb: rssKb / 1_024 }
}
