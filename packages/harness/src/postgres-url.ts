const LOCAL_POSTGRES_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "host.docker.internal"])

export function isLocalPostgresHost(hostname: string): boolean {
  return LOCAL_POSTGRES_HOSTS.has(normalizePostgresHost(hostname))
}

function normalizePostgresHost(hostname: string): string {
  if (hostname.startsWith("[") && hostname.endsWith("]")) {
    return hostname.slice(1, -1)
  }

  return hostname
}
