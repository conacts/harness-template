import assert from "node:assert/strict"
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"

import { stageStandaloneStaticAssets } from "./self-hosted-static-assets.mjs"

void test("stageStandaloneStaticAssets mirrors generated assets into standalone output", async (t) => {
  const fixtureRoot = await mkdtemp(join(tmpdir(), "harness-self-hosted-static-"))
  const appDirectory = join(fixtureRoot, "apps", "app")
  const sourceDirectory = join(appDirectory, ".next", "static")
  const destinationDirectory = join(
    appDirectory,
    ".next",
    "standalone",
    "apps",
    "app",
    ".next",
    "static"
  )

  t.after(async () => {
    await rm(fixtureRoot, { force: true, recursive: true })
  })

  await mkdir(join(sourceDirectory, "css"), { recursive: true })
  await mkdir(destinationDirectory, { recursive: true })
  await writeFile(join(sourceDirectory, "css", "app.css"), "body {}")
  await writeFile(join(destinationDirectory, "stale.js"), "stale")

  const publicPath = await stageStandaloneStaticAssets(appDirectory, "apps/app")

  assert.equal(publicPath, "/_next/static/css/app.css")
  assert.equal(await readFile(join(destinationDirectory, "css", "app.css"), "utf8"), "body {}")
  await assert.rejects(readFile(join(destinationDirectory, "stale.js"), "utf8"), {
    code: "ENOENT",
  })
})

void test("stageStandaloneStaticAssets rejects an empty static output", async (t) => {
  const fixtureRoot = await mkdtemp(join(tmpdir(), "harness-self-hosted-static-empty-"))
  const appDirectory = join(fixtureRoot, "apps", "web")

  t.after(async () => {
    await rm(fixtureRoot, { force: true, recursive: true })
  })

  await mkdir(join(appDirectory, ".next", "static"), { recursive: true })

  await assert.rejects(
    stageStandaloneStaticAssets(appDirectory, "apps/web"),
    /contains no generated static assets\./u
  )
})
