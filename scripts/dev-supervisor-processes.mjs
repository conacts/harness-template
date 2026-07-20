export function parsePositiveInteger(value, fallback) {
  const parsed = Number.parseInt(value ?? "", 10)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

export function summarizeProcessTree(output, rootPid) {
  const processes = output
    .split("\n")
    .map((line) => line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/))
    .filter(Boolean)
    .map((match) => ({
      command: match[4],
      parentPid: Number(match[2]),
      pid: Number(match[1]),
      rssKb: Number(match[3]),
    }))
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
