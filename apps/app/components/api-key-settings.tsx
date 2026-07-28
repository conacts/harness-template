"use client"

import { useState, type SubmitEvent } from "react"
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  Pencil,
} from "lucide-react"
import { apiKeyConstraints } from "@repo/auth/organization-api-key-policy"

import { ApiKeyEditForm } from "./api-key-edit-form"
import { ApiKeyPermissionFields } from "./api-key-permission-fields"
import { composeApiKeyPermissionSet } from "../lib/api-key-permissions"
import {
  createOrganizationApiKey,
  revokeOrganizationApiKey,
  updateOrganizationApiKey,
  type ApiKeyListState,
  type OrganizationApiKey,
  type UpdateOrganizationApiKeyInput,
} from "../lib/api-keys"
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert"
import { Badge } from "@repo/ui/components/badge"
import { Button } from "@repo/ui/components/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card"
import { Checkbox } from "@repo/ui/components/checkbox"
import { Input } from "@repo/ui/components/input"
import { Label } from "@repo/ui/components/label"
import { NativeSelect, NativeSelectOption } from "@repo/ui/components/native-select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table"

type ApiKeySettingsProps = {
  readonly canCreate: boolean
  readonly canRevoke: boolean
  readonly canUpdate: boolean
  readonly initialState: ApiKeyListState
  readonly membershipRole: string
}

export function ApiKeySettings({
  canCreate,
  canRevoke,
  canUpdate,
  initialState,
  membershipRole,
}: ApiKeySettingsProps): React.JSX.Element {
  const [apiKeys, setApiKeys] = useState<readonly OrganizationApiKey[]>(
    initialState.status === "ready" ? initialState.apiKeys : []
  )
  const [name, setName] = useState("")
  const [configId, setConfigId] = useState<"org_live" | "org_test">("org_test")
  const [expiresIn, setExpiresIn] = useState(2_592_000)
  const [selectedPermissions, setSelectedPermissions] = useState<ReadonlySet<string>>(
    () => new Set(["organization:read"])
  )
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<{ message: string; success: boolean } | null>(null)
  const [oneTimeSecret, setOneTimeSecret] = useState<string | null>(null)
  const [secretAcknowledged, setSecretAcknowledged] = useState(false)
  const [editingKeyId, setEditingKeyId] = useState<string | null>(null)
  const editingKey = apiKeys.find((apiKey) => apiKey.id === editingKeyId) ?? null

  async function submitCreate(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    if (oneTimeSecret !== null && oneTimeSecret.length > 0) {
      setNotice({
        message: "Acknowledge and dismiss the current secret before creating another key.",
        success: false,
      })
      return
    }

    setPending(true)
    setNotice(null)

    try {
      const result = await createOrganizationApiKey({
        configId,
        expiresIn,
        name,
        permissions: composeApiKeyPermissionSet(selectedPermissions),
      })

      if (result.status !== "success") {
        setNotice({ message: result.message, success: false })
        return
      }

      const { key, ...metadata } = result.value
      setApiKeys((current) => [metadata, ...current])
      setName("")
      setOneTimeSecret(key)
      setSecretAcknowledged(false)
      setNotice({ message: result.message, success: true })
    } finally {
      setPending(false)
    }
  }

  async function copySecret() {
    if (oneTimeSecret === null || oneTimeSecret.length === 0) {
      return
    }

    try {
      await navigator.clipboard.writeText(oneTimeSecret)
      setSecretAcknowledged(true)
    } catch {
      setNotice({
        message:
          "Copy was blocked by the browser. Select the secret manually before dismissing it.",
        success: false,
      })
    }
  }

  async function revoke(keyId: string) {
    setPending(true)
    setNotice(null)

    try {
      const result = await revokeOrganizationApiKey(keyId)

      if (result.status !== "success") {
        setNotice({ message: result.message, success: false })
        return
      }

      setApiKeys((current) => current.map((key) => (key.id === keyId ? result.value : key)))
      if (editingKeyId === keyId) {
        setEditingKeyId(null)
      }
      setNotice({ message: result.message, success: true })
    } finally {
      setPending(false)
    }
  }

  async function update(keyId: string, input: UpdateOrganizationApiKeyInput): Promise<boolean> {
    setPending(true)
    setNotice(null)

    try {
      const result = await updateOrganizationApiKey(keyId, input)

      if (result.status !== "success") {
        setNotice({ message: result.message, success: false })
        return false
      }

      setApiKeys((current) => current.map((key) => (key.id === keyId ? result.value : key)))
      setNotice({ message: result.message, success: true })
      return true
    } finally {
      setPending(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound aria-hidden="true" /> Organization API keys
        </CardTitle>
        <CardDescription>
          Create and manage scoped credentials for the active organization. Secret values appear
          only once.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        {initialState.status !== "ready" ? (
          <Alert variant="destructive">
            <AlertCircle aria-hidden="true" />
            <AlertDescription>
              API key metadata could not be loaded. Refresh before making changes.
            </AlertDescription>
          </Alert>
        ) : null}

        {!canCreate && !canUpdate && !canRevoke ? (
          <Alert>
            <LockKeyhole aria-hidden="true" />
            <AlertDescription>
              Your {membershipRole} role can view API key metadata but cannot create, update, or
              revoke keys.
            </AlertDescription>
          </Alert>
        ) : null}

        {canCreate ? (
          <form
            aria-busy={pending}
            className="grid gap-4"
            onSubmit={(event) => {
              void submitCreate(event)
            }}
          >
            <div className="grid gap-4 md:grid-cols-3">
              <div className="grid gap-2 md:col-span-2">
                <Label htmlFor="api-key-name">Key name</Label>
                <Input
                  id="api-key-name"
                  maxLength={apiKeyConstraints.name.maximumLength}
                  onChange={(event) => {
                    setName(event.target.value)
                  }}
                  placeholder="CI workspace automation"
                  required
                  value={name}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="api-key-environment">Environment</Label>
                <NativeSelect
                  className="w-full"
                  id="api-key-environment"
                  onChange={(event) => {
                    updateConfigId(event.target.value, setConfigId)
                  }}
                  value={configId}
                >
                  <NativeSelectOption value="org_test">Test</NativeSelectOption>
                  <NativeSelectOption value="org_live">Live</NativeSelectOption>
                </NativeSelect>
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="api-key-expiry">Expires after</Label>
              <NativeSelect
                className="w-full md:w-64"
                id="api-key-expiry"
                onChange={(event) => {
                  setExpiresIn(Number(event.target.value))
                }}
                value={expiresIn}
              >
                <NativeSelectOption value={604_800}>7 days</NativeSelectOption>
                <NativeSelectOption value={2_592_000}>30 days</NativeSelectOption>
                <NativeSelectOption value={7_776_000}>90 days</NativeSelectOption>
              </NativeSelect>
            </div>
            <ApiKeyPermissionFields
              disabled={pending}
              idPrefix="permission"
              onChange={setSelectedPermissions}
              selected={selectedPermissions}
            />
            <div className="flex justify-end">
              <Button
                disabled={pending || oneTimeSecret !== null || initialState.status !== "ready"}
                type="submit"
              >
                {pending ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
                Create API key
              </Button>
            </div>
          </form>
        ) : null}

        {oneTimeSecret !== null && oneTimeSecret.length > 0 ? (
          <Alert>
            <KeyRound aria-hidden="true" />
            <AlertTitle>Copy this secret now</AlertTitle>
            <AlertDescription className="grid gap-3">
              <p>This value cannot be shown again after you dismiss it.</p>
              <code
                className="overflow-x-auto rounded-md bg-muted p-3 text-xs"
                data-testid="api-key-secret"
              >
                {oneTimeSecret}
              </code>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  onClick={() => {
                    void copySecret()
                  }}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  <Copy aria-hidden="true" /> Copy secret
                </Button>
                <div className="flex items-center gap-2">
                  <Checkbox
                    checked={secretAcknowledged}
                    id="api-key-secret-acknowledged"
                    onCheckedChange={(checked) => {
                      setSecretAcknowledged(checked === true)
                    }}
                  />
                  <Label htmlFor="api-key-secret-acknowledged">I have copied this secret</Label>
                </div>
                <Button
                  disabled={!secretAcknowledged}
                  onClick={() => {
                    setOneTimeSecret(null)
                  }}
                  size="sm"
                  type="button"
                >
                  Dismiss secret
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        ) : null}

        {notice ? (
          <Alert aria-live="polite" variant={notice.success ? "default" : "destructive"}>
            {notice.success ? (
              <CheckCircle2 aria-hidden="true" />
            ) : (
              <AlertCircle aria-hidden="true" />
            )}
            <AlertDescription>{notice.message}</AlertDescription>
          </Alert>
        ) : null}

        <div className="grid gap-3">
          <h3 className="text-sm font-medium">Issued keys</h3>
          {apiKeys.length === 0 ? (
            <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              No API keys exist for this organization.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Prefix</TableHead>
                  <TableHead>Environment</TableHead>
                  <TableHead>Expires</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {apiKeys.map((apiKey) => (
                  <TableRow key={apiKey.id}>
                    <TableCell>{apiKey.name ?? "Unnamed key"}</TableCell>
                    <TableCell>
                      <code>{apiKey.prefix ?? "—"}</code>
                    </TableCell>
                    <TableCell>{apiKey.configId === "org_live" ? "Live" : "Test"}</TableCell>
                    <TableCell>{formatDate(apiKey.expiresAt)}</TableCell>
                    <TableCell>
                      <KeyStatus apiKey={apiKey} />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          disabled={!canUpdate || pending}
                          onClick={() => {
                            setEditingKeyId(apiKey.id)
                            setNotice(null)
                          }}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          <Pencil aria-hidden="true" /> Edit
                        </Button>
                        <RevokeButton
                          apiKey={apiKey}
                          disabled={!canRevoke || pending}
                          onRevoke={() => {
                            void revoke(apiKey.id)
                          }}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {editingKey ? (
            <ApiKeyEditForm
              apiKey={editingKey}
              disabled={pending}
              key={editingKey.id}
              onCancel={() => {
                setEditingKeyId(null)
              }}
              onSave={(input) => update(editingKey.id, input)}
            />
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}

function RevokeButton({
  apiKey,
  disabled,
  onRevoke,
}: {
  readonly apiKey: OrganizationApiKey
  readonly disabled: boolean
  readonly onRevoke: () => void
}) {
  const [confirming, setConfirming] = useState(false)

  if (!apiKey.enabled || isExpired(apiKey)) {
    return <span className="text-muted-foreground">—</span>
  }

  if (!confirming) {
    return (
      <Button
        disabled={disabled}
        onClick={() => {
          setConfirming(true)
        }}
        size="sm"
        type="button"
        variant="destructive"
      >
        Revoke
      </Button>
    )
  }

  return (
    <fieldset className="flex items-center justify-end gap-2">
      <legend className="sr-only">
        Confirm revocation of {apiKey.name ?? "API key"}. This immediately disables the secret.
      </legend>
      <Button
        onClick={() => {
          setConfirming(false)
        }}
        size="sm"
        type="button"
        variant="outline"
      >
        Cancel
      </Button>
      <Button
        onClick={() => {
          setConfirming(false)
          onRevoke()
        }}
        size="sm"
        type="button"
        variant="destructive"
      >
        Revoke key
      </Button>
    </fieldset>
  )
}

function KeyStatus({ apiKey }: { readonly apiKey: OrganizationApiKey }) {
  if (!apiKey.enabled) {
    return <Badge variant="secondary">Revoked</Badge>
  }
  if (isExpired(apiKey)) {
    return <Badge variant="secondary">Expired</Badge>
  }
  return <Badge>Active</Badge>
}

function isExpired(apiKey: OrganizationApiKey) {
  return apiKey.expiresAt !== null && apiKey.expiresAt.length > 0
    ? Date.parse(apiKey.expiresAt) <= Date.now()
    : false
}

function formatDate(value: string | null) {
  if (value === null || value.length === 0) {
    return "Never"
  }
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(value)
  )
}

function updateConfigId(value: string, update: (configId: "org_live" | "org_test") => void): void {
  if (value === "org_live" || value === "org_test") {
    update(value)
  }
}
