"use client"

import Link from "next/link"
import { ChevronsUpDown, LifeBuoy, Moon, Settings, Sun } from "lucide-react"
import { useTheme } from "next-themes"

import { currentUser, getUserAvatarUrl } from "@/lib/current-user"
import { setAppThemePreference } from "@/lib/theme"
import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/components/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu"
import { SidebarMenuButton } from "@repo/ui/components/sidebar"

export function SidebarUserMenu(): React.JSX.Element {
  const { resolvedTheme, setTheme } = useTheme()
  const isDarkMode = resolvedTheme === "dark"
  const nextTheme = isDarkMode ? "light" : "dark"
  const ThemeIcon = isDarkMode ? Moon : Sun

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton>
          <Avatar size="sm">
            <AvatarImage
              src={getUserAvatarUrl(currentUser.email)}
              alt=""
              referrerPolicy="no-referrer"
            />
            <AvatarFallback>{currentUser.initials}</AvatarFallback>
          </Avatar>
          <span>{currentUser.email}</span>
          <ChevronsUpDown className="ml-auto size-4" aria-hidden="true" />
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-64">
        <DropdownMenuItem asChild>
          <Link href="/">
            <LifeBuoy aria-hidden="true" />
            <span>Support</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            setAppThemePreference(nextTheme)
            setTheme(nextTheme)
          }}
        >
          <ThemeIcon aria-hidden="true" />
          <span>{isDarkMode ? "Dark mode" : "Light mode"}</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/">
            <Settings aria-hidden="true" />
            <span>Settings</span>
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
