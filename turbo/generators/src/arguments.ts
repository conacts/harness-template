export function splitNamedArgumentList(value: string): string[] {
  return value
    .split(/,\s*(?=[A-Za-z][A-Za-z0-9_-]*=)/)
    .map((segment) => segment.trim())
    .filter(Boolean)
}
