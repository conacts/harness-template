import crypto from "node:crypto"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

const PRIVATE_DIRECTORY_MODE = 0o700
const PRIVATE_FILE_MODE = 0o600

export type PrivatePathPermissionOptions = {
  readonly applyWindowsAcl?: (filePath: string) => void
  readonly platform?: NodeJS.Platform
}

export function makePrivateDirectorySync(dirPath: string, secureRootDirectory?: string): void {
  assertSecureDirectoryPathSync(dirPath, secureRootDirectory)

  fs.mkdirSync(dirPath, {
    mode: PRIVATE_DIRECTORY_MODE,
    recursive: true,
  })

  assertSecureDirectoryPathSync(dirPath, secureRootDirectory)
  const stats = fs.lstatSync(dirPath)

  if (!stats.isDirectory() || stats.isSymbolicLink()) {
    throw new Error(`Private harness path is not a directory: ${dirPath}`)
  }

  securePrivatePathPermissionsSync(dirPath, PRIVATE_DIRECTORY_MODE)
}

export function preparePrivateParentDirectorySync(
  filePath: string,
  secureParentDirectory = true,
  secureRootDirectory?: string
): void {
  const parentDirectory = path.dirname(filePath)

  if (secureParentDirectory) {
    makePrivateDirectorySync(parentDirectory, secureRootDirectory)
    return
  }

  assertSecureDirectoryPathSync(parentDirectory, secureRootDirectory)
  const stats = fs.lstatSync(parentDirectory)

  if (!stats.isDirectory() || stats.isSymbolicLink()) {
    throw new Error(`Private file parent is not a directory: ${parentDirectory}`)
  }
}

export function readOrCreatePrivateTextSync(
  filePath: string,
  createContents: () => string,
  secureParentDirectory = true,
  secureRootDirectory?: string
): string {
  preparePrivateParentDirectorySync(filePath, secureParentDirectory, secureRootDirectory)

  if (fs.existsSync(filePath)) {
    repairPrivateFileSync(filePath)
    return fs.readFileSync(filePath, "utf8")
  }

  const temporaryPath = createPrivateTemporaryPath(filePath)

  try {
    writePrivateTemporaryFileSync(temporaryPath, createContents())

    try {
      fs.linkSync(temporaryPath, filePath)
    } catch (cause) {
      if (readErrorCode(cause) !== "EEXIST") {
        throw cause
      }
    }
  } finally {
    removePrivateTemporaryFileSync(temporaryPath)
  }

  repairPrivateFileSync(filePath)
  return fs.readFileSync(filePath, "utf8")
}

export function removePrivateFileSync(filePath: string, secureRootDirectory?: string): void {
  assertSecureDirectoryPathSync(path.dirname(filePath), secureRootDirectory)

  let stats: fs.Stats

  try {
    stats = fs.lstatSync(filePath)
  } catch (cause) {
    if (readErrorCode(cause) === "ENOENT") {
      return
    }

    throw cause
  }

  if (!stats.isFile() || stats.isSymbolicLink()) {
    throw new Error(`Private harness path is not a regular file: ${filePath}`)
  }

  fs.unlinkSync(filePath)
}

export function repairPrivateFileSync(
  filePath: string,
  options: PrivatePathPermissionOptions = {}
): void {
  const stats = fs.lstatSync(filePath)

  if (!stats.isFile() || stats.isSymbolicLink()) {
    throw new Error(`Private harness path is not a regular file: ${filePath}`)
  }

  securePrivatePathPermissionsSync(filePath, PRIVATE_FILE_MODE, options)
}

export function writePrivateFileAtomicSync(
  filePath: string,
  contents: string | Buffer,
  secureParentDirectory = true,
  secureRootDirectory?: string
): void {
  const temporaryPath = createPrivateTemporaryPath(filePath)

  preparePrivateParentDirectorySync(filePath, secureParentDirectory, secureRootDirectory)

  try {
    writePrivateTemporaryFileSync(temporaryPath, contents)
    fs.renameSync(temporaryPath, filePath)
    repairPrivateFileSync(filePath)
  } finally {
    removePrivateTemporaryFileSync(temporaryPath)
  }
}

function assertSecureDirectoryPathSync(dirPath: string, secureRootDirectory?: string): void {
  if (secureRootDirectory === undefined) {
    return
  }

  const rootDirectory = path.resolve(secureRootDirectory)
  const targetDirectory = path.resolve(dirPath)
  const relativeTarget = path.relative(rootDirectory, targetDirectory)

  if (
    relativeTarget === ".." ||
    relativeTarget.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativeTarget)
  ) {
    throw new Error(
      `Private harness path escapes its secure root: ${targetDirectory} (root: ${rootDirectory})`
    )
  }

  const pathComponents =
    relativeTarget.length === 0 ? [] : relativeTarget.split(path.sep).filter(Boolean)
  let currentDirectory = rootDirectory

  assertExistingDirectoryComponentSync(currentDirectory)

  for (const component of pathComponents) {
    currentDirectory = path.join(currentDirectory, component)

    try {
      assertExistingDirectoryComponentSync(currentDirectory)
    } catch (cause) {
      if (readErrorCode(cause) === "ENOENT") {
        return
      }

      throw cause
    }
  }
}

function assertExistingDirectoryComponentSync(dirPath: string): void {
  const stats = fs.lstatSync(dirPath)

  if (stats.isSymbolicLink()) {
    throw new Error(`Private harness directory path must not contain a symlink: ${dirPath}`)
  }

  if (!stats.isDirectory()) {
    throw new Error(`Private harness directory path component is not a directory: ${dirPath}`)
  }
}

function createPrivateTemporaryPath(filePath: string): string {
  const nonce = crypto.randomBytes(12).toString("hex")
  return path.join(
    path.dirname(filePath),
    `.${path.basename(filePath)}.${process.pid}.${nonce}.tmp`
  )
}

function securePrivatePathPermissionsSync(
  filePath: string,
  mode: number,
  options: PrivatePathPermissionOptions = {}
): void {
  if ((options.platform ?? process.platform) === "win32") {
    ;(options.applyWindowsAcl ?? applyWindowsPrivatePathAclSync)(filePath)
    return
  }

  fs.chmodSync(filePath, mode)
}

function applyWindowsPrivatePathAclSync(filePath: string): void {
  try {
    execFileSync(
      "powershell.exe",
      [
        "-NoLogo",
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        WINDOWS_PRIVATE_PATH_ACL_SCRIPT,
        filePath,
      ],
      {
        stdio: "ignore",
        windowsHide: true,
      }
    )
  } catch {
    throw new Error(`Unable to secure private harness path with a Windows ACL: ${filePath}`)
  }
}

const WINDOWS_PRIVATE_PATH_ACL_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  "$targetPath = $args[0]",
  "if ([string]::IsNullOrWhiteSpace($targetPath)) { throw 'Missing private path target.' }",
  "$identity = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name",
  "$acl = Get-Acl -LiteralPath $targetPath",
  "$acl.SetAccessRuleProtection($true, $false)",
  "foreach ($rule in @($acl.Access)) { [void]$acl.RemoveAccessRuleAll($rule) }",
  "$rights = [System.Security.AccessControl.FileSystemRights]::FullControl",
  "$allow = [System.Security.AccessControl.AccessControlType]::Allow",
  "$rule = New-Object System.Security.AccessControl.FileSystemAccessRule($identity, $rights, $allow)",
  "[void]$acl.AddAccessRule($rule)",
  "Set-Acl -LiteralPath $targetPath -AclObject $acl",
  "$verified = Get-Acl -LiteralPath $targetPath",
  "$rules = @($verified.Access)",
  "if ($rules.Count -ne 1 -or $rules[0].IdentityReference.Value -ne $identity -or $rules[0].AccessControlType -ne $allow -or (($rules[0].FileSystemRights -band $rights) -ne $rights)) { throw 'Private path ACL verification failed.' }",
].join("; ")

function writePrivateTemporaryFileSync(filePath: string, contents: string | Buffer): void {
  let fileDescriptor: number | undefined

  try {
    fileDescriptor = fs.openSync(filePath, "wx", PRIVATE_FILE_MODE)
    securePrivatePathPermissionsSync(filePath, PRIVATE_FILE_MODE)
    fs.writeFileSync(fileDescriptor, contents)
    securePrivatePathPermissionsSync(filePath, PRIVATE_FILE_MODE)
    fs.fsyncSync(fileDescriptor)
  } finally {
    if (fileDescriptor !== undefined) {
      fs.closeSync(fileDescriptor)
    }
  }
}

function removePrivateTemporaryFileSync(filePath: string): void {
  try {
    fs.unlinkSync(filePath)
  } catch (cause) {
    if (readErrorCode(cause) !== "ENOENT") {
      throw cause
    }
  }
}

function readErrorCode(error: unknown): unknown {
  if (typeof error !== "object" || error === null) {
    return undefined
  }

  return Object.getOwnPropertyDescriptor(error, "code")?.value
}
