"use client"

import Link from "next/link"
import type { ApplicationSessionContext } from "@repo/auth"
import { Bell, Boxes, Gauge, Settings, Sparkles } from "lucide-react"

import { AppCommandMenu } from "@/components/app-command-menu"
import { OrganizationSwitcher } from "@/components/organization-switcher"
import { SidebarUserMenu } from "@/components/sidebar-user-menu"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from "@repo/ui/components/breadcrumb"
import { Button } from "@repo/ui/components/button"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarSeparator,
  SidebarTrigger,
} from "@repo/ui/components/sidebar"

const navigation = [
  { href: "/", icon: Gauge, id: "overview", label: "Overview" },
  { href: "/", icon: Boxes, id: "workspaces", label: "Workspaces" },
  { href: "/", icon: Sparkles, id: "agents", label: "Agents" },
  { href: "/settings", icon: Settings, id: "settings", label: "Settings" },
] as const

export function AppFrame({
  activeNavigation = "overview",
  children,
  context,
  pageName = "Overview",
}: {
  readonly activeNavigation?: (typeof navigation)[number]["id"]
  readonly children: React.ReactNode
  readonly context: ApplicationSessionContext & {
    readonly activeOrganization: NonNullable<ApplicationSessionContext["activeOrganization"]>
  }
  readonly pageName?: string
}): React.JSX.Element {
  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader>
          <SidebarMenu className="py-1">
            <SidebarMenuItem>
              <OrganizationSwitcher
                activeOrganization={context.activeOrganization}
                organizations={context.organizations}
              />
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Application</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-1 py-1">
                {navigation.map((item) => {
                  const Icon = item.icon
                  const isActive = item.id === activeNavigation

                  return (
                    <SidebarMenuItem key={item.id}>
                      <SidebarMenuButton asChild isActive={isActive}>
                        <Link href={item.href} aria-current={isActive ? "page" : undefined}>
                          <Icon aria-hidden="true" />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter>
          <SidebarSeparator />
          <SidebarMenu className="py-1">
            <SidebarMenuItem>
              <SidebarUserMenu user={context.user} />
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-14 items-center justify-between gap-3 border-b bg-background px-4">
          <div className="flex min-w-0 items-center gap-2">
            <SidebarTrigger />
            <Breadcrumb>
              <BreadcrumbList>
                <BreadcrumbItem>
                  <BreadcrumbPage>{pageName}</BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </div>
          <div className="flex items-center gap-1.5">
            <AppCommandMenu />
            <Button variant="ghost" size="icon-sm" title="Notifications">
              <Bell className="size-4" aria-hidden="true" />
              <span className="sr-only">Notifications</span>
            </Button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 lg:px-8">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  )
}
