"use client"

import * as React from "react"
import type { ApplicationOrganizationContext } from "@repo/auth"
import { ChevronsUpDown } from "lucide-react"
import { useRouter } from "next/navigation"

import { setActiveOrganization } from "@/lib/organization-switch"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu"
import { Button } from "@repo/ui/components/button"
import { SidebarMenuButton } from "@repo/ui/components/sidebar"

export function OrganizationSwitcher({
  activeOrganization,
  organizations,
  triggerVariant = "sidebar",
}: {
  readonly activeOrganization: ApplicationOrganizationContext | null
  readonly organizations: readonly ApplicationOrganizationContext[]
  readonly triggerVariant?: "sidebar" | "standalone"
}): React.JSX.Element {
  const router = useRouter()
  const [error, setError] = React.useState<string | null>(null)
  const [isPending, startTransition] = React.useTransition()
  const triggerContent = (
    <>
      <span className="truncate text-[0.9375rem] font-medium">
        {isPending
          ? "Switching organization…"
          : (activeOrganization?.name ?? "Choose an organization")}
      </span>
      <ChevronsUpDown className="ml-auto size-4" aria-hidden="true" />
    </>
  )

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {triggerVariant === "standalone" ? (
          <Button variant="outline" className="w-full justify-between">
            {triggerContent}
          </Button>
        ) : (
          <SidebarMenuButton>{triggerContent}</SidebarMenuButton>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel>Organizations</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={activeOrganization?.id ?? ""}
          onValueChange={(organizationId: string) => {
            if (!organizations.some((organization) => organization.id === organizationId)) {
              return
            }

            setError(null)
            startTransition(async () => {
              try {
                await setActiveOrganization(organizationId)
                router.refresh()
              } catch {
                setError("Organization could not be changed. Try again.")
              }
            })
          }}
        >
          {organizations.map((organization) => (
            <DropdownMenuRadioItem key={organization.id} value={organization.id}>
              {organization.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {error !== null && error.length > 0 ? (
          <p className="px-2 py-1.5 text-xs text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
