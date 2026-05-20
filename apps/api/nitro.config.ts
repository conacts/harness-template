import { readFileSync } from "node:fs"

import { defineConfig } from "nitro"

type VercelConfig = {
  crons?: Array<{
    path: string
    schedule: string
  }>
}

const vercelConfig = JSON.parse(
  readFileSync(new URL("./vercel.json", import.meta.url), "utf8")
) as VercelConfig

export default defineConfig({
  modules: ["workflow/nitro"],
  routes: {
    "/**": "./src/server.ts",
  },
  vercel: {
    config: {
      crons: vercelConfig.crons,
    },
  },
})
