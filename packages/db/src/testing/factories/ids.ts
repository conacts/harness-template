let factorySequence = 0

export function nextFactoryId(prefix: string): string {
  factorySequence += 1

  return `${prefix}-${String(factorySequence).padStart(4, "0")}`
}

export function resetFactorySequence(): void {
  factorySequence = 0
}
