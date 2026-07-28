#!/usr/bin/env node

import { existsSync } from "node:fs"
import { readdir, readFile } from "node:fs/promises"
import path from "node:path"

const defaultLimit = 100
const defaultLogDirectory = ".evlog/logs"

const options = parseArgs(process.argv.slice(2))
const logDirectory = path.resolve(process.cwd(), options.directory)
const events = await readEvents(logDirectory)
const filteredEvents = events.filter((event) => {
  if (options.errors && !isErrorEvent(event)) {
    return false
  }

  if (
    options.service !== undefined &&
    options.service.length > 0 &&
    event.service !== options.service
  ) {
    return false
  }

  if (options.path !== undefined && options.path.length > 0 && event.path !== options.path) {
    return false
  }

  if (
    options.requestId !== undefined &&
    options.requestId.length > 0 &&
    event.requestId !== options.requestId
  ) {
    return false
  }

  return true
})
const selectedEvents = filteredEvents.slice(-options.limit)

process.stdout.write(
  `${JSON.stringify(
    {
      count: selectedEvents.length,
      filters: {
        errors: options.errors,
        path: options.path,
        requestId: options.requestId,
        service: options.service,
      },
      logDirectory,
      scanned: events.length,
      events: selectedEvents,
    },
    null,
    2
  )}\n`
)

/** @param {readonly string[]} args */
function parseArgs(args) {
  /** @type {{
   * directory: string
   * errors: boolean
   * limit: number
   * path: string | undefined
   * requestId: string | undefined
   * service: string | undefined
   * }} */
  const parsedOptions = {
    directory: defaultLogDirectory,
    errors: false,
    limit: defaultLimit,
    path: undefined,
    requestId: undefined,
    service: undefined,
  }

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]

    if (arg === "--") {
      continue
    }

    if (arg === "--errors") {
      parsedOptions.errors = true
      continue
    }

    if (arg === "--help" || arg === "-h") {
      printHelp()
      process.exit(0)
    }

    if (arg === "--dir") {
      parsedOptions.directory = readRequiredValue(args, index, arg)
      index += 1
      continue
    }

    if (arg === "--limit") {
      parsedOptions.limit = parseLimit(readRequiredValue(args, index, arg))
      index += 1
      continue
    }

    if (arg === "--path") {
      parsedOptions.path = readRequiredValue(args, index, arg)
      index += 1
      continue
    }

    if (arg === "--request-id") {
      parsedOptions.requestId = readRequiredValue(args, index, arg)
      index += 1
      continue
    }

    if (arg === "--service") {
      parsedOptions.service = readRequiredValue(args, index, arg)
      index += 1
      continue
    }

    fail(`Unknown option: ${arg}`)
  }

  return parsedOptions
}

/**
 * @param {readonly string[]} args
 * @param {number} index
 * @param {string} flag
 */
function readRequiredValue(args, index, flag) {
  const value = args[index + 1]

  if (value === undefined || value.length === 0 || value.startsWith("--")) {
    fail(`Expected a value after ${flag}.`)
  }

  return value
}

/** @param {string} value */
function parseLimit(value) {
  const limit = Number.parseInt(value, 10)

  if (!Number.isSafeInteger(limit) || limit < 1) {
    fail("Expected --limit to be a positive integer.")
  }

  return limit
}

/** @param {string} directory */
async function readEvents(directory) {
  if (!existsSync(directory)) {
    return []
  }

  const entries = await readdir(directory, { withFileTypes: true })
  const files = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".jsonl"))
    .map((entry) => path.join(directory, entry.name))
    .sort()
  /** @type {Array<Record<string, unknown>>} */
  const collectedEvents = []

  for (const file of files) {
    const content = await readFile(file, "utf8")

    for (const line of content.split("\n")) {
      const trimmed = line.trim()

      if (!trimmed) {
        continue
      }

      try {
        /** @type {unknown} */
        const event = JSON.parse(trimmed)
        if (!isUnknownRecord(event)) {
          fail(`Expected ${file} to contain JSON objects.`)
        }
        collectedEvents.push(event)
      } catch (error) {
        fail(`Failed to parse ${file}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }

  return collectedEvents.sort(compareEventsByTimestamp)
}

/**
 * @param {Readonly<Record<string, unknown>>} left
 * @param {Readonly<Record<string, unknown>>} right
 */
function compareEventsByTimestamp(left, right) {
  const leftTimestamp = typeof left.timestamp === "string" ? Date.parse(left.timestamp) : 0
  const rightTimestamp = typeof right.timestamp === "string" ? Date.parse(right.timestamp) : 0

  return leftTimestamp - rightTimestamp
}

/** @param {Readonly<Record<string, unknown>>} event */
function isErrorEvent(event) {
  return [
    event.level === "error",
    isErrorStatus(event.status),
    Boolean(event.error),
    Boolean(event.apiErrorCode),
  ].some(Boolean)
}

/** @param {unknown} status */
function isErrorStatus(status) {
  if (typeof status !== "number") {
    return false
  }

  return status >= 400
}

function printHelp() {
  process.stdout.write(`Read local evlog NDJSON logs.

Usage:
  node scripts/read-evlog-logs.mjs [options]

Options:
  --errors                 Only include error-like events.
  --dir <path>             Log directory. Defaults to .evlog/logs.
  --limit <number>         Maximum events to print. Defaults to 100.
  --path <path>            Filter by request path.
  --request-id <id>        Filter by request id.
  --service <name>         Filter by service name.
  --help                   Show this help text.
`)
}

/** @param {string} message */
function fail(message) {
  process.stderr.write(`${message}\n`)
  process.exit(1)
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isUnknownRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
