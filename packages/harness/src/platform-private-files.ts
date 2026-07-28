import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"

const PRIVATE_DIRECTORY_MODE = 0o700
const PRIVATE_FILE_MODE = 0o600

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

  fs.chmodSync(dirPath, PRIVATE_DIRECTORY_MODE)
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

export function repairPrivateFileSync(filePath: string): void {
  const stats = fs.lstatSync(filePath)

  if (!stats.isFile() || stats.isSymbolicLink()) {
    throw new Error(`Private harness path is not a regular file: ${filePath}`)
  }

  fs.chmodSync(filePath, PRIVATE_FILE_MODE)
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

function writePrivateTemporaryFileSync(filePath: string, contents: string | Buffer): void {
  let fileDescriptor: number | undefined

  try {
    fileDescriptor = fs.openSync(filePath, "wx", PRIVATE_FILE_MODE)
    fs.writeFileSync(fileDescriptor, contents)
    fs.chmodSync(filePath, PRIVATE_FILE_MODE)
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
