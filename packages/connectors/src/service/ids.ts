export function createConnectorConnectionId(): string {
  return `conn_${crypto.randomUUID()}`
}

export function createConnectorSyncJobId(): string {
  return `connsync_${crypto.randomUUID()}`
}

export function createConnectorSyncCursorId(): string {
  return `conncursor_${crypto.randomUUID()}`
}

export function createConnectorExternalResourceId(): string {
  return `connres_${crypto.randomUUID()}`
}

export function createConnectorExternalArtifactId(): string {
  return `connart_${crypto.randomUUID()}`
}
