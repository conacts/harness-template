"use client"

import Link from "next/link"
import type { ApplicationSessionContext } from "@repo/auth"
import { Bell, Boxes, Gauge, Sparkles } from "lucide-react"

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
  { active: true, href: "/", icon: Gauge, label: "Overview" },
  { active: false, href: "/", icon: Boxes, label: "Workspaces" },
  { active: false, href: "/", icon: Sparkles, label: "Agents" },
] as const

export function AppFrame({
  children,
  context,
}: {
  readonly children: React.ReactNode
  readonly context: ApplicationSessionContext & {
    readonly activeOrganization: NonNullable<ApplicationSessionContext["activeOrganization"]>
  }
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

                  return (
                    <SidebarMenuItem key={item.label}>
                      <SidebarMenuButton asChild isActive={item.active}>
                        <Link href={item.href} aria-current={item.active ? "page" : undefined}>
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
                  <BreadcrumbPage>Overview</BreadcrumbPage>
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
