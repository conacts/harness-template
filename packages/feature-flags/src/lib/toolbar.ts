import { withVercelToolbar } from "@vercel/toolbar/plugins/next"
import type { NextConfig } from "next"

import { keys } from "@repo/feature-flags/keys"

export function withToolbar(config: NextConfig): NextConfig {
  const secret = keys().FLAGS_SECRET
  return secret !== undefined && secret.length > 0 ? withVercelToolbar()(config) : config
}
