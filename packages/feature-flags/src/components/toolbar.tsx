import { VercelToolbar } from "@vercel/toolbar/next"

import { keys } from "@repo/feature-flags/keys"

export function Toolbar() {
  return keys().FLAGS_SECRET ? <VercelToolbar /> : null
}
