import { VercelToolbar } from "@vercel/toolbar/next"

import { keys } from "@repo/feature-flags/keys"

export type ToolbarProps = {
  readonly nonce?: string
}

export function Toolbar({ nonce }: ToolbarProps): React.JSX.Element | null {
  const secret = keys().FLAGS_SECRET
  return secret !== undefined && secret.length > 0 ? <VercelToolbar nonce={nonce} /> : null
}
