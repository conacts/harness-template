"use client"

import * as React from "react"
import {
  ThemeProvider as NextThemesProvider,
  type ThemeProviderProps as NextThemesProviderProps,
  useTheme,
} from "next-themes"

import { getAppThemePreferenceFromCookie } from "@/lib/theme"

type ThemeProviderProps = NextThemesProviderProps & {
  children: React.ReactNode
}

const AppNextThemesProvider = NextThemesProvider as React.ComponentType<
  NextThemesProviderProps & { children: React.ReactNode }
>

function ThemeProvider({ children, ...props }: ThemeProviderProps): React.JSX.Element {
  return (
    <AppNextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      {...props}
    >
      <ThemeCookieSync />
      {children}
    </AppNextThemesProvider>
  )
}

function ThemeCookieSync() {
  const { setTheme } = useTheme()

  React.useEffect(() => {
    const preference = getAppThemePreferenceFromCookie(document.cookie)

    setTheme(preference ?? "system")
  }, [setTheme])

  return null
}

export { ThemeProvider }
