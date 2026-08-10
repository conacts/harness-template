import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

const sourceExtensions = new Set([".cts", ".mts", ".ts", ".tsx"])
const violationPrefix = "RUNTIME_FREE_ENTRYPOINT_VIOLATION "
const defaultProbeTimeoutMs = 10_000

/**
 * @typedef {{
 *   dependency: string
 *   entrypoint: string
 *   issue: string
 *   reason: string
 * }} EntrypointException
 *
 * @typedef {{
 *   exceptions: EntrypointException[]
 *   framework: string[]
 *   providerDependencies: string[]
 *   runtimeAdapters: string[]
 *   runtimeFree: string[]
 * }} PublicEntrypoints
 *
 * @typedef {{
 *   entrypoint: string
 *   exceptions: EntrypointException[]
 *   packageDirectory: string
 *   packageName: string
 *   productionTarget: string
 *   providerDependencies: string[]
 *   sourceTarget: string
 *   workspace: string
 * }} EntrypointContract
 *
 * @typedef {{
 *   code: string
 *   dependency: string | null
 *   environment: string | null
 *   entrypoint: string | null
 *   message: string
 *   mode: string | null
 *   package: string | null
 *   workspace: string | null
 * }} EntrypointFailure
 *
 * @typedef {{
 *   dependency: string
 *   entrypoint: string
 *   issue: string
 *   package: string
 *   reason: string
 *   workspace: string
 * }} TrackedException
 */

/**
 * @param {{ probeTimeoutMs?: number, root: string }} options
 * @returns {{ exceptions: object[], failures: EntrypointFailure[], probes: number, trackedExceptions: number }}
 */
export function checkRuntimeFreeEntrypoints(options) {
  const classificationPath = path.join(options.root, "repository.classification.json")

  if (!existsSync(classificationPath)) {
    return { exceptions: [], failures: [], probes: 0, trackedExceptions: 0 }
  }

  /** @type {EntrypointFailure[]} */
  const failures = []
  const classification = readRecord(readJson(classificationPath))
  const classificationEntries = readArray(classification?.workspaces).map((value) =>
    readRecord(value)
  )
  const entries = classificationEntries.filter((value) => value?.publicEntrypoints !== undefined)
  /** @type {Map<string, string>} */
  const workspacePackageDirectories = new Map()

  for (const entry of classificationEntries) {
    const workspace = readString(entry?.workspace)
    const packageJsonPath =
      workspace === null ? null : path.join(options.root, workspace, "package.json")

    if (packageJsonPath === null || !existsSync(packageJsonPath)) {
      continue
    }

    const packageName = readString(readJson(packageJsonPath).name)

    if (packageName !== null) {
      workspacePackageDirectories.set(packageName, path.resolve(options.root, workspace))
    }
  }

  const workspacePackageNames = new Set(workspacePackageDirectories.keys())
  /** @type {EntrypointContract[]} */
  const contracts = []
  /** @type {string[]} */
  const nonRuntimeFreeSpecifiers = []
  /** @type {string[]} */
  const nonRuntimeFreeTargets = []
  /** @type {Map<string, string[]>} */
  const nonRuntimeFreeTargetsByWorkspace = new Map()
  /** @type {string[]} */
  const providerDependencies = []

  for (const entry of entries) {
    const workspace = readString(entry.workspace)
    const publicEntrypoints = readPublicEntrypoints(entry.publicEntrypoints)

    if (workspace === null || publicEntrypoints === null) {
      failures.push(
        failure({
          code: "PUBLIC_ENTRYPOINT_CLASSIFICATION_INVALID",
          message: "Public entrypoint classification must use non-empty string arrays.",
          workspace,
        })
      )
      continue
    }

    providerDependencies.push(...publicEntrypoints.providerDependencies)

    const packageDirectory = path.join(options.root, workspace)
    const packageJsonPath = path.join(packageDirectory, "package.json")

    if (!existsSync(packageJsonPath)) {
      failures.push(
        failure({
          code: "PUBLIC_ENTRYPOINT_WORKSPACE_MISSING",
          message: "Declared public entrypoint workspace has no package.json.",
          workspace,
        })
      )
      continue
    }

    const packageJson = readJson(packageJsonPath)
    const packageName = readString(packageJson.name)
    const exportsMap = readRecord(packageJson.exports)

    if (packageName === null || exportsMap === null) {
      failures.push(
        failure({
          code: "PUBLIC_ENTRYPOINT_EXPORTS_INVALID",
          message: "Declared public entrypoint workspace needs a package name and export map.",
          workspace,
        })
      )
      continue
    }

    const roleAssignments = createRoleAssignments(publicEntrypoints)

    for (const duplicate of roleAssignments.duplicates) {
      failures.push(
        failure({
          code: "PUBLIC_ENTRYPOINT_ROLE_DUPLICATE",
          entrypoint: duplicate,
          message: "Public entrypoint is assigned to more than one role.",
          packageName,
          workspace,
        })
      )
    }

    for (const entrypoint of roleAssignments.roles.keys()) {
      if (exportsMap[entrypoint] === undefined) {
        failures.push(
          failure({
            code: "PUBLIC_ENTRYPOINT_EXPORT_MISSING",
            entrypoint,
            message: "Classified public entrypoint is absent from the package export map.",
            packageName,
            workspace,
          })
        )
      }
    }

    for (const entrypoint of Object.keys(exportsMap)) {
      if (!roleAssignments.roles.has(entrypoint)) {
        failures.push(
          failure({
            code: "PUBLIC_ENTRYPOINT_ROLE_MISSING",
            entrypoint,
            message: "Every public export in a participating package needs exactly one role.",
            packageName,
            workspace,
          })
        )
      }
    }

    for (const exception of publicEntrypoints.exceptions) {
      if (!publicEntrypoints.runtimeFree.includes(exception.entrypoint)) {
        failures.push(
          failure({
            code: "PUBLIC_ENTRYPOINT_EXCEPTION_INVALID",
            dependency: exception.dependency,
            entrypoint: exception.entrypoint,
            message: "A tracked exception must name a runtime-free entrypoint.",
            packageName,
            workspace,
          })
        )
      }
    }

    for (const entrypoint of [
      ...publicEntrypoints.runtimeAdapters,
      ...publicEntrypoints.framework,
    ]) {
      nonRuntimeFreeSpecifiers.push(entrypointSpecifier(packageName, entrypoint))
      const exportValue = exportsMap[entrypoint]

      for (const target of listExportTargets(exportValue)) {
        const resolvedTarget = path.resolve(packageDirectory, target)
        nonRuntimeFreeTargets.push(resolvedTarget)
        const workspaceTargets = nonRuntimeFreeTargetsByWorkspace.get(workspace) ?? []
        workspaceTargets.push(resolvedTarget)
        nonRuntimeFreeTargetsByWorkspace.set(workspace, workspaceTargets)
      }
    }

    for (const entrypoint of publicEntrypoints.runtimeFree) {
      const exportValue = exportsMap[entrypoint]
      const sourceTarget = resolveExportTarget(exportValue, "source")
      const productionTarget = resolveExportTarget(exportValue, "production")

      if (sourceTarget === null || productionTarget === null) {
        failures.push(
          failure({
            code: "RUNTIME_FREE_EXPORT_CONDITIONS_MISSING",
            entrypoint,
            message: "Runtime-free entrypoint needs source and production default exports.",
            packageName,
            workspace,
          })
        )
        continue
      }

      contracts.push({
        entrypoint,
        exceptions: publicEntrypoints.exceptions.filter(
          (exception) => exception.entrypoint === entrypoint
        ),
        packageDirectory,
        packageName,
        productionTarget: path.resolve(packageDirectory, productionTarget),
        providerDependencies: publicEntrypoints.providerDependencies,
        sourceTarget: path.resolve(packageDirectory, sourceTarget),
        workspace,
      })
    }
  }

  const nonRuntimeFreeTargetSet = new Set(nonRuntimeFreeTargets)

  for (const contract of contracts) {
    /** @type {Array<["production" | "source", string]>} */
    const targets = [
      ["source", contract.sourceTarget],
      ["production", contract.productionTarget],
    ]

    for (const [mode, target] of targets) {
      if (!nonRuntimeFreeTargetSet.has(target)) {
        continue
      }

      failures.push(
        failure({
          code: "PUBLIC_ENTRYPOINT_TARGET_ROLE_CONFLICT",
          dependency: relative(options.root, target),
          entrypoint: contract.entrypoint,
          message: `Runtime-free ${mode} target is also assigned to a runtime-adapter or framework role.`,
          mode,
          packageName: contract.packageName,
          workspace: contract.workspace,
        })
      )
    }
  }

  if (failures.length > 0) {
    const exceptions = listTrackedExceptions(contracts)
    return {
      exceptions,
      failures,
      probes: 0,
      trackedExceptions: exceptions.length,
    }
  }

  const packageNames = [...new Set(contracts.map((contract) => contract.packageName))]

  if (packageNames.length > 0 && existsSync(path.join(options.root, "pnpm-workspace.yaml"))) {
    const build = spawnSync(
      "pnpm",
      ["exec", "turbo", "build", ...packageNames.map((name) => `--filter=${name}`)],
      {
        cwd: options.root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }
    )

    if (build.status !== 0) {
      failures.push(
        failure({
          code: "RUNTIME_FREE_PRODUCTION_BUILD_FAILED",
          message: compactProcessFailure(build),
        })
      )
      const exceptions = listTrackedExceptions(contracts)
      return {
        exceptions,
        failures,
        probes: 0,
        trackedExceptions: exceptions.length,
      }
    }
  }

  const classifiedNonRuntimeFreeTargets = collectClassifiedRuntimeGraphTargets({
    repositoryRoot: options.root,
    rootTargets: nonRuntimeFreeTargets,
    workspacePackageDirectories,
  })
  const classifiedRuntimeGraphTargetsByWorkspace = new Map(
    [...nonRuntimeFreeTargetsByWorkspace].map(([workspace, rootTargets]) => [
      workspace,
      collectClassifiedRuntimeGraphTargets({
        repositoryRoot: options.root,
        rootTargets,
        workspacePackageDirectories,
      }),
    ])
  )
  const classifiedNonRuntimeFreeSpecifiers = [...new Set(nonRuntimeFreeSpecifiers)]
  const classifiedNonRuntimeFreeRootTargets = [...new Set(nonRuntimeFreeTargets)]
  const repositoryProviderDependencies = [...new Set(providerDependencies)].filter(
    (dependency) => !workspacePackageNames.has(packageSpecifierName(dependency))
  )
  const malformedEnvironment = discoverRepositoryEnvironmentKeys(options.root)
  const probeTimeoutMs = options.probeTimeoutMs ?? defaultProbeTimeoutMs
  let probes = 0

  for (const contract of contracts) {
    const runtimeGraphExceptionTargets = contract.exceptions.some(
      (exception) => exception.dependency === "runtime-graph"
    )
      ? new Set([
          ...(classifiedRuntimeGraphTargetsByWorkspace.get(contract.workspace) ?? []),
          contract.sourceTarget,
          contract.productionTarget,
        ])
      : null
    const probeClassifiedNonRuntimeFreeTargets =
      runtimeGraphExceptionTargets === null
        ? classifiedNonRuntimeFreeTargets
        : classifiedNonRuntimeFreeTargets.filter(
            (target) => !runtimeGraphExceptionTargets.has(target)
          )
    const probeProviderDependencies = [
      ...new Set([...repositoryProviderDependencies, ...contract.providerDependencies]),
    ]
    const providerDependencyRoots = probeProviderDependencies.flatMap((dependency) => {
      const root = workspacePackageDirectories.get(packageSpecifierName(dependency))
      return root === undefined ? [] : [{ dependency, root }]
    })
    /** @type {Array<["production" | "source", string]>} */
    const targets = [
      ["source", contract.sourceTarget],
      ["production", contract.productionTarget],
    ]

    for (const [mode, target] of targets) {
      if (!existsSync(target)) {
        failures.push(
          failure({
            code: "RUNTIME_FREE_ENTRYPOINT_TARGET_MISSING",
            entrypoint: contract.entrypoint,
            message: `Resolved ${mode} target does not exist: ${relative(options.root, target)}.`,
            mode,
            packageName: contract.packageName,
            workspace: contract.workspace,
          })
        )
        continue
      }

      /** @type {Array<["absent-env" | "development-env" | "malformed-unrelated-env", NodeJS.ProcessEnv]>} */
      const environments = [
        ["absent-env", {}],
        ["malformed-unrelated-env", malformedEnvironment],
      ]

      if (mode === "source") {
        environments.push(["development-env", { NODE_ENV: "development" }])
      }

      for (const [environmentMode, environment] of environments) {
        probes += 1
        const result = runImportProbe({
          classifiedNonRuntimeFreeSpecifiers,
          classifiedNonRuntimeFreeRootTargets,
          classifiedNonRuntimeFreeTargets: probeClassifiedNonRuntimeFreeTargets,
          contract,
          environment,
          mode,
          providerDependencies: probeProviderDependencies,
          providerDependencyRoots,
          probeTimeoutMs,
          repositoryRoot: options.root,
          target,
        })

        const probeFailure = readProbeFailure(result.stderr, environmentMode)
        const terminationFailure = readProbeTerminationFailure(result, {
          contract,
          environment: environmentMode,
          mode,
          probeTimeoutMs,
        })
        const completionFailure = readProbeCompletionFailure(result, {
          contract,
          environment: environmentMode,
          mode,
        })

        if (probeFailure !== null || completionFailure !== null || result.status !== 0) {
          failures.push(
            probeFailure ??
              terminationFailure ??
              completionFailure ??
              failure({
                code: "RUNTIME_FREE_COLD_IMPORT_FAILED",
                environment: environmentMode,
                entrypoint: contract.entrypoint,
                message: `${environmentMode}: ${compactProcessFailure(result)}`,
                mode,
                packageName: contract.packageName,
                workspace: contract.workspace,
              })
          )
        }
      }
    }
  }

  const exceptions = listTrackedExceptions(contracts)

  return {
    exceptions,
    failures,
    probes,
    trackedExceptions: exceptions.length,
  }
}

/** @param {EntrypointContract[]} contracts @returns {TrackedException[]} */
function listTrackedExceptions(contracts) {
  return contracts.flatMap((contract) =>
    contract.exceptions.map((exception) => ({
      dependency: exception.dependency,
      entrypoint: exception.entrypoint,
      issue: exception.issue,
      package: contract.packageName,
      reason: exception.reason,
      workspace: contract.workspace,
    }))
  )
}

/** @param {PublicEntrypoints} publicEntrypoints */
function createRoleAssignments(publicEntrypoints) {
  /** @type {string[]} */
  const duplicates = []
  /** @type {Map<string, string>} */
  const roles = new Map()
  /** @type {Array<[string, string[]]>} */
  const assignments = [
    ["runtime-free", publicEntrypoints.runtimeFree],
    ["runtime-adapter", publicEntrypoints.runtimeAdapters],
    ["framework", publicEntrypoints.framework],
  ]

  for (const [role, entrypoints] of assignments) {
    for (const entrypoint of entrypoints) {
      if (roles.has(entrypoint)) {
        duplicates.push(entrypoint)
      } else {
        roles.set(entrypoint, role)
      }
    }
  }

  return { duplicates, roles }
}

/** @param {string} root @returns {NodeJS.ProcessEnv} */
function discoverRepositoryEnvironmentKeys(root) {
  /** @type {NodeJS.ProcessEnv} */
  const environment = {}
  const variablePatterns = [
    /process\.env\.([A-Z][A-Z0-9_]*)/g,
    /\bruntimeEnv(?:\.|\?\.)([A-Z][A-Z0-9_]*)/g,
    /\bruntimeEnv(?:\?\.)?\[\s*["']([A-Z][A-Z0-9_]*)["']\s*\]/g,
  ]

  for (const directory of [path.join(root, "apps"), path.join(root, "packages")]) {
    for (const file of walkFiles(directory)) {
      if (!/(?:^|\/)env\.(?:[cm]?[jt]s)$/.test(file.split(path.sep).join("/"))) {
        continue
      }

      const source = readFileSync(file, "utf8")

      for (const variablePattern of variablePatterns) {
        for (const match of source.matchAll(variablePattern)) {
          const key = match[1]

          if (key !== undefined) {
            environment[key] = "malformed-runtime-free-probe"
          }
        }
      }
    }
  }

  return environment
}

/** @param {unknown} value @returns {PublicEntrypoints | null} */
function readPublicEntrypoints(value) {
  const record = readRecord(value)

  if (record === null) {
    return null
  }

  const runtimeFree = readStringArray(record.runtimeFree)
  const runtimeAdapters = readOptionalStringArray(record.runtimeAdapters)
  const framework = readOptionalStringArray(record.framework)
  const providerDependencies = readOptionalStringArray(record.providerDependencies)
  const exceptions = readExceptions(record.exceptions)

  if (
    runtimeFree === null ||
    runtimeAdapters === null ||
    framework === null ||
    providerDependencies === null ||
    exceptions === null
  ) {
    return null
  }

  return { exceptions, framework, providerDependencies, runtimeAdapters, runtimeFree }
}

/** @param {unknown} value @returns {EntrypointException[] | null} */
function readExceptions(value) {
  if (value === undefined) {
    return []
  }

  const values = readArray(value)
  /** @type {EntrypointException[]} */
  const exceptions = []

  for (const item of values) {
    const record = readRecord(item)

    if (record === null) {
      return null
    }

    const dependency = readString(record.dependency)
    const entrypoint = readString(record.entrypoint)
    const issue = readString(record.issue)
    const reason = readString(record.reason)

    if (
      dependency === null ||
      entrypoint === null ||
      issue === null ||
      !/^HAR-[1-9][0-9]*$/.test(issue) ||
      reason === null
    ) {
      return null
    }

    exceptions.push({ dependency, entrypoint, issue, reason })
  }

  return exceptions
}

/**
 * @param {unknown} exportValue
 * @param {"production" | "source"} mode
 * @returns {string | null}
 */
function resolveExportTarget(exportValue, mode) {
  if (typeof exportValue === "string") {
    return exportValue
  }

  if (Array.isArray(exportValue)) {
    for (const fallback of exportValue) {
      const target = resolveExportTarget(fallback, mode)

      if (target !== null) {
        return target
      }
    }

    return null
  }

  const record = readRecord(exportValue)

  if (record === null) {
    return null
  }

  return resolveDefaultExportTarget(mode === "production" ? record.production : record.default)
}

/** @param {unknown} exportValue @returns {string | null} */
function resolveDefaultExportTarget(exportValue) {
  if (typeof exportValue === "string") {
    return exportValue
  }

  if (Array.isArray(exportValue)) {
    for (const fallback of exportValue) {
      const target = resolveDefaultExportTarget(fallback)

      if (target !== null) {
        return target
      }
    }

    return null
  }

  const record = readRecord(exportValue)
  return record === null ? null : resolveDefaultExportTarget(record.default)
}

/** @param {unknown} exportValue @returns {string[]} */
function listExportTargets(exportValue) {
  const target = readString(exportValue)

  if (target !== null) {
    return [target]
  }

  if (Array.isArray(exportValue)) {
    return exportValue.flatMap((value) => listExportTargets(value))
  }

  const record = readRecord(exportValue)
  return record === null ? [] : Object.values(record).flatMap((value) => listExportTargets(value))
}

/**
 * @param {{
 *   repositoryRoot: string
 *   rootTargets: string[]
 *   workspacePackageDirectories: Map<string, string>
 * }} input
 * @returns {string[]}
 */
function collectClassifiedRuntimeGraphTargets(input) {
  const repositoryRoot = path.resolve(input.repositoryRoot)
  const pending = [...input.rootTargets]
  /** @type {Set<string>} */
  const targets = new Set()

  while (pending.length > 0) {
    const target = pending.pop()

    if (
      target === undefined ||
      targets.has(target) ||
      !isRepositoryModule(repositoryRoot, target)
    ) {
      continue
    }

    targets.add(target)

    for (const specifier of listRuntimeImportSpecifiers(target)) {
      for (const dependency of resolveRepositoryImport({
        importer: target,
        specifier,
        workspacePackageDirectories: input.workspacePackageDirectories,
      })) {
        if (!targets.has(dependency)) {
          pending.push(dependency)
        }
      }
    }
  }

  return [...targets]
}

/** @param {string} file @returns {string[]} */
function listRuntimeImportSpecifiers(file) {
  const source = readFileSync(file, "utf8")
  /** @type {Set<string>} */
  const specifiers = new Set()
  const moduleTrivia = String.raw`(?:\s|\/\*[\s\S]*?\*\/|\/\/[^\r\n]*(?:\r?\n|$))`
  const optionalModuleTrivia = `${moduleTrivia}*`
  const requiredModuleTrivia = `${moduleTrivia}+`
  const patterns = [
    new RegExp(
      String.raw`\bimport${requiredModuleTrivia}(?!type\b)(?:[^"'\`;]+?\s+from${requiredModuleTrivia})?(["'])([^"']+)\1`,
      "g"
    ),
    new RegExp(
      String.raw`\bexport${requiredModuleTrivia}(?!type\b)(?:\*[^"'\`;]*|\{[^}]*\})${requiredModuleTrivia}from${requiredModuleTrivia}(["'])([^"']+)\1`,
      "g"
    ),
    new RegExp(
      String.raw`\bimport${optionalModuleTrivia}\(${optionalModuleTrivia}(["'])([^"']+)\1(?=\s*[,)])`,
      "g"
    ),
    new RegExp(
      String.raw`\brequire${optionalModuleTrivia}\(${optionalModuleTrivia}(["'])([^"']+)\1${optionalModuleTrivia}\)`,
      "g"
    ),
    new RegExp(
      String.raw`\bimport${optionalModuleTrivia}\(${optionalModuleTrivia}` +
        "(`)((?:(?!\\$\\{)[^`\\r\\n])+)\\1(?=\\s*[,)])",
      "g"
    ),
    new RegExp(
      String.raw`\brequire${optionalModuleTrivia}\(${optionalModuleTrivia}` +
        "(`)((?:(?!\\$\\{)[^`\\r\\n])+)\\1" +
        `${optionalModuleTrivia}\\)`,
      "g"
    ),
  ]

  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      const specifier = match[2]

      if (specifier !== undefined) {
        specifiers.add(specifier)
      }
    }
  }

  for (const alias of listCreateRequireAliases(source)) {
    const escapedAlias = escapeRegularExpression(alias)
    const aliasPatterns = [
      new RegExp(
        String.raw`\b${escapedAlias}\s*\(${optionalModuleTrivia}(["'])([^"']+)\1${optionalModuleTrivia}\)`,
        "g"
      ),
      new RegExp(
        `\\b${escapedAlias}\\s*\\(${optionalModuleTrivia}(\`)((?:(?!\\$\\{)[^\`\\r\\n])+)\\1${optionalModuleTrivia}\\)`,
        "g"
      ),
    ]

    for (const pattern of aliasPatterns) {
      for (const match of source.matchAll(pattern)) {
        const specifier = match[2]

        if (specifier !== undefined) {
          specifiers.add(specifier)
        }
      }
    }
  }

  return [...specifiers]
}

/** @param {string} source @returns {string[]} */
function listCreateRequireAliases(source) {
  /** @type {Set<string>} */
  const factories = new Set()
  const identifier = String.raw`[A-Za-z_$][\w$]*`
  const namedImportPattern = /\bimport\s*\{([\s\S]*?)\}\s*from\s*(["'])(?:node:)?module\2/g

  for (const match of source.matchAll(namedImportPattern)) {
    const imports = match[1]

    if (imports === undefined) {
      continue
    }

    const bindingPattern = new RegExp(
      String.raw`(?:^|,)\s*createRequire(?:\s+as\s+(${identifier}))?\s*(?=,|$)`,
      "g"
    )

    for (const binding of imports.matchAll(bindingPattern)) {
      factories.add(binding[1] ?? "createRequire")
    }
  }

  const namespaceImportPattern = new RegExp(
    String.raw`\bimport\s*\*\s*as\s*(${identifier})\s*from\s*(["'])(?:node:)?module\2`,
    "g"
  )

  for (const match of source.matchAll(namespaceImportPattern)) {
    const namespace = match[1]

    if (namespace !== undefined) {
      factories.add(`${namespace}.createRequire`)
    }
  }

  const defaultImportPattern = new RegExp(
    String.raw`\bimport\s+(${identifier})\s+from\s*(["'])(?:node:)?module\2`,
    "g"
  )

  for (const match of source.matchAll(defaultImportPattern)) {
    const defaultImport = match[1]

    if (defaultImport !== undefined) {
      factories.add(`${defaultImport}.createRequire`)
    }
  }

  if (factories.size === 0) {
    return []
  }

  const factoryPattern = [...factories].map(escapeRegularExpression).join("|")
  const aliasPattern = new RegExp(
    String.raw`\b(?:const|let|var)\s+(${identifier})\s*=\s*(?:${factoryPattern})\s*\(\s*import\.meta\.url\s*\)`,
    "g"
  )

  return [...source.matchAll(aliasPattern)].flatMap((match) =>
    match[1] === undefined ? [] : [match[1]]
  )
}

/** @param {string} value */
function escapeRegularExpression(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

/**
 * @param {{
 *   importer: string
 *   specifier: string
 *   workspacePackageDirectories: Map<string, string>
 * }} input
 * @returns {string[]}
 */
function resolveRepositoryImport(input) {
  return resolveRepositoryImportWithAliases(input, new Set())
}

/**
 * @param {{
 *   importer: string
 *   specifier: string
 *   workspacePackageDirectories: Map<string, string>
 * }} input
 * @param {Set<string>} seenAliases
 * @returns {string[]}
 */
function resolveRepositoryImportWithAliases(input, seenAliases) {
  if (input.specifier.startsWith(".")) {
    const target = resolveModuleFile(path.resolve(path.dirname(input.importer), input.specifier))
    return target === null ? [] : [target]
  }

  if (input.specifier.startsWith("#")) {
    const packageDirectory = findOwningWorkspaceDirectory(
      input.importer,
      input.workspacePackageDirectories
    )

    if (packageDirectory === null) {
      return []
    }

    const aliasKey = `${packageDirectory}\0${input.specifier}`

    if (seenAliases.has(aliasKey)) {
      return []
    }

    const packageJson = readRecord(readJson(path.join(packageDirectory, "package.json")))
    const importsMap = readRecord(packageJson?.imports)
    const resolvedImport = resolvePackageMapping(importsMap, input.specifier)

    if (resolvedImport === null) {
      return []
    }

    const nextSeenAliases = new Set(seenAliases).add(aliasKey)

    return listExportTargets(resolvedImport.value).flatMap((target) => {
      const substitutedTarget =
        resolvedImport.pattern === null ? target : target.replaceAll("*", resolvedImport.pattern)

      if (substitutedTarget.startsWith(".")) {
        const resolved = resolveModuleFile(path.resolve(packageDirectory, substitutedTarget))
        return resolved === null ? [] : [resolved]
      }

      return resolveRepositoryImportWithAliases(
        { ...input, specifier: substitutedTarget },
        nextSeenAliases
      )
    })
  }

  const packageName = packageSpecifierName(input.specifier)
  const packageDirectory = input.workspacePackageDirectories.get(packageName)

  if (packageDirectory === undefined) {
    return []
  }

  const packageJsonPath = path.join(packageDirectory, "package.json")
  const packageJson = readRecord(readJson(packageJsonPath))
  const exportsMap = readRecord(packageJson?.exports)
  const suffix = input.specifier.slice(packageName.length)
  const entrypoint = suffix.length === 0 ? "." : `.${suffix}`

  const resolvedExport = resolvePackageMapping(exportsMap, entrypoint)

  if (resolvedExport === null) {
    return []
  }

  return listExportTargets(resolvedExport.value).flatMap((target) => {
    const substitutedTarget =
      resolvedExport.pattern === null ? target : target.replaceAll("*", resolvedExport.pattern)
    const resolved = resolveModuleFile(path.resolve(packageDirectory, substitutedTarget))
    return resolved === null ? [] : [resolved]
  })
}

/**
 * @param {string} importer
 * @param {Map<string, string>} workspacePackageDirectories
 * @returns {string | null}
 */
function findOwningWorkspaceDirectory(importer, workspacePackageDirectories) {
  const candidates = [...new Set(workspacePackageDirectories.values())].filter((directory) => {
    const relativeImporter = path.relative(directory, importer)
    return (
      relativeImporter !== "" &&
      !relativeImporter.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relativeImporter)
    )
  })

  return candidates.sort((left, right) => right.length - left.length)[0] ?? null
}

/**
 * @param {Record<string, unknown> | null} map
 * @param {string} specifier
 * @returns {{ pattern: string | null, value: unknown } | null}
 */
function resolvePackageMapping(map, specifier) {
  if (map === null) {
    return null
  }

  if (Object.hasOwn(map, specifier)) {
    return { pattern: null, value: map[specifier] }
  }

  const matches = Object.entries(map)
    .flatMap(([key, value]) => {
      const wildcardIndex = key.indexOf("*")

      if (wildcardIndex === -1 || key.indexOf("*", wildcardIndex + 1) !== -1) {
        return []
      }

      const prefix = key.slice(0, wildcardIndex)
      const suffix = key.slice(wildcardIndex + 1)

      if (!specifier.startsWith(prefix) || !specifier.endsWith(suffix)) {
        return []
      }

      const pattern = specifier.slice(prefix.length, specifier.length - suffix.length)
      return [{ key, pattern, value }]
    })
    .sort((left, right) => right.key.length - left.key.length)

  const match = matches[0]
  return match === undefined ? null : { pattern: match.pattern, value: match.value }
}

/** @param {string} target @returns {string | null} */
function resolveModuleFile(target) {
  const extension = path.extname(target)
  const alternateExtensions =
    extension === ".js"
      ? [".ts", ".tsx"]
      : extension === ".mjs"
        ? [".mts"]
        : extension === ".cjs"
          ? [".cts"]
          : []
  const candidates = [
    target,
    ...alternateExtensions.map((candidate) => target.slice(0, -extension.length) + candidate),
    ...[".js", ".mjs", ".cjs", ".ts", ".mts", ".cts", ".jsx", ".tsx"].flatMap((candidate) => [
      target + candidate,
      path.join(target, `index${candidate}`),
    ]),
  ]

  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return path.resolve(candidate)
    }
  }

  return null
}

/** @param {string} repositoryRoot @param {string} target */
function isRepositoryModule(repositoryRoot, target) {
  if (!existsSync(target) || !statSync(target).isFile()) {
    return false
  }

  const relativeTarget = path.relative(repositoryRoot, target)
  return (
    relativeTarget !== "" &&
    !relativeTarget.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relativeTarget)
  )
}

/**
 * @param {{
 *   classifiedNonRuntimeFreeSpecifiers: string[]
 *   classifiedNonRuntimeFreeRootTargets: string[]
 *   classifiedNonRuntimeFreeTargets: string[]
 *   contract: EntrypointContract
 *   environment: NodeJS.ProcessEnv
 *   mode: "production" | "source"
 *   probeTimeoutMs: number
 *   providerDependencies: string[]
 *   providerDependencyRoots: Array<{ dependency: string, root: string }>
 *   repositoryRoot: string
 *   target: string
 * }} input
 * @returns {import("node:child_process").SpawnSyncReturns<string> & { completed: boolean }}
 */
function runImportProbe({
  classifiedNonRuntimeFreeSpecifiers,
  classifiedNonRuntimeFreeRootTargets,
  classifiedNonRuntimeFreeTargets,
  contract,
  environment,
  mode,
  probeTimeoutMs,
  providerDependencies,
  providerDependencyRoots,
  repositoryRoot,
  target,
}) {
  const violationDirectory = mkdtempSync(path.join(tmpdir(), "runtime-free-probe-"))
  const completionFile = path.join(violationDirectory, "completed")
  const violationFile = path.join(violationDirectory, "violations.jsonl")

  try {
    const exceptions = new Set(contract.exceptions.map((exception) => exception.dependency))
    const denyHook = createDenyHook({
      classifiedNonRuntimeFreeSpecifiers,
      classifiedNonRuntimeFreeRootTargets,
      classifiedNonRuntimeFreeTargets,
      entrypoint: contract.entrypoint,
      exceptions: [...exceptions],
      mode,
      packageDirectory: contract.packageDirectory,
      packageName: contract.packageName,
      providerDependencies,
      providerDependencyRoots,
      repositoryRoot,
      violationFile,
      workspace: contract.workspace,
    })
    const probeSource = `
      await import(${JSON.stringify(entrypointSpecifier(contract.packageName, contract.entrypoint))})
      const { writeFileSync } = await import("node:fs")
      writeFileSync(${JSON.stringify(completionFile)}, "completed\\n", "utf8")
    `
    const extension = path.extname(target)
    const args = []

    if (mode === "source" && sourceExtensions.has(extension)) {
      args.push(path.join(repositoryRoot, "packages/harness/node_modules/tsx/dist/cli.mjs"))
    } else if (mode === "production") {
      args.push("--conditions=production")
    }

    args.push("--import", denyHook, "--input-type=module", "--eval", probeSource)

    const result = spawnSync(process.execPath, args, {
      cwd: contract.packageDirectory,
      encoding: "utf8",
      env: mode === "production" ? { ...environment, NODE_ENV: "production" } : environment,
      killSignal: "SIGKILL",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: probeTimeoutMs,
    })
    const recordedViolations = existsSync(violationFile) ? readFileSync(violationFile, "utf8") : ""
    const stderr = [result.stderr, recordedViolations]
      .filter((value) => typeof value === "string" && value.length > 0)
      .join("\n")

    return { ...result, completed: existsSync(completionFile), stderr }
  } finally {
    rmSync(violationDirectory, { force: true, recursive: true })
  }
}

/**
 * @param {import("node:child_process").SpawnSyncReturns<string> & { completed: boolean }} result
 * @param {{
 *   contract: EntrypointContract
 *   environment: string
 *   mode: "production" | "source"
 * }} input
 * @returns {EntrypointFailure | null}
 */
function readProbeCompletionFailure(result, input) {
  if (result.status !== 0 || result.completed) {
    return null
  }

  return failure({
    code: "RUNTIME_FREE_COLD_IMPORT_INCOMPLETE",
    environment: input.environment,
    entrypoint: input.contract.entrypoint,
    message: "Cold import process exited successfully before the entrypoint import completed.",
    mode: input.mode,
    packageName: input.contract.packageName,
    workspace: input.contract.workspace,
  })
}

/**
 * @param {import("node:child_process").SpawnSyncReturns<string>} result
 * @param {{
 *   contract: EntrypointContract
 *   environment: string
 *   mode: "production" | "source"
 *   probeTimeoutMs: number
 * }} input
 * @returns {EntrypointFailure | null}
 */
function readProbeTerminationFailure(result, input) {
  const error = readRecord(result.error)
  const timedOut = readString(error?.code) === "ETIMEDOUT"

  if (!timedOut && result.signal === null) {
    return null
  }

  return failure({
    code: timedOut ? "RUNTIME_FREE_COLD_IMPORT_TIMED_OUT" : "RUNTIME_FREE_COLD_IMPORT_TERMINATED",
    environment: input.environment,
    entrypoint: input.contract.entrypoint,
    message: timedOut
      ? `Cold import exceeded the ${String(input.probeTimeoutMs)} ms timeout.`
      : `Cold import terminated by signal ${String(result.signal)}.`,
    mode: input.mode,
    packageName: input.contract.packageName,
    workspace: input.contract.workspace,
  })
}

/**
 * @param {{
 *   classifiedNonRuntimeFreeSpecifiers: string[]
 *   classifiedNonRuntimeFreeRootTargets: string[]
 *   classifiedNonRuntimeFreeTargets: string[]
 *   entrypoint: string
 *   exceptions: string[]
 *   mode: "production" | "source"
 *   packageDirectory: string
 *   packageName: string
 *   providerDependencies: string[]
 *   providerDependencyRoots: Array<{ dependency: string, root: string }>
 *   repositoryRoot: string
 *   violationFile: string
 *   workspace: string
 * }} input
 */
function createDenyHook(input) {
  const source = `
    import { appendFileSync } from "node:fs"
    import { registerHooks } from "node:module"
    import path from "node:path"
    import { fileURLToPath } from "node:url"

    const classifiedNonRuntimeFreeSpecifiers = ${JSON.stringify(input.classifiedNonRuntimeFreeSpecifiers)}
    const classifiedNonRuntimeFreeRootTargets = new Set(${JSON.stringify(input.classifiedNonRuntimeFreeRootTargets)})
    const classifiedNonRuntimeFreeTargets = new Set(${JSON.stringify(input.classifiedNonRuntimeFreeTargets)})
    const exceptions = new Set(${JSON.stringify(input.exceptions)})
    const packageDirectory = ${JSON.stringify(input.packageDirectory)}
    const providerDependencies = new Set(${JSON.stringify(input.providerDependencies)})
    const providerDependencyRoots = ${JSON.stringify(input.providerDependencyRoots)}
    const violationFile = ${JSON.stringify(input.violationFile)}

    registerHooks({
      resolve(specifier, context, nextResolve) {
        const classifiedPublicSpecifier = classifiedNonRuntimeFreeSpecifiers.some((candidate) => {
          if (candidate === specifier) {
            return true
          }

          const wildcardIndex = candidate.indexOf("*")

          if (wildcardIndex === -1 || candidate.indexOf("*", wildcardIndex + 1) !== -1) {
            return false
          }

          const prefix = candidate.slice(0, wildcardIndex)
          const suffix = candidate.slice(wildcardIndex + 1)
          return (
            specifier.length >= prefix.length + suffix.length &&
            specifier.startsWith(prefix) &&
            specifier.endsWith(suffix)
          )
        })
        const directProviderDependency =
          providerDependencies.has(specifier) ||
          [...providerDependencies].some((dependency) => specifier.startsWith(dependency + "/"))

        if ((classifiedPublicSpecifier || directProviderDependency) && !exceptions.has(specifier)) {
          const diagnostic = {
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency: specifier,
            entrypoint: ${JSON.stringify(input.entrypoint)},
            message: "Runtime-free entrypoint resolved a provider or runtime dependency.",
            mode: ${JSON.stringify(input.mode)},
            package: ${JSON.stringify(input.packageName)},
            parent: context.parentURL ?? null,
            resolved: null,
            workspace: ${JSON.stringify(input.workspace)},
          }
          appendFileSync(
            violationFile,
            ${JSON.stringify(violationPrefix)} + JSON.stringify(diagnostic) + "\\n",
            "utf8"
          )
          throw new Error(${JSON.stringify(violationPrefix)} + JSON.stringify(diagnostic))
        }

        const result = nextResolve(specifier, context)
        const resolvedPath = result.url.startsWith("file:") ? fileURLToPath(result.url) : null
        const normalizedResolvedPath = resolvedPath?.split(path.sep).join("/") ?? null
        const resolvedProviderDependency =
          normalizedResolvedPath === null
            ? null
            : ([...providerDependencies].find((dependency) =>
                normalizedResolvedPath.includes("/node_modules/" + dependency + "/")
              ) ??
              providerDependencyRoots.find(
                ({ root }) => resolvedPath === root || resolvedPath.startsWith(root + path.sep)
              )?.dependency ??
              null)
        const providerDependency = directProviderDependency
          ? specifier
          : resolvedProviderDependency
        const packageRelative =
          resolvedPath === null ? null : path.relative(packageDirectory, resolvedPath).split(path.sep).join("/")
        const classifiedRuntimeBoundary =
          resolvedPath !== null &&
          (classifiedNonRuntimeFreeRootTargets.has(resolvedPath) ||
            classifiedNonRuntimeFreeTargets.has(resolvedPath))
        const localRuntimeBoundary =
          packageRelative !== null &&
          (/(?:^|\\/)(?:env|default-service)\\.(?:[cm]?[jt]sx?)$/.test(packageRelative) ||
            /(?:^|\\/)server(?:\\/[^/]+)*\\.(?:[cm]?[jt]sx?)$/.test(packageRelative) ||
            /(?:^|\\/)repository\\/default\\.(?:[cm]?[jt]sx?)$/.test(packageRelative))
        const dependency = providerDependency ?? packageRelative
        const dependencyKey =
          providerDependency ??
          packageRelative
            ?.replace(/^(?:src|dist\\/src|dist)\\//, "")
            .replace(/\\.(?:[cm]?[jt]sx?)$/, "")

        if (
          dependency !== null &&
          dependencyKey !== null &&
          dependencyKey !== undefined &&
          !exceptions.has(dependencyKey) &&
          (providerDependency !== null || classifiedRuntimeBoundary || localRuntimeBoundary)
        ) {
          const diagnostic = {
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            dependency,
            entrypoint: ${JSON.stringify(input.entrypoint)},
            message: "Runtime-free entrypoint resolved a provider or runtime dependency.",
            mode: ${JSON.stringify(input.mode)},
            package: ${JSON.stringify(input.packageName)},
            parent: context.parentURL ?? null,
            resolved: result.url,
            workspace: ${JSON.stringify(input.workspace)},
          }
          appendFileSync(
            violationFile,
            ${JSON.stringify(violationPrefix)} + JSON.stringify(diagnostic) + "\\n",
            "utf8"
          )
          throw new Error(${JSON.stringify(violationPrefix)} + JSON.stringify(diagnostic))
        }

        return result
      },
    })
  `

  return `data:text/javascript,${encodeURIComponent(source)}`
}

/**
 * @param {string} stderr
 * @param {string} environment
 * @returns {EntrypointFailure | null}
 */
function readProbeFailure(stderr, environment) {
  const markerIndex = stderr.lastIndexOf(violationPrefix)

  if (markerIndex < 0) {
    return null
  }

  const source = stderr.slice(markerIndex + violationPrefix.length).split("\n", 1)[0]

  try {
    const diagnostic = readRecord(JSON.parse(source))

    if (diagnostic === null) {
      return null
    }

    return failure({
      code: readString(diagnostic.code) ?? "RUNTIME_FREE_DEPENDENCY_EDGE",
      dependency: readString(diagnostic.dependency),
      environment,
      entrypoint: readString(diagnostic.entrypoint),
      message:
        readString(diagnostic.message) ??
        "Runtime-free entrypoint resolved a provider or runtime dependency.",
      mode: readString(diagnostic.mode),
      packageName: readString(diagnostic.package),
      workspace: readString(diagnostic.workspace),
    })
  } catch {
    return null
  }
}

/** @param {import("node:child_process").SpawnSyncReturns<string>} result */
function compactProcessFailure(result) {
  const output = [result.stderr, result.stdout]
    .filter((value) => typeof value === "string" && value.length > 0)
    .join("\n")
    .trim()
  const lines = output.split("\n").filter((line) => line.length > 0)
  if (lines.length <= 12) {
    return lines.join("\n") || `Process exited with status ${String(result.status)}.`
  }

  return [...lines.slice(0, 6), "...", ...lines.slice(-6)].join("\n")
}

/**
 * @param {{
 *   code: string
 *   dependency?: string | null
 *   environment?: string | null
 *   entrypoint?: string | null
 *   message: string
 *   mode?: string | null
 *   packageName?: string | null
 *   workspace?: string | null
 * }} input
 * @returns {EntrypointFailure}
 */
function failure(input) {
  return {
    code: input.code,
    dependency: input.dependency ?? null,
    environment: input.environment ?? null,
    entrypoint: input.entrypoint ?? null,
    message: input.message,
    mode: input.mode ?? null,
    package: input.packageName ?? null,
    workspace: input.workspace ?? null,
  }
}

/** @param {string} file @returns {unknown} */
function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8"))
}

/** @param {unknown} value @returns {Record<string, unknown> | null} */
function readRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value : null
}

/** @param {unknown} value @returns {unknown[]} */
function readArray(value) {
  return Array.isArray(value) ? value : []
}

/** @param {unknown} value @returns {string | null} */
function readString(value) {
  return typeof value === "string" && value.length > 0 ? value : null
}

/** @param {unknown} value @returns {string[] | null} */
function readStringArray(value) {
  return Array.isArray(value) && value.every((item) => readString(item) !== null) ? value : null
}

/** @param {unknown} value @returns {string[] | null} */
function readOptionalStringArray(value) {
  return value === undefined ? [] : readStringArray(value)
}

/** @param {string} packageName @param {string} entrypoint */
function entrypointSpecifier(packageName, entrypoint) {
  return entrypoint === "." ? packageName : `${packageName}${entrypoint.slice(1)}`
}

/** @param {string} specifier */
function packageSpecifierName(specifier) {
  const segments = specifier.split("/")
  return specifier.startsWith("@") ? segments.slice(0, 2).join("/") : (segments[0] ?? specifier)
}

/** @param {string} root @param {string} target */
function relative(root, target) {
  return path.relative(root, target).split(path.sep).join("/")
}

/** @param {string} directory @returns {string[]} */
function walkFiles(directory) {
  if (!existsSync(directory)) {
    return []
  }

  return readdirSync(directory).flatMap((entry) => {
    if (["dist", "node_modules"].includes(entry)) {
      return []
    }

    const absolutePath = path.join(directory, entry)
    const stat = statSync(absolutePath)
    return stat.isDirectory() ? walkFiles(absolutePath) : [absolutePath]
  })
}
