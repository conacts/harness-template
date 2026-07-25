import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import { fileURLToPath } from "node:url"

const dockerignorePath = fileURLToPath(new URL("../.dockerignore", import.meta.url))

void test("root Docker contexts exclude disposable experiments", async () => {
  const patterns = (await readFile(dockerignorePath, "utf8"))
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"))

  assert.ok(patterns.includes(".experiments"))
})
