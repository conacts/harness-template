export function shouldUseSecureAuthCookies(baseUrl: string): boolean {
  return new URL(baseUrl).protocol === "https:"
}
