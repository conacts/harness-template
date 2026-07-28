import { cp, readdir, rm } from "node:fs/promises"
import { join, relative, sep } from "node:path"

/**
 * @param {string} appDirectory
 * @param {string} [standaloneAppDirectory]
 * @returns {Promise<string>}
 */
export async function stageStandaloneStaticAssets(
  appDirectory,
  standaloneAppDirectory = appDirectory
) {
  const sourceDirectory = join(appDirectory, ".next", "static")
  const destinationDirectory = join(
    appDirectory,
    ".next",
    "standalone",
    standaloneAppDirectory,
    ".next",
    "static"
  )
  const assetPath = await findFirstFile(sourceDirectory)

  if (assetPath === undefined) {
    throw new Error(`${sourceDirectory} contains no generated static assets.`)
  }

  await rm(destinationDirectory, { force: true, recursive: true })
  await cp(sourceDirectory, destinationDirectory, { recursive: true })

  const publicPath = relative(sourceDirectory, assetPath)
    .split(sep)
    .map((segment) => encodeURIComponent(segment))
    .join("/")

  return `/_next/static/${publicPath}`
}

/**
 * @param {string} directory
 * @returns {Promise<string | undefined>}
 */
async function findFirstFile(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  entries.sort((left, right) => left.name.localeCompare(right.name))

  for (const entry of entries) {
    const entryPath = join(directory, entry.name)

    if (entry.isFile()) {
      return entryPath
    }

    if (entry.isDirectory()) {
      const nestedFile = await findFirstFile(entryPath)

      if (nestedFile !== undefined) {
        return nestedFile
      }
    }
  }

  return undefined
}
