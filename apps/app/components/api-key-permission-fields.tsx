import {
  organizationApiKeySelectableGrants,
  type OrganizationApiKeySelectableGrant,
} from "@repo/auth/organization-api-key-policy"

import { Checkbox } from "@repo/ui/components/checkbox"
import { Label } from "@repo/ui/components/label"

const permissionLabels = {
  "member:read": "Read members",
  "organization:read": "Read organization",
  "workspace:create": "Create workspaces",
  "workspace:delete": "Delete workspaces",
  "workspace:read": "Read workspaces",
  "workspace:update": "Update workspaces",
} as const

export function ApiKeyPermissionFields({
  disabled = false,
  idPrefix,
  onChange,
  selected,
}: {
  readonly disabled?: boolean
  readonly idPrefix: string
  readonly onChange: (permissions: ReadonlySet<string>) => void
  readonly selected: ReadonlySet<string>
}): React.JSX.Element {
  return (
    <fieldset className="grid gap-3 rounded-lg border p-3" disabled={disabled}>
      <legend className="px-1 text-sm font-medium">Permissions</legend>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {organizationApiKeySelectableGrants.map((permission) => {
          const id = `${permission.resource}:${permission.action}`
          const inputId = `${idPrefix}-${id}`

          return (
            <div className="flex items-center gap-2" key={id}>
              <Checkbox
                checked={selected.has(id)}
                id={inputId}
                onCheckedChange={(checked) => {
                  onChange(togglePermission(selected, id, checked === true))
                }}
              />
              <Label htmlFor={inputId}>{permissionLabels[grantSelectionId(permission)]}</Label>
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}

function grantSelectionId(
  permission: OrganizationApiKeySelectableGrant
): keyof typeof permissionLabels {
  switch (permission.resource) {
    case "member":
      return "member:read"
    case "organization":
      return "organization:read"
    case "workspace":
      return `workspace:${permission.action}`
  }
}

function togglePermission(current: ReadonlySet<string>, id: string, checked: boolean) {
  const next = new Set(current)
  if (checked) {
    next.add(id)
  } else {
    next.delete(id)
  }
  return next
}
