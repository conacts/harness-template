import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"

const packageDirectory = fileURLToPath(new URL("..", import.meta.url))
const repositoryRoot = fileURLToPath(new URL("../../..", import.meta.url))
const tsxCliPath = fileURLToPath(import.meta.resolve("tsx/cli"))

/**
 * @typedef {{
 *   createChatService: "function",
 *   createMemoryChatRepository: "function",
 *   ownerValidatorInRoot: false
 * }} ChatImportProbe
 */

execFileSync("pnpm", ["exec", "turbo", "build", "--filter=@repo/chat"], {
  cwd: repositoryRoot,
  stdio: "inherit",
})

const probeSource = `
  void (async () => {
    const root = await import("@repo/chat")
    const testing = await import("@repo/chat/testing")

    process.stdout.write(JSON.stringify({
      createChatService: typeof root.createChatService,
      createMemoryChatRepository: typeof testing.createMemoryChatRepository,
      ownerValidatorInRoot: "createOwnerPackageChatLinkedResourceValidator" in root,
    }))
  })()
`
const probeEnvironment = {
  AI_MODE: "malformed-unrelated-mode",
  BLOB_READ_WRITE_TOKEN: "malformed-unrelated-token",
}

const sourceProbe = runProbe(process.execPath, [tsxCliPath, "--eval", probeSource])
const productionProbe = runProbe(process.execPath, [
  "--conditions=production",
  "--input-type=module",
  "--eval",
  probeSource,
])

for (const [mode, probe] of [
  ["source", sourceProbe],
  ["production", productionProbe],
]) {
  if (
    probe.createChatService !== "function" ||
    probe.createMemoryChatRepository !== "function" ||
    probe.ownerValidatorInRoot !== false
  ) {
    throw new Error(`Unexpected Chat ${mode} import-boundary result: ${JSON.stringify(probe)}`)
  }
}

process.stdout.write(
  `${JSON.stringify({
    modes: ["source", "production"],
    ok: true,
    packageDirectory,
    providerEnvironment: "absent-or-malformed",
  })}\n`
)

/**
 * @param {string} command
 * @param {string[]} args
 * @returns {ChatImportProbe}
 */
function runProbe(command, args) {
  const output = execFileSync(command, args, {
    cwd: packageDirectory,
    encoding: "utf8",
    env: probeEnvironment,
    stdio: ["ignore", "pipe", "pipe"],
  })
  /** @type {unknown} */
  const parsed = JSON.parse(output)

  if (
    !isUnknownRecord(parsed) ||
    parsed.createChatService !== "function" ||
    parsed.createMemoryChatRepository !== "function" ||
    parsed.ownerValidatorInRoot !== false
  ) {
    throw new Error("Expected the Chat import-boundary probe to return the validated result.")
  }

  return {
    createChatService: parsed.createChatService,
    createMemoryChatRepository: parsed.createMemoryChatRepository,
    ownerValidatorInRoot: parsed.ownerValidatorInRoot,
  }
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isUnknownRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
