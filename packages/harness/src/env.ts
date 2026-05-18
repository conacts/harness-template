export type EnvRecord = Record<string, string>

const SECRET_KEY_PATTERN =
  /(SECRET|TOKEN|PASSWORD|PRIVATE|KEY|DATABASE_URL|POSTGRES_URL)/i

export function parseEnvFile(content: string): EnvRecord {
  const env: EnvRecord = {}

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()

    if (!line || line.startsWith("#")) {
      continue
    }

    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/)

    if (!match) {
      continue
    }

    const [, key, rawValue] = match
    if (!key || rawValue === undefined) {
      continue
    }

    env[key] = unquoteEnvValue(rawValue.trim())
  }

  return env
}

export function stringifyEnvFile(env: EnvRecord): string {
  return `${Object.entries(env)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${quoteEnvValue(value)}`)
    .join("\n")}\n`
}

export function mergeEnvRecords(...records: EnvRecord[]): EnvRecord {
  const merged: EnvRecord = {}

  for (const record of records) {
    for (const [key, value] of Object.entries(record)) {
      if (value !== "") {
        merged[key] = value
      }
    }
  }

  return merged
}

export function redactEnvRecord(env: EnvRecord): EnvRecord {
  return Object.fromEntries(
    Object.entries(env).map(([key, value]) => [
      key,
      SECRET_KEY_PATTERN.test(key) ? "redacted" : redactUrl(value),
    ])
  )
}

export function redactUrl(value: string): string {
  try {
    const url = new URL(value)

    if (url.password) {
      url.password = "redacted"
    }

    if (url.username && SECRET_KEY_PATTERN.test(url.username)) {
      url.username = "redacted"
    }

    return url.toString()
  } catch {
    return value
  }
}

function unquoteEnvValue(value: string): string {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1)
  }

  return value
}

function quoteEnvValue(value: string): string {
  if (/^[A-Za-z0-9_./:@-]+$/.test(value)) {
    return value
  }

  return JSON.stringify(value)
}
