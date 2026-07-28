import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"

import ncc from "@vercel/ncc"
import { z } from "zod"

const projectRoot = process.cwd()
const outputRoot = resolve(projectRoot, ".vercel/output")
const vercelConfigSchema = z
  .object({
    functions: z
      .record(
        z.string(),
        z
          .object({
            experimentalTriggers: z.array(z.unknown()).optional(),
          })
          .loose()
      )
      .optional(),
  })
  .loose()

if (process.env.VERCEL !== "1") {
  process.exit(0)
}

const vercelConfig = vercelConfigSchema.parse(
  JSON.parse(await readFile(resolve(projectRoot, "vercel.json"), "utf8"))
)
const consumers = Object.entries(vercelConfig.functions ?? {})
  .filter(([, config]) => Array.isArray(config.experimentalTriggers))
  .map(([entry, config]) => ({
    entry,
    outputPath: `functions/${entry.replace(/\.[cm]?tsx?$/, "")}.func`,
    triggers: config.experimentalTriggers,
  }))

for (const consumer of consumers) {
  const outputDir = resolve(outputRoot, consumer.outputPath)
  await rm(outputDir, { recursive: true, force: true })
  await mkdir(outputDir, { recursive: true })

  const { assets, code, map } = await ncc(resolve(projectRoot, consumer.entry), {
    cache: false,
    minify: false,
    quiet: true,
    sourceMap: false,
    sourceMapRegister: false,
    target: "es2024",
  })

  await writeFile(resolve(outputDir, "index.js"), code)
  if (map !== undefined && map.length > 0) {
    await writeFile(resolve(outputDir, "index.js.map"), map)
  }

  for (const [name, asset] of Object.entries(assets)) {
    const assetPath = resolve(outputDir, name)
    await mkdir(resolve(assetPath, ".."), { recursive: true })
    await writeFile(assetPath, asset.source, {
      mode: asset.permissions,
    })
  }

  await writeFile(
    resolve(outputDir, "package.json"),
    JSON.stringify({ type: "module" }, null, 2) + "\n"
  )
  await writeFile(
    resolve(outputDir, ".vc-config.json"),
    JSON.stringify(
      {
        architecture: "arm64",
        experimentalTriggers: consumer.triggers,
        handler: "index.js",
        launcherType: "Nodejs",
        runtime: "nodejs22.x",
        shouldAddHelpers: true,
      },
      null,
      2
    ) + "\n"
  )
}
