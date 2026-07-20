"use client"

import Link from "next/link"
import type { ApplicationUserContext } from "@repo/auth"
import { ChevronsUpDown, LifeBuoy, Moon, Settings, Sun } from "lucide-react"
import { useTheme } from "next-themes"

import { setAppThemePreference } from "@/lib/theme"
import { getUserAvatarUrl, getUserInitials } from "@/lib/user-presentation"
import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/components/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu"
import { SidebarMenuButton } from "@repo/ui/components/sidebar"

export function SidebarUserMenu({
  user,
}: {
  readonly user: ApplicationUserContext
}): React.JSX.Element {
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
              src={user.image ?? getUserAvatarUrl(user.email)}
              alt=""
              referrerPolicy="no-referrer"
            />
            <AvatarFallback>{getUserInitials(user)}</AvatarFallback>
          </Avatar>
          <span className="min-w-0 truncate">{user.name || user.email}</span>
          <ChevronsUpDown className="ml-auto size-4" aria-hidden="true" />
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-64">
        <div className="grid gap-0.5 px-2 py-1.5">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </div>
        <DropdownMenuSeparator />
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
          <Link href="/settings">
            <Settings aria-hidden="true" />
            <span>Settings</span>
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
