"use client"

import { useState, type SubmitEvent } from "react"
import { LoaderCircle } from "lucide-react"
import { apiKeyConstraints } from "@repo/auth/organization-api-key-policy"

import { ApiKeyPermissionFields } from "./api-key-permission-fields"
import {
  composeApiKeyPermissionSet,
  haveSameApiKeyPermissionSelection,
  readApiKeyPermissionSelection,
} from "../lib/api-key-permissions"
import type { OrganizationApiKey, UpdateOrganizationApiKeyInput } from "../lib/api-keys"
import { Button } from "@repo/ui/components/button"
import { Input } from "@repo/ui/components/input"
import { Label } from "@repo/ui/components/label"
import { NativeSelect, NativeSelectOption } from "@repo/ui/components/native-select"

export function ApiKeyEditForm({
  apiKey,
  disabled,
  onCancel,
  onSave,
}: {
  readonly apiKey: OrganizationApiKey
  readonly disabled: boolean
  readonly onCancel: () => void
  readonly onSave: (input: UpdateOrganizationApiKeyInput) => Promise<boolean>
}): React.JSX.Element {
  const [name, setName] = useState(apiKey.name ?? "")
  const [expiry, setExpiry] = useState("")
  const [initialPermissions] = useState(() => readApiKeyPermissionSelection(apiKey.permissions))
  const [selectedPermissions, setSelectedPermissions] = useState(initialPermissions)
  const normalizedName = name.trim()
  const nameDirty = normalizedName !== (apiKey.name ?? "")
  const permissionsDirty = !haveSameApiKeyPermissionSelection(
    initialPermissions,
    selectedPermissions
  )
  const expiresIn = readExpirySeconds(expiry)
  const expiryDirty = expiresIn !== undefined
  const dirty = nameDirty || permissionsDirty || expiryDirty
  const nameValid = !nameDirty || normalizedName.length >= apiKeyConstraints.name.minimumLength
  const permissionsValid = !permissionsDirty || selectedPermissions.size > 0

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    const updated = await onSave({
      ...(expiryDirty ? { expiresIn } : {}),
      ...(nameDirty ? { name: normalizedName } : {}),
      ...(permissionsDirty ? { permissions: composeApiKeyPermissionSet(selectedPermissions) } : {}),
    })

    if (updated) {
      onCancel()
    }
  }

  return (
    <form
      aria-busy={disabled}
      aria-label={`Edit ${apiKey.name ?? "API key"}`}
      className="grid gap-4 rounded-lg border bg-muted/30 p-4"
      onSubmit={(event) => {
        void submit(event)
      }}
    >
      <div>
        <h4 className="font-medium">Edit {apiKey.name ?? "API key"}</h4>
        <p className="mt-1 text-sm text-muted-foreground">
          Only changed settings are submitted. Updating permissions never reveals or replaces the
          secret.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`api-key-edit-name-${apiKey.id}`}>Updated key name</Label>
          <Input
            disabled={disabled}
            id={`api-key-edit-name-${apiKey.id}`}
            maxLength={apiKeyConstraints.name.maximumLength}
            onChange={(event) => {
              setName(event.target.value)
            }}
            value={name}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`api-key-edit-expiry-${apiKey.id}`}>Renew expiry</Label>
          <NativeSelect
            className="w-full"
            disabled={disabled}
            id={`api-key-edit-expiry-${apiKey.id}`}
            onChange={(event) => {
              setExpiry(event.target.value)
            }}
            value={expiry}
          >
            <NativeSelectOption value="">Keep current expiry</NativeSelectOption>
            <NativeSelectOption value="604800">7 days from now</NativeSelectOption>
            <NativeSelectOption value="2592000">30 days from now</NativeSelectOption>
            <NativeSelectOption value="7776000">90 days from now</NativeSelectOption>
          </NativeSelect>
        </div>
      </div>
      <ApiKeyPermissionFields
        disabled={disabled}
        idPrefix={`api-key-edit-permission-${apiKey.id}`}
        onChange={setSelectedPermissions}
        selected={selectedPermissions}
      />
      <div className="flex justify-end gap-2">
        <Button disabled={disabled} onClick={onCancel} type="button" variant="outline">
          Cancel
        </Button>
        <Button disabled={disabled || !dirty || !nameValid || !permissionsValid} type="submit">
          {disabled ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
          Save key changes
        </Button>
      </div>
    </form>
  )
}

function readExpirySeconds(value: string): number | undefined {
  switch (value) {
    case "604800":
      return 604_800
    case "2592000":
      return 2_592_000
    case "7776000":
      return 7_776_000
    default:
      return undefined
  }
}
