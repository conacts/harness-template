let factorySequence = 0

export function nextFactoryId(prefix: string): string {
  factorySequence += 1

  return `${prefix}_${String(factorySequence).padStart(4, "0")}`
}

export function resetFactorySequence(): void {
  factorySequence = 0
}

export function slugFromFactoryId(id: string): string {
  return id.replaceAll("_", "-")
}
