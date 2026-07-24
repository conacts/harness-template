import { VercelToolbar } from "@vercel/toolbar/next"

import { keys } from "@repo/feature-flags/keys"

export type ToolbarProps = {
  readonly nonce?: string
}

export function Toolbar({ nonce }: ToolbarProps): React.JSX.Element | null {
  return keys().FLAGS_SECRET ? <VercelToolbar nonce={nonce} /> : null
}
