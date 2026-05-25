"use client"

import * as React from "react"
import { ChevronsUpDown } from "lucide-react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu"
import { SidebarMenuButton } from "@repo/ui/components/sidebar"

const organizations = ["Acme Operations", "Personal Sandbox", "Internal Review"] as const

export function OrganizationSwitcher(): React.JSX.Element {
  const [currentOrganization, setCurrentOrganization] = React.useState<
    (typeof organizations)[number]
  >(organizations[0])

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton>
          <span className="truncate text-[0.9375rem] font-medium">{currentOrganization}</span>
          <ChevronsUpDown className="ml-auto size-4" aria-hidden="true" />
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel>Organizations</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={currentOrganization}
          onValueChange={(organization) => {
            const nextOrganization = organizations.find((item) => item === organization)

            if (nextOrganization) {
              setCurrentOrganization(nextOrganization)
            }
          }}
        >
          {organizations.map((organization) => (
            <DropdownMenuRadioItem key={organization} value={organization}>
              {organization}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
