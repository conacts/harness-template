import { withVercelToolbar } from "@vercel/toolbar/plugins/next"
import type { NextConfig } from "next"

import { keys } from "@repo/feature-flags/keys"

export function withToolbar(config: NextConfig): NextConfig {
  return keys().FLAGS_SECRET ? withVercelToolbar()(config) : config
}
