export const appThemeCookieName = "harness_app_theme"

const appThemeCookieMaxAge = 60 * 60 * 24 * 365

const appThemePreferences = ["light", "dark"] as const

export type AppThemePreference = (typeof appThemePreferences)[number]

export function isAppThemePreference(
  value: string | null | undefined
): value is AppThemePreference {
  return appThemePreferences.some((preference) => preference === value)
}

export function getAppThemePreferenceFromCookie(cookie: string) {
  const preference = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${appThemeCookieName}=`))
    ?.split("=")[1]

  if (preference === undefined || preference.length === 0) {
    return null
  }

  const decodedPreference = decodeURIComponent(preference)

  return isAppThemePreference(decodedPreference) ? decodedPreference : null
}

export function setAppThemePreference(preference: AppThemePreference) {
  document.cookie = [
    `${appThemeCookieName}=${encodeURIComponent(preference)}`,
    "Path=/",
    `Max-Age=${appThemeCookieMaxAge}`,
    "SameSite=Lax",
  ].join("; ")
}
