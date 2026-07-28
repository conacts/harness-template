import path from "node:path"

const generatedDirectoryNames = new Set([
  ".cache",
  ".next",
  ".output",
  ".react-email",
  ".turbo",
  "build",
  "coverage",
  "dist",
  "node_modules",
  "out",
])

const forbiddenDirectoryNames = new Set([
  ".evlog",
  ".experiments",
  ".git",
  ".harness",
  ".idea",
  ".repos",
  ".vercel",
  ".vscode",
])

const forbiddenFileNames = new Set([
  ".ds_store",
  ".netrc",
  ".npmrc",
  ".pypirc",
  "auth.json",
  "client-secret.json",
  "cookies",
  "cookies.json",
  "credentials.json",
  "id_ed25519",
  "id_rsa",
  "secret.json",
  "secrets.json",
  "service-account.json",
  "storage-state.json",
])

const forbiddenFileSuffixes = [
  ".bak",
  ".db",
  ".dump",
  ".jks",
  ".kdbx",
  ".key",
  ".keystore",
  ".p12",
  ".pem",
  ".pfx",
  ".sqlite",
  ".sqlite3",
  ".swo",
  ".swp",
] as const

const windowsReservedPathSegment = /^(?:aux|con|nul|prn|com[1-9]|lpt[1-9])(?:\..*)?$/i
const windowsInvalidPathCharacters = new Set(["<", ">", ":", '"', "|", "?", "*"])

export interface RegistryInstallTargetSafetyOptions {
  readonly allowPackProvenance?: boolean
}

export function normalizeRegistryRelativePath(value: string): string {
  return value.replaceAll("\\", "/").replace(/^\.\/+/, "")
}

export function isSafeRegistryRelativePath(value: string): boolean {
  if (
    value.length === 0 ||
    value.includes("\\") ||
    value.includes("\0") ||
    value.startsWith("/") ||
    value.startsWith("//") ||
    /^[A-Za-z]:/.test(value) ||
    path.posix.normalize(value) !== value
  ) {
    return false
  }

  return value
    .split("/")
    .every(
      (segment) =>
        segment.length > 0 &&
        segment !== "." &&
        segment !== ".." &&
        !segment.endsWith(".") &&
        !segment.endsWith(" ") &&
        !hasWindowsInvalidPathCharacter(segment) &&
        !windowsReservedPathSegment.test(segment)
    )
}

export function isForbiddenRegistryImportSpecifier(value: string): boolean {
  return value.startsWith("file:") || path.posix.isAbsolute(value) || path.win32.isAbsolute(value)
}

export function isRegistryPackProvenanceTarget(value: string): boolean {
  return /^\.harness\/registry\/pack-[a-z0-9]+(?:-[a-z0-9]+)*\.source\.json$/.test(value)
}

export function isForbiddenRegistrySourcePath(value: string): boolean {
  if (!isSafeRegistryRelativePath(value)) {
    return true
  }

  const lower = value.toLowerCase()

  return (
    isForbiddenMaterialPath(value, false) ||
    lower === "registry.json" ||
    lower.endsWith("/registry.json")
  )
}

export function isGeneratedRegistrySourcePath(value: string): boolean {
  return value
    .toLowerCase()
    .split("/")
    .some((segment) => generatedDirectoryNames.has(segment))
}

export function isForbiddenRegistryInstallTarget(
  value: string,
  options: RegistryInstallTargetSafetyOptions = {}
): boolean {
  if (!isSafeRegistryRelativePath(value)) {
    return true
  }

  if (options.allowPackProvenance === true && isRegistryPackProvenanceTarget(value)) {
    return false
  }

  const lower = value.toLowerCase()

  return (
    lower.startsWith("apps/") ||
    lower.startsWith("scripts/") ||
    lower.startsWith(".codex/") ||
    isForbiddenMaterialPath(value, false)
  )
}

function isForbiddenMaterialPath(value: string, allowHarnessDirectory: boolean): boolean {
  const segments = value.toLowerCase().split("/")
  const baseName = segments.at(-1) ?? ""

  return (
    segments.some(
      (segment) =>
        generatedDirectoryNames.has(segment) ||
        (forbiddenDirectoryNames.has(segment) && !(allowHarnessDirectory && segment === ".harness"))
    ) ||
    baseName === ".env" ||
    baseName.startsWith(".env.") ||
    baseName.endsWith("~") ||
    forbiddenFileNames.has(baseName) ||
    forbiddenFileSuffixes.some((suffix) => baseName.endsWith(suffix))
  )
}

function hasWindowsInvalidPathCharacter(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index]

    if (
      character !== undefined &&
      (character.charCodeAt(0) <= 31 || windowsInvalidPathCharacters.has(character))
    ) {
      return true
    }
  }

  return false
}
