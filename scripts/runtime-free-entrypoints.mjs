import { spawnSync } from "node:child_process"
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
} from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import ts from "typescript"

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
 *   conditionSets: string[][]
 *   entrypoint: string
 *   exceptions: EntrypointException[]
 *   exportValue: unknown
 *   packageDirectory: string
 *   packageName: string
 *   productionRequireTarget: string | null
 *   productionTarget: string
 *   probeWithoutAddons: boolean
 *   probeWithoutRequireModule: boolean
 *   providerDependencies: string[]
 *   sourceRequireTarget: string | null
 *   sourceTarget: string
 *   workspace: string
 * }} EntrypointContract
 *
 * @typedef {{
 *   code: string
 *   condition: string | null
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
  const classifiedPackageNames = []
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
    const exportsMap = normalizePackageExports(packageJson.exports)
    const importsMap = readRecord(packageJson.imports)
    const importMappingValues = importsMap === null ? [] : Object.values(importsMap)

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

    classifiedPackageNames.push(packageName)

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

    for (const [entrypoint, exportValue] of Object.entries(exportsMap)) {
      if (
        listResolvedRuntimeExportTargets(exportValue, packageDirectory).length > 0 &&
        !roleAssignments.roles.has(entrypoint)
      ) {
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

    /** @type {Map<string, Array<{ entrypoint: string, exportValue: unknown }>>} */
    const expandedEntrypoints = new Map()

    for (const entrypoint of roleAssignments.roles.keys()) {
      const exportValue = exportsMap[entrypoint]

      if (exportValue === undefined) {
        continue
      }

      const expansions = expandClassifiedEntrypoint({
        entrypoint,
        exportValue,
        exportsMap,
        packageDirectory,
      })

      if (entrypoint.includes("*") && expansions.length === 0) {
        failures.push(
          failure({
            code: "PUBLIC_ENTRYPOINT_WILDCARD_TARGETS_MISSING",
            entrypoint,
            message: "Wildcard public entrypoint has no concrete executable export targets.",
            packageName,
            workspace,
          })
        )
      }

      expandedEntrypoints.set(entrypoint, expansions)
    }

    for (const classifiedEntrypoint of [
      ...publicEntrypoints.runtimeAdapters,
      ...publicEntrypoints.framework,
    ]) {
      nonRuntimeFreeSpecifiers.push(entrypointSpecifier(packageName, classifiedEntrypoint))

      for (const { exportValue } of expandedEntrypoints.get(classifiedEntrypoint) ?? []) {
        for (const target of listResolvedRuntimeExportTargets(exportValue, packageDirectory)) {
          const resolvedTarget = resolvePackageExportTarget(packageDirectory, target)
          nonRuntimeFreeTargets.push(resolvedTarget)
          const workspaceTargets = nonRuntimeFreeTargetsByWorkspace.get(workspace) ?? []
          workspaceTargets.push(resolvedTarget)
          nonRuntimeFreeTargetsByWorkspace.set(workspace, workspaceTargets)
        }
      }
    }

    for (const classifiedEntrypoint of publicEntrypoints.runtimeFree) {
      for (const { entrypoint, exportValue } of expandedEntrypoints.get(classifiedEntrypoint) ??
        []) {
        const sourceTarget = resolveExportTarget(exportValue, "source", packageDirectory)
        const productionTarget = resolveExportTarget(exportValue, "production", packageDirectory)
        const sourceRequireTarget = resolveExportTarget(
          exportValue,
          "source",
          packageDirectory,
          [],
          "require"
        )
        const productionRequireTarget = resolveExportTarget(
          exportValue,
          "production",
          packageDirectory,
          [],
          "require"
        )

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
          conditionSets: combineUserConditionSets(exportValue, ...importMappingValues),
          entrypoint,
          exceptions: publicEntrypoints.exceptions
            .filter((exception) => exception.entrypoint === classifiedEntrypoint)
            .map((exception) => ({ ...exception, entrypoint })),
          exportValue,
          packageDirectory,
          packageName,
          productionRequireTarget:
            productionRequireTarget === null || productionRequireTarget === productionTarget
              ? null
              : resolvePackageExportTarget(packageDirectory, productionRequireTarget),
          productionTarget: resolvePackageExportTarget(packageDirectory, productionTarget),
          probeWithoutAddons:
            hasPackageMappingCondition(exportValue, "node-addons") ||
            importMappingValues.some((value) => hasPackageMappingCondition(value, "node-addons")),
          probeWithoutRequireModule:
            hasPackageMappingCondition(exportValue, "module-sync") ||
            importMappingValues.some((value) => hasPackageMappingCondition(value, "module-sync")),
          providerDependencies: publicEntrypoints.providerDependencies,
          sourceRequireTarget:
            sourceRequireTarget === null || sourceRequireTarget === sourceTarget
              ? null
              : resolvePackageExportTarget(packageDirectory, sourceRequireTarget),
          sourceTarget: resolvePackageExportTarget(packageDirectory, sourceTarget),
          workspace,
        })
      }
    }
  }

  const nonRuntimeFreeTargetSet = new Set(nonRuntimeFreeTargets)

  for (const contract of contracts) {
    /** @type {Array<["production" | "source", "import" | "require", string]>} */
    const targets = [
      ["source", "import", contract.sourceTarget],
      ["production", "import", contract.productionTarget],
      ...(contract.sourceRequireTarget === null
        ? []
        : /** @type {const} */ [["source", "require", contract.sourceRequireTarget]]),
      ...(contract.productionRequireTarget === null
        ? []
        : /** @type {const} */ [["production", "require", contract.productionRequireTarget]]),
    ]

    for (const [mode, moduleKind, target] of targets) {
      if (!nonRuntimeFreeTargetSet.has(target)) {
        continue
      }

      failures.push(
        failure({
          code: "PUBLIC_ENTRYPOINT_TARGET_ROLE_CONFLICT",
          condition: moduleKind === "require" ? "require" : null,
          dependency: relative(options.root, target),
          entrypoint: contract.entrypoint,
          message: `Runtime-free ${mode} ${moduleKind} target is also assigned to a runtime-adapter or framework role.`,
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

  const packageNames = [...new Set(classifiedPackageNames)]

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
          message: processFailureStatus(build),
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

  for (const contract of contracts) {
    const reachablePackageConditions = collectReachablePackageConditions({
      repositoryRoot: options.root,
      rootTargets: listResolvedRuntimeExportTargets(
        contract.exportValue,
        contract.packageDirectory
      ).map((target) => resolvePackageExportTarget(contract.packageDirectory, target)),
      workspacePackageDirectories,
    })

    contract.conditionSets = combineConditionSetGroups(
      contract.conditionSets,
      reachablePackageConditions.conditionSets
    )
    contract.probeWithoutAddons ||= reachablePackageConditions.probeWithoutAddons
    contract.probeWithoutRequireModule ||= reachablePackageConditions.probeWithoutRequireModule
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
  /** @type {Map<string, Set<string>>} */
  const classifiedRuntimeGraphOwnersByTarget = new Map()

  for (const [workspace, targets] of classifiedRuntimeGraphTargetsByWorkspace) {
    for (const target of targets) {
      const owners = classifiedRuntimeGraphOwnersByTarget.get(target) ?? new Set()
      owners.add(workspace)
      classifiedRuntimeGraphOwnersByTarget.set(target, owners)
    }
  }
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
      ? new Set(classifiedRuntimeGraphTargetsByWorkspace.get(contract.workspace) ?? [])
      : null
    const permitsRuntimeGraphOverlap = contract.exceptions.some(
      (exception) => exception.dependency === "runtime-graph-overlap"
    )
    const probeClassifiedNonRuntimeFreeTargets =
      runtimeGraphExceptionTargets === null
        ? classifiedNonRuntimeFreeTargets
        : classifiedNonRuntimeFreeTargets.filter(
            (target) =>
              !runtimeGraphExceptionTargets.has(target) ||
              ((classifiedRuntimeGraphOwnersByTarget.get(target)?.size ?? 0) > 1 &&
                !permitsRuntimeGraphOverlap)
          )
    const probeProviderDependencies = [
      ...new Set([...repositoryProviderDependencies, ...contract.providerDependencies]),
    ]
    const providerDependencyRoots = probeProviderDependencies.flatMap((dependency) => {
      const root = workspacePackageDirectories.get(packageSpecifierName(dependency))
      return root === undefined ? [] : [{ dependency, root }]
    })
    for (const mode of /** @type {const} */ (["source", "production"])) {
      /** @type {Array<["absent-env" | "development-env" | "malformed-unrelated-env" | "test-env", NodeJS.ProcessEnv]>} */
      const environments = [
        ["absent-env", {}],
        ["malformed-unrelated-env", malformedEnvironment],
      ]

      if (mode === "source") {
        environments.push(["development-env", { NODE_ENV: "development" }])
        environments.push(["test-env", { NODE_ENV: "test" }])
      }

      const nodeAddonsModes = contract.probeWithoutAddons ? [true, false] : [true]
      const requireModuleModes = contract.probeWithoutRequireModule ? [true, false] : [true]

      for (const nodeAddonsEnabled of nodeAddonsModes) {
        for (const requireModuleEnabled of requireModuleModes) {
          for (const conditions of [[], ...contract.conditionSets]) {
            const importTargetValue = resolveExportTarget(
              contract.exportValue,
              mode,
              contract.packageDirectory,
              conditions,
              "import",
              nodeAddonsEnabled,
              requireModuleEnabled
            )
            const requireTargetValue = resolveExportTarget(
              contract.exportValue,
              mode,
              contract.packageDirectory,
              conditions,
              "require",
              nodeAddonsEnabled,
              requireModuleEnabled
            )
            /** @type {Array<["import" | "require", string]>} */
            const targets = []

            if (importTargetValue !== null) {
              targets.push([
                "import",
                resolvePackageExportTarget(contract.packageDirectory, importTargetValue),
              ])
            }
            if (requireTargetValue !== null && requireTargetValue !== importTargetValue) {
              targets.push([
                "require",
                resolvePackageExportTarget(contract.packageDirectory, requireTargetValue),
              ])
            }

            for (const [moduleKind, target] of targets) {
              const condition = [
                moduleKind === "require" ? "require" : null,
                nodeAddonsEnabled ? null : "no-addons",
                requireModuleEnabled ? null : "no-require-module",
                ...conditions,
              ]
                .filter((value) => value !== null)
                .join(",")
              const reportedCondition = condition.length === 0 ? null : condition

              if (!existsSync(target)) {
                failures.push(
                  failure({
                    code: "RUNTIME_FREE_ENTRYPOINT_TARGET_MISSING",
                    condition: reportedCondition,
                    entrypoint: contract.entrypoint,
                    message: `Resolved ${mode} ${moduleKind} target does not exist: ${relative(options.root, target)}.`,
                    mode,
                    packageName: contract.packageName,
                    workspace: contract.workspace,
                  })
                )
                continue
              }

              for (const [environmentMode, environment] of environments) {
                probes += 1
                const result = runImportProbe({
                  classifiedNonRuntimeFreeSpecifiers,
                  classifiedNonRuntimeFreeRootTargets,
                  classifiedNonRuntimeFreeTargets: probeClassifiedNonRuntimeFreeTargets,
                  conditions,
                  contract,
                  environment,
                  mode,
                  moduleKind,
                  nodeAddonsEnabled,
                  providerDependencies: probeProviderDependencies,
                  providerDependencyRoots,
                  probeTimeoutMs,
                  repositoryRoot: options.root,
                  requireModuleEnabled,
                  target,
                })

                const probeFailure = readProbeFailure(result.stderr, environmentMode)
                const terminationFailure = readProbeTerminationFailure(result, {
                  condition: reportedCondition,
                  contract,
                  environment: environmentMode,
                  mode,
                  probeTimeoutMs,
                })
                const completionFailure = readProbeCompletionFailure(result, {
                  condition: reportedCondition,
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
                        condition: reportedCondition,
                        environment: environmentMode,
                        entrypoint: contract.entrypoint,
                        message: `${environmentMode}: ${processFailureStatus(result)}`,
                        mode,
                        packageName: contract.packageName,
                        workspace: contract.workspace,
                      })
                  )
                }
              }
            }
          }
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

  for (const directory of [path.join(root, "apps"), path.join(root, "packages")]) {
    for (const file of walkFiles(directory)) {
      const normalizedFile = file.split(path.sep).join("/")

      if (!/(?:^|\/)env(?:\.(?:[cm]?[jt]s)|\/index\.(?:[cm]?[jt]s))$/.test(normalizedFile)) {
        continue
      }

      for (const key of discoverEnvironmentKeys(file)) {
        environment[key] = "malformed-runtime-free-probe"
      }
    }
  }

  return environment
}

/** @param {string} file @returns {string[]} */
function discoverEnvironmentKeys(file) {
  const sourceFile = createTypeScriptSourceFile(file)
  /** @type {Set<string>} */
  const keys = new Set()

  /** @param {import("typescript").Node} node */
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node) && isEnvironmentExpression(node.expression)) {
      addEnvironmentKey(keys, node.name.text)
    } else if (ts.isElementAccessExpression(node)) {
      if (isEnvironmentExpression(node.expression)) {
        addEnvironmentKey(keys, readStaticModuleSpecifier(node.argumentExpression))
      }
    } else if (
      ts.isPropertyAssignment(node) &&
      (readPropertyName(node.name) === "runtimeEnv" ||
        readPropertyName(node.name) === "runtimeEnvStrict") &&
      ts.isObjectLiteralExpression(node.initializer)
    ) {
      for (const property of node.initializer.properties) {
        if (
          ts.isPropertyAssignment(property) ||
          ts.isShorthandPropertyAssignment(property) ||
          ts.isMethodDeclaration(property)
        ) {
          addEnvironmentKey(keys, readPropertyName(property.name))
        }
      }
    } else if (
      (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) &&
      /(?:RuntimeEnv|ProcessEnv)$/.test(node.name.text)
    ) {
      const members = ts.isInterfaceDeclaration(node)
        ? node.members
        : ts.isTypeLiteralNode(node.type)
          ? node.type.members
          : []

      for (const member of members) {
        if (ts.isPropertySignature(member)) {
          addEnvironmentKey(keys, readPropertyName(member.name))
        }
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return [...keys]
}

/** @param {Set<string>} keys @param {string | null} key */
function addEnvironmentKey(keys, key) {
  if (key !== null && /^[A-Z][A-Z0-9_]*$/.test(key)) {
    keys.add(key)
  }
}

/** @param {import("typescript").Node} expression */
function isEnvironmentExpression(expression) {
  return (
    (ts.isPropertyAccessExpression(expression) &&
      ts.isIdentifier(expression.expression) &&
      expression.expression.text === "process" &&
      expression.name.text === "env") ||
    (ts.isIdentifier(expression) && /^(?:env|runtimeEnv)$/i.test(expression.text))
  )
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
 * Normalize Node's main-export sugar to the subpath map used by the checker.
 * @param {unknown} value
 * @returns {Record<string, unknown> | null}
 */
function normalizePackageExports(value) {
  if (typeof value === "string" || Array.isArray(value)) {
    return { ".": value }
  }

  const record = readRecord(value)

  if (record === null) {
    return null
  }

  const keys = Object.keys(record)
  const subpathKeys = keys.filter((key) => key.startsWith("."))

  if (subpathKeys.length === 0) {
    return { ".": record }
  }

  return subpathKeys.length === keys.length ? record : null
}

/**
 * @param {unknown} exportValue
 * @param {"production" | "source"} mode
 * @param {string} packageDirectory
 * @param {string[]} [userConditions]
 * @param {"import" | "require"} [moduleKind]
 * @param {boolean} [nodeAddonsEnabled]
 * @param {boolean} [requireModuleEnabled]
 * @returns {string | null}
 */
function resolveExportTarget(
  exportValue,
  mode,
  packageDirectory,
  userConditions = [],
  moduleKind = "import",
  nodeAddonsEnabled = true,
  requireModuleEnabled = true
) {
  return resolvePackageMappingTarget(
    exportValue,
    mode,
    packageDirectory,
    userConditions,
    moduleKind,
    "exports",
    nodeAddonsEnabled,
    requireModuleEnabled
  )
}

/**
 * @param {unknown} value
 * @param {"production" | "source"} mode
 * @param {string} packageDirectory
 * @param {string[]} userConditions
 * @param {"import" | "require"} moduleKind
 * @param {"exports" | "imports"} mappingKind
 * @param {boolean} [nodeAddonsEnabled]
 * @param {boolean} [requireModuleEnabled]
 * @returns {string | null}
 */
function resolvePackageMappingTarget(
  value,
  mode,
  packageDirectory,
  userConditions,
  moduleKind,
  mappingKind,
  nodeAddonsEnabled = true,
  requireModuleEnabled = true
) {
  const activeConditions = new Set([
    "default",
    moduleKind,
    ...(requireModuleEnabled ? ["module-sync"] : []),
    "node",
    ...(nodeAddonsEnabled ? ["node-addons"] : []),
    ...(mode === "production" ? ["production"] : []),
    ...userConditions,
  ])

  return (
    resolveActivePackageMappingTarget(
      value,
      activeConditions,
      packageDirectory,
      mappingKind,
      false
    ) ?? null
  )
}

/** @param {unknown} exportValue @param {string} packageDirectory @returns {string[]} */
function listResolvedRuntimeExportTargets(exportValue, packageDirectory) {
  return listResolvedPackageMappingTargets(exportValue, packageDirectory, "exports")
}

/**
 * @param {unknown} value
 * @param {string} packageDirectory
 * @param {"exports" | "imports"} mappingKind
 * @returns {string[]}
 */
function listResolvedPackageMappingTargets(value, packageDirectory, mappingKind) {
  /** @type {Set<string>} */
  const targets = new Set()
  /** @type {string[][]} */
  const conditionSets = [[], ...listUserExportConditionSets(value)]

  for (const mode of ["source", "production"]) {
    for (const conditions of conditionSets) {
      for (const moduleKind of ["import", "require"]) {
        for (const nodeAddonsEnabled of [true, false]) {
          for (const requireModuleEnabled of [true, false]) {
            const target = resolvePackageMappingTarget(
              value,
              mode,
              packageDirectory,
              conditions,
              moduleKind,
              mappingKind,
              nodeAddonsEnabled,
              requireModuleEnabled
            )

            if (target !== null) {
              targets.add(target)
            }
          }
        }
      }
    }
  }

  return [...targets].sort((left, right) => left.localeCompare(right))
}

/**
 * @param {unknown} exportValue
 * @param {ReadonlySet<string>} activeConditions
 * @param {string} packageDirectory
 * @param {"exports" | "imports"} mappingKind
 * @param {boolean} validateArrayTarget
 * @returns {string | null | undefined}
 */
function resolveActivePackageMappingTarget(
  exportValue,
  activeConditions,
  packageDirectory,
  mappingKind,
  validateArrayTarget
) {
  if (exportValue === null) {
    return null
  }

  if (typeof exportValue === "string") {
    const validArrayTarget =
      !validateArrayTarget ||
      isValidPackageMappingTarget(packageDirectory, exportValue, mappingKind)
    return validArrayTarget ? exportValue : undefined
  }

  if (Array.isArray(exportValue)) {
    for (const fallback of exportValue) {
      const target = resolveActivePackageMappingTarget(
        fallback,
        activeConditions,
        packageDirectory,
        mappingKind,
        true
      )

      if (target !== undefined && target !== null) {
        return target
      }
    }

    return undefined
  }

  const record = readRecord(exportValue)

  if (record === null) {
    return undefined
  }

  for (const [condition, targetValue] of Object.entries(record)) {
    if (!activeConditions.has(condition)) {
      continue
    }

    const target = resolveActivePackageMappingTarget(
      targetValue,
      activeConditions,
      packageDirectory,
      mappingKind,
      validateArrayTarget
    )

    if (target !== undefined) {
      return target
    }
  }

  return undefined
}

/**
 * @param {string} packageDirectory
 * @param {string} target
 * @param {"exports" | "imports"} mappingKind
 */
function isValidPackageMappingTarget(packageDirectory, target, mappingKind) {
  if (mappingKind === "exports" || target.startsWith(".")) {
    return isValidPackageExportTarget(packageDirectory, target)
  }

  return !path.isAbsolute(target) && !/^file:/i.test(target)
}

/** @param {string} packageDirectory @param {string} target */
function isValidPackageExportTarget(packageDirectory, target) {
  if (!target.startsWith("./")) {
    return false
  }

  const rawPath = target.slice(2).split(/[?#]/u, 1)[0]

  for (const rawSegment of rawPath.split("/")) {
    let segment

    try {
      segment = decodeURIComponent(rawSegment)
    } catch {
      return false
    }

    if ([".", "..", "node_modules"].includes(segment.toLowerCase())) {
      return false
    }
  }

  try {
    const packageRoot = path.resolve(packageDirectory)
    const baseUrl = pathToFileURL(`${packageRoot}${path.sep}`)
    const targetUrl = new URL(target, baseUrl)

    if (targetUrl.protocol !== "file:") {
      return false
    }

    const targetPath = fileURLToPath(targetUrl)
    const relativeTarget = path.relative(packageRoot, targetPath)

    return (
      !relativeTarget.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relativeTarget) &&
      !relativeTarget.split(path.sep).some((segment) => segment.toLowerCase() === "node_modules")
    )
  } catch {
    return false
  }
}

/** @param {unknown} exportValue @returns {string[][]} */
function listUserExportConditionSets(exportValue) {
  /** @type {Map<string, string[]>} */
  const conditionSets = new Map()
  const automaticallyActiveConditions = new Set([
    "default",
    "import",
    "module-sync",
    "node",
    "node-addons",
    "production",
    "require",
    "types",
  ])

  /** @param {unknown} value @param {string[]} activeUserConditions */
  const visit = (value, activeUserConditions) => {
    if (Array.isArray(value)) {
      value.forEach((item) => {
        visit(item, activeUserConditions)
      })
      return
    }

    const record = readRecord(value)

    if (record === null) {
      return
    }

    for (const [condition, target] of Object.entries(record)) {
      const nextUserConditions =
        condition.startsWith(".") ||
        condition.startsWith("#") ||
        automaticallyActiveConditions.has(condition)
          ? activeUserConditions
          : [...activeUserConditions, condition]

      if (nextUserConditions.length > activeUserConditions.length) {
        conditionSets.set(nextUserConditions.join("\0"), nextUserConditions)
      }

      visit(target, nextUserConditions)
    }
  }

  visit(exportValue, [])
  return [...conditionSets.values()].sort((left, right) =>
    left.join("\0").localeCompare(right.join("\0"))
  )
}

/** @param {unknown} value @param {string} condition @returns {boolean} */
function hasPackageMappingCondition(value, condition) {
  if (Array.isArray(value)) {
    return value.some((item) => hasPackageMappingCondition(item, condition))
  }

  const record = readRecord(value)

  return (
    record !== null &&
    Object.entries(record).some(
      ([key, nested]) => key === condition || hasPackageMappingCondition(nested, condition)
    )
  )
}

/** @param {...unknown} values @returns {string[][]} */
function combineUserConditionSets(...values) {
  return combineConditionSetGroups(...values.map((value) => listUserExportConditionSets(value)))
}

/** @param {...string[][]} conditionGroups @returns {string[][]} */
function combineConditionSetGroups(...conditionGroups) {
  /** @type {string[][]} */
  let combinations = [[]]

  for (const conditionGroup of conditionGroups) {
    /** @type {Map<string, string[]>} */
    const nextCombinations = new Map()

    for (const existing of combinations) {
      for (const conditions of [[], ...conditionGroup]) {
        const combined = mergeUserConditions(existing, conditions)
        nextCombinations.set(combined.join("\0"), combined)
      }
    }

    combinations = [...nextCombinations.values()]
  }

  /** @type {Map<string, string[]>} */
  const unique = new Map()

  for (const conditions of combinations) {
    if (conditions.length > 0) {
      unique.set(conditions.join("\0"), conditions)
    }
  }

  return [...unique.values()].sort((left, right) => left.join("\0").localeCompare(right.join("\0")))
}

/** @param {string} packageDirectory @param {string} target */
function resolvePackageExportTarget(packageDirectory, target) {
  try {
    const baseUrl = pathToFileURL(`${path.resolve(packageDirectory)}${path.sep}`)
    const targetUrl = new URL(target, baseUrl)

    if (targetUrl.protocol === "file:") {
      return fileURLToPath(targetUrl)
    }
  } catch {
    // Invalid package targets retain the prior missing-target diagnostic.
  }

  return path.resolve(packageDirectory, target)
}

/**
 * @param {{
 *   entrypoint: string
 *   exportValue: unknown
 *   exportsMap: Record<string, unknown>
 *   packageDirectory: string
 * }} input
 * @returns {Array<{ entrypoint: string, exportValue: unknown }>}
 */
function expandClassifiedEntrypoint(input) {
  if (!input.entrypoint.includes("*")) {
    return [{ entrypoint: input.entrypoint, exportValue: input.exportValue }]
  }

  const targetPatterns = listResolvedRuntimeExportTargets(
    input.exportValue,
    input.packageDirectory
  ).filter((target) => target.includes("*"))
  const files = walkPackageExportFiles(input.packageDirectory)
  /** @type {Set<string>} */
  const captures = new Set()

  for (const targetPattern of targetPatterns) {
    const canonicalTargetPattern = `./${relative(
      input.packageDirectory,
      resolvePackageExportTarget(input.packageDirectory, targetPattern)
    )}`

    for (const file of files) {
      const target = `./${relative(input.packageDirectory, file)}`
      const capture = matchRepeatedWildcard(canonicalTargetPattern, target)

      const concreteEntrypoint = capture === null ? null : input.entrypoint.replaceAll("*", capture)
      const resolvedExport =
        concreteEntrypoint === null
          ? null
          : resolvePackageMapping(input.exportsMap, concreteEntrypoint)

      if (
        capture !== null &&
        resolvedExport !== null &&
        listResolvedRuntimeExportTargets(resolvedExport.value, input.packageDirectory).length > 0
      ) {
        captures.add(capture)
      }
    }
  }

  return [...captures]
    .sort((left, right) => left.localeCompare(right))
    .map((capture) => ({
      entrypoint: input.entrypoint.replaceAll("*", capture),
      exportValue: substituteExportWildcard(input.exportValue, capture),
    }))
}

/** @param {unknown} value @param {string} capture @returns {unknown} */
function substituteExportWildcard(value, capture) {
  if (typeof value === "string") {
    return value.replaceAll("*", capture)
  }

  if (Array.isArray(value)) {
    return value.map((item) => substituteExportWildcard(item, capture))
  }

  const record = readRecord(value)

  return record === null
    ? value
    : Object.fromEntries(
        Object.entries(record).map(([key, item]) => [key, substituteExportWildcard(item, capture)])
      )
}

/** @param {string} pattern @param {string} candidate @returns {string | null} */
function matchRepeatedWildcard(pattern, candidate) {
  const wildcardIndex = pattern.indexOf("*")

  if (wildcardIndex === -1) {
    return null
  }

  for (let end = wildcardIndex; end <= candidate.length; end += 1) {
    const capture = candidate.slice(wildcardIndex, end)

    if (pattern.replaceAll("*", capture) === candidate) {
      return capture
    }
  }

  return null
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
        repositoryRoot,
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

/**
 * @param {{
 *   repositoryRoot: string
 *   rootTargets: string[]
 *   workspacePackageDirectories: Map<string, string>
 * }} input
 * @returns {{ conditionSets: string[][], probeWithoutAddons: boolean, probeWithoutRequireModule: boolean }}
 */
function collectReachablePackageConditions(input) {
  const repositoryRoot = path.resolve(input.repositoryRoot)
  const pending = input.rootTargets.map((target) => ({ conditions: [], target }))
  /** @type {Map<string, string[][]>} */
  const conditionGroups = new Map()
  const visited = new Set()
  let probeWithoutAddons = false
  let probeWithoutRequireModule = false

  while (pending.length > 0) {
    const current = pending.pop()

    if (current === undefined || !isRepositoryModule(repositoryRoot, current.target)) {
      continue
    }

    const visitKey = `${current.target}\0${current.conditions.join("\0")}`

    if (visited.has(visitKey)) {
      continue
    }

    visited.add(visitKey)

    for (const specifier of listRuntimeImportSpecifiers(current.target)) {
      const resolutions = resolveRepositoryImportConditionally({
        importer: current.target,
        repositoryRoot,
        specifier,
        workspacePackageDirectories: input.workspacePackageDirectories,
      })
      /** @type {Map<string, string[]>} */
      const specifierConditionSets = new Map()

      for (const resolution of resolutions) {
        if (resolution.conditions.length > 0) {
          specifierConditionSets.set(resolution.conditions.join("\0"), resolution.conditions)
        }
      }

      if (specifierConditionSets.size > 0) {
        conditionGroups.set(`${current.target}\0${specifier}`, [...specifierConditionSets.values()])
      }

      for (const resolution of resolutions) {
        const conditions = mergeUserConditions(current.conditions, resolution.conditions)

        probeWithoutAddons ||= resolution.probeWithoutAddons
        probeWithoutRequireModule ||= resolution.probeWithoutRequireModule

        if (resolution.target !== null) {
          pending.push({ conditions, target: resolution.target })
        }
      }
    }
  }

  return {
    conditionSets: combineConditionSetGroups(...conditionGroups.values()),
    probeWithoutAddons,
    probeWithoutRequireModule,
  }
}

/** @param {string} file @returns {string[]} */
function listRuntimeImportSpecifiers(file) {
  const sourceFile = createTypeScriptSourceFile(file)
  /** @type {Set<string>} */
  const specifiers = new Set()
  const createRequireBindings = collectCreateRequireBindings(sourceFile)
  const createRequireAliases = collectCreateRequireAliases(sourceFile, createRequireBindings)

  /** @param {import("typescript").Node} node */
  const visit = (node) => {
    if (
      ts.isImportDeclaration(node) &&
      importDeclarationHasRuntimeEdge(node) &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      specifiers.add(node.moduleSpecifier.text)
    } else if (
      ts.isExportDeclaration(node) &&
      exportDeclarationHasRuntimeEdge(node) &&
      node.moduleSpecifier !== undefined &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      specifiers.add(node.moduleSpecifier.text)
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      !node.isTypeOnly &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      const specifier = readStaticModuleSpecifier(node.moduleReference.expression)

      if (specifier !== null) {
        specifiers.add(specifier)
      }
    } else if (ts.isCallExpression(node)) {
      const isStaticLoader =
        node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) &&
          isUnshadowedIdentifierLoader(node.expression, createRequireAliases)) ||
        isInlineCreateRequireLoader(node.expression, createRequireBindings) ||
        isUnshadowedModuleRequire(node.expression)

      if (isStaticLoader) {
        const specifier = readStaticModuleSpecifier(node.arguments[0])

        if (specifier !== null) {
          specifiers.add(specifier)
        }
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return [...specifiers]
}

/** @param {import("typescript").ImportDeclaration} declaration */
function importDeclarationHasRuntimeEdge(declaration) {
  const clause = declaration.importClause

  if (clause === undefined) {
    return true
  }

  if (clause.phaseModifier === ts.SyntaxKind.TypeKeyword) {
    return false
  }

  if (clause.name !== undefined || clause.namedBindings === undefined) {
    return true
  }

  if (ts.isNamespaceImport(clause.namedBindings)) {
    return true
  }

  return (
    clause.namedBindings.elements.length === 0 ||
    clause.namedBindings.elements.some((element) => !element.isTypeOnly)
  )
}

/** @param {import("typescript").ExportDeclaration} declaration */
function exportDeclarationHasRuntimeEdge(declaration) {
  if (declaration.isTypeOnly) {
    return false
  }

  if (declaration.exportClause === undefined || ts.isNamespaceExport(declaration.exportClause)) {
    return true
  }

  return (
    declaration.exportClause.elements.length === 0 ||
    declaration.exportClause.elements.some((element) => !element.isTypeOnly)
  )
}

/**
 * @param {import("typescript").SourceFile} sourceFile
 * @returns {{
 *   factoryIdentifiers: Map<string, Set<import("typescript").Node>>
 *   factoryObjects: Map<string, Set<import("typescript").Node>>
 * }}
 */
function collectCreateRequireBindings(sourceFile) {
  /** @type {Map<string, Set<import("typescript").Node>>} */
  const factoryIdentifiers = new Map()
  /** @type {Map<string, Set<import("typescript").Node>>} */
  const factoryObjects = new Map()

  /**
   * @param {Map<string, Set<import("typescript").Node>>} bindings
   * @param {import("typescript").Identifier} identifier
   * @param {import("typescript").Node} [declaration]
   */
  const addBinding = (bindings, identifier, declaration = identifier) => {
    const declarations = bindings.get(identifier.text) ?? new Set()
    declarations.add(declaration)
    bindings.set(identifier.text, declarations)
  }

  for (const statement of sourceFile.statements) {
    if (
      ts.isImportEqualsDeclaration(statement) &&
      !statement.isTypeOnly &&
      ts.isExternalModuleReference(statement.moduleReference) &&
      ["module", "node:module"].includes(
        readStaticModuleSpecifier(statement.moduleReference.expression) ?? ""
      )
    ) {
      addBinding(factoryObjects, statement.name, statement)
      continue
    }

    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteralLike(statement.moduleSpecifier) ||
      !["module", "node:module"].includes(statement.moduleSpecifier.text) ||
      statement.importClause === undefined ||
      statement.importClause.phaseModifier === ts.SyntaxKind.TypeKeyword
    ) {
      continue
    }

    const clause = statement.importClause

    if (clause.name !== undefined) {
      addBinding(factoryObjects, clause.name)
    }

    if (clause.namedBindings === undefined) {
      continue
    }

    if (ts.isNamespaceImport(clause.namedBindings)) {
      addBinding(factoryObjects, clause.namedBindings.name)
      continue
    }

    for (const element of clause.namedBindings.elements) {
      if (
        !element.isTypeOnly &&
        (element.propertyName?.text ?? element.name.text) === "createRequire"
      ) {
        addBinding(factoryIdentifiers, element.name)
      }
    }
  }

  /** @param {import("typescript").Node} node */
  const visit = (node) => {
    if (ts.isVariableDeclaration(node) && node.initializer !== undefined) {
      if (isStaticNodeModuleRequireCall(node.initializer)) {
        if (ts.isIdentifier(node.name)) {
          addBinding(factoryObjects, node.name, node)
        } else if (ts.isObjectBindingPattern(node.name)) {
          for (const element of node.name.elements) {
            const importedName =
              element.propertyName === undefined && ts.isIdentifier(element.name)
                ? element.name.text
                : element.propertyName !== undefined
                  ? readStaticPropertyName(element.propertyName)
                  : null

            if (importedName === "createRequire" && ts.isIdentifier(element.name)) {
              addBinding(factoryIdentifiers, element.name, node)
            }
          }
        }
      } else if (ts.isIdentifier(node.name)) {
        const receiver = readCreateRequireReceiver(node.initializer)

        if (
          receiver !== null &&
          ts.isCallExpression(receiver) &&
          isStaticNodeModuleRequireCall(receiver)
        ) {
          addBinding(factoryIdentifiers, node.name, node)
        }
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return { factoryIdentifiers, factoryObjects }
}

/**
 * @param {import("typescript").SourceFile} sourceFile
 * @param {{
 *   factoryIdentifiers: Map<string, Set<import("typescript").Node>>
 *   factoryObjects: Map<string, Set<import("typescript").Node>>
 * }} bindings
 * @returns {Map<string, Array<{ declaration: import("typescript").VariableDeclaration, end: number, start: number }>>}
 */
function collectCreateRequireAliases(sourceFile, bindings) {
  /** @type {Array<{ conditional: boolean, declaration: import("typescript").VariableDeclaration, expression: import("typescript").Expression, start: number }>} */
  const events = []
  /** @type {Map<string, Array<{ declaration: import("typescript").VariableDeclaration, end: number, start: number }>>} */
  const aliases = new Map()

  /** @param {import("typescript").Node} node */
  const visit = (node) => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer !== undefined
    ) {
      events.push({
        conditional: isConditionallyExecuted(node, node),
        declaration: node,
        expression: node.initializer,
        start: node.end,
      })
    } else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isIdentifier(node.left)
    ) {
      const declaration = findAssignedVariableDeclaration(node.left, sourceFile)

      if (declaration !== null) {
        const assignmentScope = readExecutionScope(node)
        const declarationScope = readExecutionScope(declaration)

        if (assignmentScope === declarationScope) {
          events.push({
            conditional: isConditionallyExecuted(node, declaration),
            declaration,
            expression: node.right,
            start: node.end,
          })
        } else if (ts.isFunctionLike(assignmentScope)) {
          const assignmentIsConditional = isConditionallyExecutedInScope(node, assignmentScope)

          for (const invocation of listStaticallyBoundFunctionInvocations(assignmentScope)) {
            events.push({
              conditional:
                assignmentIsConditional || isConditionallyExecuted(invocation, declaration),
              declaration,
              expression: node.right,
              start: invocation.end,
            })
          }
        }
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  events.sort((left, right) => left.start - right.start)

  /** @type {Map<import("typescript").VariableDeclaration, { declaration: import("typescript").VariableDeclaration, end: number, start: number }>} */
  const activeRanges = new Map()

  for (const event of events) {
    const activeRange = activeRanges.get(event.declaration)

    if (activeRange !== undefined && !event.conditional) {
      activeRange.end = event.start
      activeRanges.delete(event.declaration)
    }

    const isAlias =
      (ts.isCallExpression(event.expression) &&
        isCreateRequireFactory(event.expression.expression, bindings)) ||
      (ts.isIdentifier(event.expression) && isUnshadowedIdentifierLoader(event.expression, aliases))

    if (
      isAlias &&
      ts.isIdentifier(event.declaration.name) &&
      activeRanges.get(event.declaration) === undefined
    ) {
      const range = {
        declaration: event.declaration,
        end: Number.POSITIVE_INFINITY,
        start: event.start,
      }
      const ranges = aliases.get(event.declaration.name.text) ?? []
      ranges.push(range)
      aliases.set(event.declaration.name.text, ranges)
      activeRanges.set(event.declaration, range)
    }
  }

  return aliases
}

/**
 * @param {import("typescript").Node} node
 * @param {import("typescript").VariableDeclaration} declaration
 */
function isConditionallyExecuted(node, declaration) {
  return isConditionallyExecutedInScope(node, readExecutionScope(declaration))
}

/**
 * @param {import("typescript").Node} node
 * @param {import("typescript").FunctionLikeDeclaration | import("typescript").SourceFile} executionScope
 */
function isConditionallyExecutedInScope(node, executionScope) {
  for (let current = node; ; current = current.parent) {
    const parent = current.parent

    if (ts.isSourceFile(parent) || ts.isFunctionLike(parent)) {
      return parent !== executionScope
    }

    if (
      (ts.isIfStatement(parent) &&
        (current === parent.thenStatement || current === parent.elseStatement)) ||
      (ts.isConditionalExpression(parent) &&
        (current === parent.whenTrue || current === parent.whenFalse)) ||
      ((ts.isForStatement(parent) ||
        ts.isForInStatement(parent) ||
        ts.isForOfStatement(parent) ||
        ts.isWhileStatement(parent)) &&
        current === parent.statement) ||
      ts.isCaseClause(parent) ||
      ts.isDefaultClause(parent) ||
      ts.isCatchClause(parent)
    ) {
      return true
    }

    if (
      ts.isBinaryExpression(parent) &&
      current === parent.right &&
      [
        ts.SyntaxKind.AmpersandAmpersandToken,
        ts.SyntaxKind.BarBarToken,
        ts.SyntaxKind.QuestionQuestionToken,
      ].includes(parent.operatorToken.kind)
    ) {
      return true
    }
  }
}

/**
 * @param {import("typescript").Node} node
 * @returns {import("typescript").FunctionLikeDeclaration | import("typescript").SourceFile}
 */
function readExecutionScope(node) {
  for (let current = node.parent; ; current = current.parent) {
    if (ts.isSourceFile(current) || ts.isFunctionLike(current)) {
      return current
    }
  }
}

/**
 * @param {import("typescript").Identifier} identifier
 * @param {import("typescript").SourceFile} sourceFile
 * @returns {import("typescript").VariableDeclaration | null}
 */
function findAssignedVariableDeclaration(identifier, sourceFile) {
  /** @type {import("typescript").VariableDeclaration | null} */
  let match = null

  /** @param {import("typescript").Node} node */
  const visit = (node) => {
    if (
      match === null &&
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === identifier.text &&
      variableDeclarationScopesIdentifier(node, identifier) &&
      !isIdentifierShadowed(identifier, new Set([node]))
    ) {
      match = node
      return
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  return match
}

/**
 * @param {import("typescript").VariableDeclaration} declaration
 * @param {import("typescript").Identifier} identifier
 */
function variableDeclarationScopesIdentifier(declaration, identifier) {
  const declarationList = declaration.parent

  if (!ts.isVariableDeclarationList(declarationList)) {
    return false
  }

  /** @type {import("typescript").Node} */
  let scope

  if ((declarationList.flags & ts.NodeFlags.BlockScoped) !== 0) {
    const parent = declarationList.parent
    scope = ts.isVariableStatement(parent) ? parent.parent : parent
  } else {
    scope = declarationList.parent

    while (!ts.isFunctionLike(scope) && !ts.isSourceFile(scope)) {
      scope = scope.parent
    }
  }

  for (let current = identifier.parent; ; current = current.parent) {
    if (current === scope) {
      return true
    }

    if (ts.isSourceFile(current)) {
      return false
    }
  }
}

/**
 * @param {import("typescript").Identifier} identifier
 * @param {Map<string, Array<{ declaration: import("typescript").VariableDeclaration, end: number, start: number }>>} createRequireAliases
 */
function isUnshadowedIdentifierLoader(identifier, createRequireAliases) {
  if (identifier.text === "require") {
    return !isIdentifierShadowed(identifier)
  }

  const position = identifier.getStart()
  const activeRanges = createRequireAliases
    .get(identifier.text)
    ?.filter(
      (range) =>
        (position >= range.start && position < range.end) ||
        isLoaderCapturedBeforeRange(identifier, range)
    )

  return (
    activeRanges !== undefined &&
    activeRanges.length > 0 &&
    !isIdentifierShadowed(identifier, new Set(activeRanges.map((range) => range.declaration)))
  )
}

/**
 * @param {import("typescript").Identifier} identifier
 * @param {{ declaration: import("typescript").VariableDeclaration, end: number, start: number }} range
 */
function isLoaderCapturedBeforeRange(identifier, range) {
  if (
    identifier.getStart() >= range.start ||
    !variableDeclarationScopesIdentifier(range.declaration, identifier)
  ) {
    return false
  }

  for (let current = identifier.parent; !ts.isSourceFile(current); current = current.parent) {
    if (!ts.isFunctionLike(current)) {
      continue
    }

    const functionContainsDeclaration =
      current.getStart() <= range.declaration.getStart() && current.end >= range.declaration.end

    return (
      !functionContainsDeclaration &&
      current.end <= range.start &&
      isFunctionInvokedDuringRange(current, range)
    )
  }

  return false
}

/**
 * @param {import("typescript").FunctionLikeDeclaration} functionLike
 * @param {{ declaration: import("typescript").VariableDeclaration, end: number, start: number }} range
 */
function isFunctionInvokedDuringRange(functionLike, range) {
  return listStaticallyBoundFunctionInvocations(functionLike).some(
    (invocation) => invocation.getStart() >= range.start && invocation.getStart() < range.end
  )
}

/**
 * @param {import("typescript").FunctionLikeDeclaration} functionLike
 * @returns {import("typescript").CallExpression[]}
 */
function listStaticallyBoundFunctionInvocations(functionLike) {
  const seenExecutionPoints = new Set()
  /** @type {import("typescript").CallExpression[]} */
  const executionPoints = []
  const immediateInvocation = readImmediatelyInvokedFunctionCall(functionLike)
  const invocations =
    immediateInvocation === null
      ? listRawStaticallyBoundFunctionInvocations(functionLike)
      : [immediateInvocation]

  for (const invocation of invocations) {
    for (const executionPoint of listReachableInvocationExecutionPoints(invocation, new Set())) {
      if (!seenExecutionPoints.has(executionPoint)) {
        seenExecutionPoints.add(executionPoint)
        executionPoints.push(executionPoint)
      }
    }
  }

  return executionPoints.sort((left, right) => left.getStart() - right.getStart())
}

/**
 * @param {import("typescript").FunctionLikeDeclaration} functionLike
 * @returns {import("typescript").CallExpression[]}
 */
function listRawStaticallyBoundFunctionInvocations(functionLike) {
  const bindingRanges = collectStaticallyBoundFunctionBindingRanges(functionLike)

  if (bindingRanges.size === 0) {
    return []
  }

  /** @type {import("typescript").CallExpression[]} */
  const invocations = []

  /** @param {import("typescript").Node} node */
  const visit = (node) => {
    const invokedIdentifier = ts.isCallExpression(node)
      ? readInvokedFunctionIdentifier(node.expression)
      : null

    if (
      invokedIdentifier !== null &&
      isActiveFunctionBindingIdentifier(invokedIdentifier, bindingRanges)
    ) {
      invocations.push(node)
      return
    }

    ts.forEachChild(node, visit)
  }

  visit(functionLike.getSourceFile())
  return invocations
}

/**
 * @param {import("typescript").CallExpression} invocation
 * @param {Set<import("typescript").FunctionLikeDeclaration>} visitedScopes
 * @returns {import("typescript").CallExpression[]}
 */
function listReachableInvocationExecutionPoints(invocation, visitedScopes) {
  const executionScope = readExecutionScope(invocation)

  if (ts.isSourceFile(executionScope)) {
    return [invocation]
  }

  if (visitedScopes.has(executionScope)) {
    return []
  }

  const nextVisitedScopes = new Set(visitedScopes)
  nextVisitedScopes.add(executionScope)
  const immediateInvocation = readImmediatelyInvokedFunctionCall(executionScope)
  const parentInvocations =
    immediateInvocation === null
      ? listRawStaticallyBoundFunctionInvocations(executionScope)
      : [immediateInvocation]

  return parentInvocations.flatMap((parentInvocation) =>
    listReachableInvocationExecutionPoints(parentInvocation, nextVisitedScopes)
  )
}

/**
 * @param {import("typescript").FunctionLikeDeclaration} functionLike
 * @returns {import("typescript").CallExpression | null}
 */
function readImmediatelyInvokedFunctionCall(functionLike) {
  /** @type {import("typescript").Node} */
  let current = functionLike

  while (ts.isParenthesizedExpression(current.parent)) {
    current = current.parent
  }

  const parent = current.parent

  if (ts.isCallExpression(parent) && parent.expression === current) {
    return parent
  }

  const invocationMethod = ts.isPropertyAccessExpression(parent)
    ? parent.expression === current
      ? parent.name.text
      : null
    : ts.isElementAccessExpression(parent) && parent.expression === current
      ? readStaticModuleSpecifier(parent.argumentExpression)
      : null

  if (invocationMethod !== "call" && invocationMethod !== "apply") {
    return null
  }

  /** @type {import("typescript").Node} */
  let callTarget = parent

  while (ts.isParenthesizedExpression(callTarget.parent)) {
    callTarget = callTarget.parent
  }

  const invocation = callTarget.parent
  return ts.isCallExpression(invocation) && invocation.expression === callTarget ? invocation : null
}

/**
 * @param {import("typescript").FunctionLikeDeclaration} functionLike
 * @returns {Map<string, Array<{ declaration: import("typescript").FunctionDeclaration | import("typescript").VariableDeclaration, end: number, start: number }>>}
 */
function collectStaticallyBoundFunctionBindingRanges(functionLike) {
  const rootBinding = readFunctionBinding(functionLike)

  if (rootBinding === null) {
    return new Map()
  }

  /** @type {Map<string, Array<{ declaration: import("typescript").FunctionDeclaration | import("typescript").VariableDeclaration, end: number, start: number }>>} */
  const bindingRanges = new Map()
  const rootRange = {
    declaration: rootBinding.declaration,
    end: Number.POSITIVE_INFINITY,
    start: ts.isFunctionDeclaration(rootBinding.declaration) ? 0 : rootBinding.declaration.end,
  }
  bindingRanges.set(rootBinding.name, [rootRange])

  /** @type {Array<{ conditional: boolean, declaration: import("typescript").VariableDeclaration, expression: import("typescript").Expression, start: number }>} */
  const events = []
  const sourceFile = functionLike.getSourceFile()

  /** @param {import("typescript").Node} node */
  const visit = (node) => {
    if (
      ts.isVariableDeclaration(node) &&
      node !== rootBinding.declaration &&
      ts.isIdentifier(node.name) &&
      node.initializer !== undefined
    ) {
      events.push({
        conditional: isConditionallyExecuted(node, node),
        declaration: node,
        expression: node.initializer,
        start: node.end,
      })
    } else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isIdentifier(node.left)
    ) {
      const declaration = findAssignedVariableDeclaration(node.left, sourceFile)

      if (declaration !== null && readExecutionScope(node) === readExecutionScope(declaration)) {
        events.push({
          conditional: isConditionallyExecuted(node, declaration),
          declaration,
          expression: node.right,
          start: node.end,
        })
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)
  events.sort((left, right) => left.start - right.start)

  /** @type {Map<import("typescript").VariableDeclaration, { declaration: import("typescript").VariableDeclaration, end: number, start: number }>} */
  const activeRanges = new Map()

  if (ts.isVariableDeclaration(rootBinding.declaration)) {
    activeRanges.set(rootBinding.declaration, rootRange)
  }

  for (const event of events) {
    const activeRange = activeRanges.get(event.declaration)

    if (activeRange !== undefined && !event.conditional) {
      activeRange.end = event.start
      activeRanges.delete(event.declaration)
    }

    const identifier = readParenthesizedIdentifier(event.expression)
    const isAlias =
      identifier !== null && isActiveFunctionBindingIdentifier(identifier, bindingRanges)

    if (
      isAlias &&
      ts.isIdentifier(event.declaration.name) &&
      activeRanges.get(event.declaration) === undefined
    ) {
      const range = {
        declaration: event.declaration,
        end: Number.POSITIVE_INFINITY,
        start: event.start,
      }
      const ranges = bindingRanges.get(event.declaration.name.text) ?? []
      ranges.push(range)
      bindingRanges.set(event.declaration.name.text, ranges)
      activeRanges.set(event.declaration, range)
    }
  }

  return bindingRanges
}

/**
 * @param {import("typescript").Identifier} identifier
 * @param {Map<string, Array<{ declaration: import("typescript").FunctionDeclaration | import("typescript").VariableDeclaration, end: number, start: number }>>} bindingRanges
 */
function isActiveFunctionBindingIdentifier(identifier, bindingRanges) {
  const position = identifier.getStart()
  const activeRanges = bindingRanges
    .get(identifier.text)
    ?.filter((range) => position >= range.start && position < range.end)

  return (
    activeRanges?.some(
      (range) =>
        functionBindingScopesIdentifier(range.declaration, identifier) &&
        !isIdentifierShadowed(identifier, new Set([range.declaration]))
    ) === true
  )
}

/**
 * @param {import("typescript").Expression} expression
 * @returns {import("typescript").Identifier | null}
 */
function readParenthesizedIdentifier(expression) {
  let current = expression

  while (ts.isParenthesizedExpression(current)) {
    current = current.expression
  }

  return ts.isIdentifier(current) ? current : null
}

/**
 * @param {import("typescript").LeftHandSideExpression} expression
 * @returns {import("typescript").Identifier | null}
 */
function readInvokedFunctionIdentifier(expression) {
  if (ts.isIdentifier(expression)) {
    return expression
  }

  if (
    ts.isPropertyAccessExpression(expression) &&
    ["apply", "call"].includes(expression.name.text) &&
    ts.isIdentifier(expression.expression)
  ) {
    return expression.expression
  }

  return ts.isElementAccessExpression(expression) &&
    ["apply", "call"].includes(readStaticModuleSpecifier(expression.argumentExpression) ?? "") &&
    ts.isIdentifier(expression.expression)
    ? expression.expression
    : null
}

/**
 * @param {import("typescript").FunctionLikeDeclaration} functionLike
 * @returns {{ declaration: import("typescript").FunctionDeclaration | import("typescript").VariableDeclaration, name: string } | null}
 */
function readFunctionBinding(functionLike) {
  if (ts.isFunctionDeclaration(functionLike) && functionLike.name !== undefined) {
    return { declaration: functionLike, name: functionLike.name.text }
  }

  const parent = functionLike.parent

  return ts.isVariableDeclaration(parent) &&
    parent.initializer === functionLike &&
    ts.isIdentifier(parent.name)
    ? { declaration: parent, name: parent.name.text }
    : null
}

/**
 * @param {import("typescript").FunctionDeclaration | import("typescript").VariableDeclaration} declaration
 * @param {import("typescript").Identifier} identifier
 */
function functionBindingScopesIdentifier(declaration, identifier) {
  if (ts.isVariableDeclaration(declaration)) {
    return variableDeclarationScopesIdentifier(declaration, identifier)
  }

  const scope = declaration.parent

  for (let current = identifier.parent; ; current = current.parent) {
    if (current === scope) {
      return true
    }

    if (ts.isSourceFile(current)) {
      return false
    }
  }
}

/**
 * @param {import("typescript").LeftHandSideExpression} expression
 * @param {{
 *   factoryIdentifiers: Map<string, Set<import("typescript").Node>>
 *   factoryObjects: Map<string, Set<import("typescript").Node>>
 * }} bindings
 */
function isCreateRequireFactory(expression, bindings) {
  if (ts.isIdentifier(expression)) {
    const declarations = bindings.factoryIdentifiers.get(expression.text)
    return declarations !== undefined && !isIdentifierShadowed(expression, declarations)
  }

  const receiver = readCreateRequireReceiver(expression)

  if (receiver !== null && ts.isIdentifier(receiver)) {
    const declarations = bindings.factoryObjects.get(receiver.text)
    return declarations !== undefined && !isIdentifierShadowed(receiver, declarations)
  }

  return (
    receiver !== null && ts.isCallExpression(receiver) && isStaticNodeModuleRequireCall(receiver)
  )
}

/**
 * @param {import("typescript").Node} expression
 * @returns {import("typescript").Expression | null}
 */
function readCreateRequireReceiver(expression) {
  return ts.isPropertyAccessExpression(expression)
    ? expression.name.text === "createRequire"
      ? expression.expression
      : null
    : ts.isElementAccessExpression(expression) &&
        readStaticModuleSpecifier(expression.argumentExpression) === "createRequire"
      ? expression.expression
      : null
}

/** @param {import("typescript").Node} expression @returns {boolean} */
function isStaticNodeModuleRequireCall(expression) {
  if (
    !ts.isCallExpression(expression) ||
    !ts.isIdentifier(expression.expression) ||
    expression.expression.text !== "require" ||
    isIdentifierShadowed(expression.expression)
  ) {
    return false
  }

  const specifier = readStaticModuleSpecifier(expression.arguments[0])
  return specifier === "module" || specifier === "node:module"
}

/** @param {import("typescript").PropertyName} name @returns {string | null} */
function readStaticPropertyName(name) {
  return ts.isIdentifier(name) || ts.isStringLiteralLike(name) || ts.isNumericLiteral(name)
    ? name.text
    : null
}

/**
 * @param {import("typescript").LeftHandSideExpression} expression
 * @param {{
 *   factoryIdentifiers: Map<string, Set<import("typescript").Node>>
 *   factoryObjects: Map<string, Set<import("typescript").Node>>
 * }} bindings
 */
function isInlineCreateRequireLoader(expression, bindings) {
  return ts.isCallExpression(expression) && isCreateRequireFactory(expression.expression, bindings)
}

/** @param {import("typescript").LeftHandSideExpression} expression */
function isUnshadowedModuleRequire(expression) {
  const receiver = ts.isPropertyAccessExpression(expression)
    ? expression.name.text === "require"
      ? expression.expression
      : null
    : ts.isElementAccessExpression(expression) &&
        readStaticModuleSpecifier(expression.argumentExpression) === "require"
      ? expression.expression
      : null

  return (
    receiver !== null &&
    ts.isIdentifier(receiver) &&
    receiver.text === "module" &&
    !isIdentifierShadowed(receiver)
  )
}

/**
 * @param {import("typescript").Identifier} identifier
 * @param {ReadonlySet<import("typescript").Node>} [ignoredDeclarations]
 */
function isIdentifierShadowed(identifier, ignoredDeclarations = new Set()) {
  /** @type {import("typescript").Node} */
  let scope = identifier.parent

  for (;;) {
    if (ts.isFunctionLike(scope)) {
      if (
        scope.parameters.some((parameter) =>
          bindingNameContains(parameter.name, identifier.text)
        ) ||
        ((ts.isFunctionDeclaration(scope) || ts.isFunctionExpression(scope)) &&
          scope.name?.text === identifier.text) ||
        scopeContainsHoistedVar(scope, identifier.text, ignoredDeclarations)
      ) {
        return true
      }
    } else if (
      ts.isCatchClause(scope) &&
      scope.variableDeclaration !== undefined &&
      bindingNameContains(scope.variableDeclaration.name, identifier.text) === true
    ) {
      return true
    } else if (
      (ts.isForStatement(scope) || ts.isForInStatement(scope) || ts.isForOfStatement(scope)) &&
      scope.initializer !== undefined &&
      ts.isVariableDeclarationList(scope.initializer) &&
      scope.initializer.declarations.some(
        (declaration) =>
          !ignoredDeclarations.has(declaration) &&
          bindingNameContains(declaration.name, identifier.text)
      )
    ) {
      return true
    }

    if (ts.isSourceFile(scope) || ts.isBlock(scope)) {
      if (
        ts.isSourceFile(scope) &&
        scopeContainsHoistedVar(scope, identifier.text, ignoredDeclarations)
      ) {
        return true
      }

      for (const statement of scope.statements) {
        if (statementDeclaresName(statement, identifier.text, ignoredDeclarations)) {
          return true
        }
      }
    } else if (ts.isCaseBlock(scope)) {
      for (const clause of scope.clauses) {
        for (const statement of clause.statements) {
          if (statementDeclaresName(statement, identifier.text, ignoredDeclarations)) {
            return true
          }
        }
      }
    }

    if (ts.isSourceFile(scope)) {
      break
    }

    scope = scope.parent
  }

  return false
}

/**
 * @param {import("typescript").FunctionLikeDeclaration | import("typescript").SourceFile} scope
 * @param {string} name
 * @param {ReadonlySet<import("typescript").Node>} ignoredDeclarations
 */
function scopeContainsHoistedVar(scope, name, ignoredDeclarations) {
  const body = ts.isSourceFile(scope) ? scope : scope.body

  if (body === undefined) {
    return false
  }

  let found = false

  /** @param {import("typescript").Node} node */
  const visit = (node) => {
    if (found || (node !== body && ts.isFunctionLike(node))) {
      return
    }

    if (
      ts.isVariableDeclarationList(node) &&
      (node.flags & ts.NodeFlags.BlockScoped) === 0 &&
      node.declarations.some(
        (declaration) =>
          !ignoredDeclarations.has(declaration) && bindingNameContains(declaration.name, name)
      )
    ) {
      found = true
      return
    }

    ts.forEachChild(node, visit)
  }

  visit(body)
  return found
}

/**
 * @param {import("typescript").Statement} statement
 * @param {string} name
 * @param {ReadonlySet<import("typescript").Node>} ignoredDeclarations
 */
function statementDeclaresName(statement, name, ignoredDeclarations) {
  if (ts.isVariableStatement(statement)) {
    return statement.declarationList.declarations.some(
      (declaration) =>
        !ignoredDeclarations.has(declaration) && bindingNameContains(declaration.name, name)
    )
  }

  if (
    (ts.isFunctionDeclaration(statement) ||
      ts.isClassDeclaration(statement) ||
      ts.isEnumDeclaration(statement)) &&
    statement.name?.text === name &&
    !ignoredDeclarations.has(statement) &&
    !ignoredDeclarations.has(statement.name)
  ) {
    return true
  }

  if (ts.isImportEqualsDeclaration(statement)) {
    return (
      statement.name.text === name &&
      !ignoredDeclarations.has(statement) &&
      !ignoredDeclarations.has(statement.name)
    )
  }

  if (!ts.isImportDeclaration(statement) || statement.importClause === undefined) {
    return false
  }

  const clause = statement.importClause

  if (clause.phaseModifier === ts.SyntaxKind.TypeKeyword) {
    return false
  }

  if (clause.name?.text === name && !ignoredDeclarations.has(clause.name)) {
    return true
  }

  if (clause.namedBindings === undefined) {
    return false
  }

  if (ts.isNamespaceImport(clause.namedBindings)) {
    return (
      clause.namedBindings.name.text === name && !ignoredDeclarations.has(clause.namedBindings.name)
    )
  }

  return clause.namedBindings.elements.some(
    (element) =>
      !element.isTypeOnly && element.name.text === name && !ignoredDeclarations.has(element.name)
  )
}

/** @param {import("typescript").BindingName} binding @param {string} name */
function bindingNameContains(binding, name) {
  return ts.isIdentifier(binding)
    ? binding.text === name
    : binding.elements.some(
        (element) => !ts.isOmittedExpression(element) && bindingNameContains(element.name, name)
      )
}

/** @param {import("typescript").Expression | undefined} expression */
function readStaticModuleSpecifier(expression) {
  return expression !== undefined &&
    (ts.isStringLiteralLike(expression) || ts.isNoSubstitutionTemplateLiteral(expression))
    ? expression.text
    : null
}

/** @param {import("typescript").PropertyName} name */
function readPropertyName(name) {
  return ts.isIdentifier(name) || ts.isStringLiteralLike(name) || ts.isNumericLiteral(name)
    ? name.text
    : null
}

/** @param {string} file */
function createTypeScriptSourceFile(file) {
  const extension = path.extname(file)
  const scriptKind =
    extension === ".tsx"
      ? ts.ScriptKind.TSX
      : extension === ".ts" || extension === ".mts" || extension === ".cts"
        ? ts.ScriptKind.TS
        : extension === ".jsx"
          ? ts.ScriptKind.JSX
          : ts.ScriptKind.JS

  return ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    scriptKind
  )
}

/**
 * @param {{
 *   importer: string
 *   repositoryRoot: string
 *   specifier: string
 *   workspacePackageDirectories: Map<string, string>
 * }} input
 * @returns {string[]}
 */
function resolveRepositoryImport(input) {
  return [
    ...new Set(
      resolveRepositoryImportConditionally(input).flatMap((resolution) =>
        resolution.target === null ? [] : [resolution.target]
      )
    ),
  ]
}

/**
 * @typedef {{
 *   conditions: string[]
 *   probeWithoutAddons: boolean
 *   probeWithoutRequireModule: boolean
 *   target: string | null
 * }} ConditionalRepositoryResolution
 */

/**
 * @param {{
 *   importer: string
 *   repositoryRoot: string
 *   specifier: string
 *   workspacePackageDirectories: Map<string, string>
 * }} input
 * @returns {ConditionalRepositoryResolution[]}
 */
function resolveRepositoryImportConditionally(input) {
  return resolveRepositoryImportConditionallyWithAliases(input, new Set())
}

/**
 * @param {{
 *   importer: string
 *   repositoryRoot: string
 *   specifier: string
 *   workspacePackageDirectories: Map<string, string>
 * }} input
 * @param {Set<string>} seenAliases
 * @returns {ConditionalRepositoryResolution[]}
 */
function resolveRepositoryImportConditionallyWithAliases(input, seenAliases) {
  if (input.specifier.startsWith(".")) {
    const target = resolveRelativeModuleSpecifier(input.importer, input.specifier)
    return target === null
      ? []
      : [
          {
            conditions: [],
            probeWithoutAddons: false,
            probeWithoutRequireModule: false,
            target,
          },
        ]
  }

  if (path.isAbsolute(input.specifier) || /^file:/i.test(input.specifier)) {
    const target = resolveAbsoluteModuleSpecifier(input.importer, input.specifier)

    return target !== null && isRepositoryModule(input.repositoryRoot, target)
      ? [
          {
            conditions: [],
            probeWithoutAddons: false,
            probeWithoutRequireModule: false,
            target,
          },
        ]
      : []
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

    const mappingUsesNodeAddons = hasPackageMappingCondition(resolvedImport.value, "node-addons")
    const mappingUsesRequireModule = hasPackageMappingCondition(resolvedImport.value, "module-sync")
    const nextSeenAliases = new Set(seenAliases).add(aliasKey)
    /** @type {ConditionalRepositoryResolution[]} */
    const resolutions = []

    for (const mappingTarget of listConditionedPackageMappingTargets(
      resolvedImport.value,
      packageDirectory,
      "imports"
    )) {
      const substitutedTarget =
        resolvedImport.pattern === null
          ? mappingTarget.target
          : mappingTarget.target.replaceAll("*", resolvedImport.pattern)

      if (substitutedTarget.startsWith(".")) {
        const target = resolveModuleFile(
          resolvePackageExportTarget(packageDirectory, substitutedTarget)
        )
        resolutions.push({
          conditions: mappingTarget.conditions,
          probeWithoutAddons: mappingUsesNodeAddons,
          probeWithoutRequireModule: mappingUsesRequireModule,
          target,
        })
        continue
      }

      const nestedResolutions = resolveRepositoryImportConditionallyWithAliases(
        { ...input, specifier: substitutedTarget },
        nextSeenAliases
      )

      if (nestedResolutions.length === 0) {
        if (
          mappingTarget.conditions.length > 0 ||
          mappingUsesNodeAddons ||
          mappingUsesRequireModule
        ) {
          resolutions.push({
            conditions: mappingTarget.conditions,
            probeWithoutAddons: mappingUsesNodeAddons,
            probeWithoutRequireModule: mappingUsesRequireModule,
            target: null,
          })
        }
        continue
      }

      for (const nested of nestedResolutions) {
        resolutions.push({
          conditions: mergeUserConditions(mappingTarget.conditions, nested.conditions),
          probeWithoutAddons: mappingUsesNodeAddons || nested.probeWithoutAddons,
          probeWithoutRequireModule: mappingUsesRequireModule || nested.probeWithoutRequireModule,
          target: nested.target,
        })
      }
    }

    return uniqueConditionalRepositoryResolutions(resolutions)
  }

  const packageName = packageSpecifierName(input.specifier)
  const packageDirectory = input.workspacePackageDirectories.get(packageName)

  if (packageDirectory === undefined) {
    return []
  }

  const packageJson = readRecord(readJson(path.join(packageDirectory, "package.json")))
  const exportsMap = normalizePackageExports(packageJson?.exports)
  const suffix = input.specifier.slice(packageName.length)
  const entrypoint = suffix.length === 0 ? "." : `.${suffix}`
  const resolvedExport = resolvePackageMapping(exportsMap, entrypoint)

  if (resolvedExport === null) {
    return []
  }

  const mappingUsesNodeAddons = hasPackageMappingCondition(resolvedExport.value, "node-addons")
  const mappingUsesRequireModule = hasPackageMappingCondition(resolvedExport.value, "module-sync")
  const resolutions = listConditionedPackageMappingTargets(
    resolvedExport.value,
    packageDirectory,
    "exports"
  ).map((mappingTarget) => {
    const substitutedTarget =
      resolvedExport.pattern === null
        ? mappingTarget.target
        : mappingTarget.target.replaceAll("*", resolvedExport.pattern)
    const target = resolveModuleFile(
      resolvePackageExportTarget(packageDirectory, substitutedTarget)
    )

    return {
      conditions: mappingTarget.conditions,
      probeWithoutAddons: mappingUsesNodeAddons,
      probeWithoutRequireModule: mappingUsesRequireModule,
      target,
    }
  })

  return uniqueConditionalRepositoryResolutions(resolutions)
}

/**
 * @param {unknown} value
 * @param {string} packageDirectory
 * @param {"exports" | "imports"} mappingKind
 * @returns {Array<{ conditions: string[], target: string }>}
 */
function listConditionedPackageMappingTargets(value, packageDirectory, mappingKind) {
  /** @type {Map<string, { conditions: string[], target: string }>} */
  const targets = new Map()

  for (const conditions of [[], ...listUserExportConditionSets(value)]) {
    for (const mode of ["source", "production"]) {
      for (const moduleKind of ["import", "require"]) {
        for (const nodeAddonsEnabled of [true, false]) {
          for (const requireModuleEnabled of [true, false]) {
            const target = resolvePackageMappingTarget(
              value,
              mode,
              packageDirectory,
              conditions,
              moduleKind,
              mappingKind,
              nodeAddonsEnabled,
              requireModuleEnabled
            )

            if (target !== null) {
              targets.set(`${conditions.join("\0")}\0${target}`, { conditions, target })
            }
          }
        }
      }
    }
  }

  return [...targets.values()]
}

/**
 * @param {ConditionalRepositoryResolution[]} resolutions
 * @returns {ConditionalRepositoryResolution[]}
 */
function uniqueConditionalRepositoryResolutions(resolutions) {
  /** @type {Map<string, ConditionalRepositoryResolution>} */
  const unique = new Map()

  for (const resolution of resolutions) {
    const key = `${resolution.conditions.join("\0")}\0${String(resolution.probeWithoutAddons)}\0${String(resolution.probeWithoutRequireModule)}\0${resolution.target ?? ""}`
    unique.set(key, resolution)
  }

  return [...unique.values()]
}

/** @param {...string[]} conditionSets @returns {string[]} */
function mergeUserConditions(...conditionSets) {
  return [...new Set(conditionSets.flat())].sort((left, right) => left.localeCompare(right))
}

/** @param {string} importer @param {string} specifier */
function resolveRelativeModuleSpecifier(importer, specifier) {
  try {
    const targetUrl = new URL(specifier, pathToFileURL(importer))
    return targetUrl.protocol === "file:" ? resolveModuleFile(fileURLToPath(targetUrl)) : null
  } catch {
    return null
  }
}

/** @param {string} importer @param {string} specifier */
function resolveAbsoluteModuleSpecifier(importer, specifier) {
  try {
    const targetUrl = new URL(specifier, pathToFileURL(importer))
    return targetUrl.protocol === "file:" ? resolveModuleFile(fileURLToPath(targetUrl)) : null
  } catch {
    return null
  }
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
    .sort((left, right) => {
      const leftPrefixLength = left.key.indexOf("*")
      const rightPrefixLength = right.key.indexOf("*")

      return rightPrefixLength - leftPrefixLength || right.key.length - left.key.length
    })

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

  const relativeTarget = path.relative(realpathSync(repositoryRoot), realpathSync(target))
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
 *   conditions: string[]
 *   contract: EntrypointContract
 *   environment: NodeJS.ProcessEnv
 *   mode: "production" | "source"
 *   moduleKind: "import" | "require"
 *   nodeAddonsEnabled: boolean
 *   probeTimeoutMs: number
 *   providerDependencies: string[]
 *   providerDependencyRoots: Array<{ dependency: string, root: string }>
 *   repositoryRoot: string
 *   requireModuleEnabled: boolean
 *   target: string
 * }} input
 * @returns {import("node:child_process").SpawnSyncReturns<string> & { completed: boolean }}
 */
function runImportProbe({
  classifiedNonRuntimeFreeSpecifiers,
  classifiedNonRuntimeFreeRootTargets,
  classifiedNonRuntimeFreeTargets,
  conditions,
  contract,
  environment,
  mode,
  moduleKind,
  nodeAddonsEnabled,
  probeTimeoutMs,
  providerDependencies,
  providerDependencyRoots,
  repositoryRoot,
  requireModuleEnabled,
  target,
}) {
  const conditionParts = [
    moduleKind === "require" ? "require" : null,
    nodeAddonsEnabled ? null : "no-addons",
    requireModuleEnabled ? null : "no-require-module",
    ...conditions,
  ].filter((value) => value !== null)
  const condition = conditionParts.length === 0 ? null : conditionParts.join(",")
  const violationDirectory = mkdtempSync(path.join(tmpdir(), "runtime-free-probe-"))
  const completionFile = path.join(violationDirectory, "completed")
  const violationFile = path.join(violationDirectory, "violations.jsonl")

  try {
    const exceptions = new Set(contract.exceptions.map((exception) => exception.dependency))
    const denyHook = createDenyHook({
      classifiedNonRuntimeFreeSpecifiers,
      classifiedNonRuntimeFreeRootTargets: classifiedNonRuntimeFreeRootTargets.map(canonicalPath),
      classifiedNonRuntimeFreeTargets: classifiedNonRuntimeFreeTargets.map(canonicalPath),
      condition,
      entrypoint: contract.entrypoint,
      exceptions: [...exceptions],
      mode,
      packageDirectory: canonicalPath(contract.packageDirectory),
      packageName: contract.packageName,
      providerDependencies,
      providerDependencyRoots: providerDependencyRoots.map(({ dependency, root }) => ({
        dependency,
        root: canonicalPath(root),
      })),
      repositoryRoot,
      violationFile,
      workspace: contract.workspace,
    })
    const entrypoint = JSON.stringify(
      entrypointSpecifier(contract.packageName, contract.entrypoint)
    )
    const probeSource = `
      ${
        moduleKind === "require"
          ? `const { createRequire } = await import("node:module")\n      createRequire(import.meta.url)(${entrypoint})`
          : `await import(${entrypoint})`
      }
      const { writeFileSync } = await import("node:fs")
      writeFileSync(${JSON.stringify(completionFile)}, "completed\\n", "utf8")
    `
    const extension = path.extname(target)
    const args = []

    if (mode === "production") {
      args.push("--conditions=production")
    }

    if (!nodeAddonsEnabled) {
      args.push("--no-addons")
    }

    if (!requireModuleEnabled) {
      args.push("--no-require-module")
    }

    for (const activeCondition of conditions) {
      args.push(`--conditions=${activeCondition}`)
    }

    args.push("--import", denyHook)

    if (mode === "source" && sourceExtensions.has(extension)) {
      args.push(
        "--import",
        path.join(repositoryRoot, "packages/harness/node_modules/tsx/dist/loader.mjs")
      )
    }

    args.push("--input-type=module", "--eval", probeSource)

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
 *   condition: string | null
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
    condition: input.condition,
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
 *   condition: string | null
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
    condition: input.condition,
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
 *   condition: string | null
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
        const specifierExcepted = exceptions.has(specifier)

        if ((classifiedPublicSpecifier || directProviderDependency) && !specifierExcepted) {
          const diagnostic = {
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            condition: ${JSON.stringify(input.condition)},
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
        const packageOwned =
          packageRelative !== null &&
          packageRelative !== "" &&
          !packageRelative.startsWith("../") &&
          !path.isAbsolute(packageRelative) &&
          !packageRelative.startsWith("node_modules/") &&
          !packageRelative.includes("/node_modules/")
        const classifiedRuntimeBoundary =
          resolvedPath !== null &&
          (classifiedNonRuntimeFreeRootTargets.has(resolvedPath) ||
            classifiedNonRuntimeFreeTargets.has(resolvedPath))
        const localRuntimeBoundary =
          packageOwned &&
          (/(?:^|\\/)(?:env(?:\\/index)?|default-service)\\.(?:[cm]?[jt]sx?)$/.test(packageRelative) ||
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
          !specifierExcepted &&
          !exceptions.has(dependencyKey) &&
          (providerDependency !== null || classifiedRuntimeBoundary || localRuntimeBoundary)
        ) {
          const diagnostic = {
            code: "RUNTIME_FREE_DEPENDENCY_EDGE",
            condition: ${JSON.stringify(input.condition)},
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
      condition: readString(diagnostic.condition),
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
function processFailureStatus(result) {
  if (result.status !== null) {
    return `Process exited with status ${String(result.status)}.`
  }

  if (result.signal !== null) {
    return `Process terminated by signal ${result.signal}.`
  }

  return "Process failed before reporting an exit status."
}

/**
 * @param {{
 *   code: string
 *   condition?: string | null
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
    condition: input.condition ?? null,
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

/** @param {string} target */
function canonicalPath(target) {
  try {
    return realpathSync.native(target)
  } catch {
    return path.resolve(target)
  }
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

/** @param {string} directory @returns {string[]} */
function walkPackageExportFiles(directory) {
  if (!existsSync(directory)) {
    return []
  }

  return readdirSync(directory).flatMap((entry) => {
    if (entry === "node_modules") {
      return []
    }

    const absolutePath = path.join(directory, entry)
    const stat = statSync(absolutePath)
    return stat.isDirectory() ? walkPackageExportFiles(absolutePath) : [absolutePath]
  })
}
