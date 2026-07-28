/**
 * @typedef {{ readonly name: string, readonly directory: string }} WorkspaceOwner
 * @typedef {{ readonly workspace: string, readonly task: string }} PlannedTask
 * @typedef {{ readonly affectedWorkspaces: readonly string[], readonly plannedTasks: readonly PlannedTask[] }} TurboPlan
 * @typedef {{ readonly command: string, readonly reason: string }} Recommendation
 * @typedef {{ readonly path: string, readonly reason: string }} ConflictSurface
 * @typedef {{
 *   readonly baseCommit: string,
 *   readonly headCommit: string,
 *   readonly mergeBase: string,
 *   readonly workingTreeOverlayIncluded: boolean,
 *   readonly changedFiles: readonly string[],
 *   readonly committed?: readonly string[],
 *   readonly staged?: readonly string[],
 *   readonly unstaged?: readonly string[],
 *   readonly untracked?: readonly string[],
 * }} GitChangeSet
 * @typedef {{
 *   readonly matches: (file: string) => boolean,
 *   readonly command: string,
 *   readonly reason: string,
 *   readonly documentationSafe?: boolean,
 * }} FocusedCheckRule
 * @typedef {{
 *   readonly exact?: readonly string[],
 *   readonly prefixes?: readonly string[],
 *   readonly suffixes?: readonly string[],
 *   readonly includes?: readonly string[],
 * }} PathMatcherOptions
 */

/** @type {ReadonlyMap<string, string>} */
const CONFLICT_SURFACES = new Map([
  ["AGENTS.md", "Root agent guidance is edited frequently and affects every contributor."],
  ["README.md", "The root repository shape map is a shared documentation surface."],
  ["actions.manifest.ts", "The root action manifest aggregates capabilities from many packages."],
  ["package.json", "The root command and dependency surface is shared by every workspace."],
  ["packages/api/src/app.ts", "The API composition root is a shared route-registration surface."],
  ["packages/api/src/errors.ts", "The API wire-error mapping is shared by every API domain."],
  [
    "packages/api-client/src/openapi.generated.ts",
    "The generated API client changes whenever the shared OpenAPI contract changes.",
  ],
  [
    "packages/api-client/src/openapi.json",
    "The generated OpenAPI document changes whenever the shared API contract changes.",
  ],
  ["pnpm-lock.yaml", "The workspace lockfile is shared by dependency changes across all packages."],
])

/** @type {(file: string) => boolean} */
const isDocumentationPath = pathMatcher({
  exact: ["AGENTS.md", "README.md"],
  prefixes: ["docs/"],
  suffixes: ["/AGENTS.md", "/README.md", ".md"],
})
/** @type {(file: string) => boolean} */
const isWorkspaceContractPath = pathMatcher({
  exact: ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "turbo.json"],
  suffixes: ["/package.json", "/tsconfig.json"],
})
/** @type {(file: string) => boolean} */
const isTopLevelWorkspaceManifestPath = (file) =>
  /^(?:apps|packages)\/[^/]+\/package\.json$/u.test(file)
/** @type {(file: string) => boolean} */
const isWorkspaceProducingGeneratorPath = pathMatcher({
  prefixes: [
    "turbo/generators/templates/package/",
    "turbo/generators/templates/product-domain/package/",
  ],
})
/** @type {(file: string) => boolean} */
const isWorkspaceVerificationPath = (file) =>
  isWorkspaceContractPath(file) || isWorkspaceProducingGeneratorPath(file)
/** @type {(file: string) => boolean} */
const isGeneratorPath = pathMatcher({ prefixes: ["turbo/generators/", "scripts/fixtures/"] })
/** @type {(file: string) => boolean} */
const isApiContractPath = pathMatcher({
  exact: ["actions.manifest.ts"],
  prefixes: ["packages/api/src/", "packages/api-client/src/openapi"],
})
/** @type {(file: string) => boolean} */
const isActionContractPath = pathMatcher({
  exact: ["actions.manifest.ts"],
  prefixes: ["packages/journeys/"],
  suffixes: ["/src/actions.ts"],
})
/** @type {(file: string) => boolean} */
const isActionCatalogSourcePath = pathMatcher({
  exact: ["repository.classification.json", "scripts/actions/coverage-catalog.ts"],
  prefixes: ["apps/cli/src/"],
  suffixes: ["/src/action-surfaces.ts"],
})
/** @type {(file: string) => boolean} */
const isProductToolPath = (file) => /^packages\/[^/]+\/src\/tools\//u.test(file)
/** @type {(file: string) => boolean} */
const isActionVerificationPath = (file) =>
  isActionContractPath(file) ||
  isApiContractPath(file) ||
  isActionCatalogSourcePath(file) ||
  isProductToolPath(file)
/** @type {(file: string) => boolean} */
const isDatabasePath = pathMatcher({
  prefixes: ["packages/db/src/schema/", "packages/db/src/migrations/", "packages/db/drizzle/"],
  includes: ["/migrations/"],
})
/** @type {(file: string) => boolean} */
const isArchitectureContractPath = pathMatcher({
  exact: ["actions.manifest.ts", "pnpm-workspace.yaml", "tsconfig.json", "turbo.json"],
  prefixes: ["turbo/generators/templates/"],
  suffixes: ["/package.json", "/tsconfig.json"],
  includes: ["/repository/transactions/", "/service/transactions/"],
})
/** @type {(file: string) => boolean} */
const isPackageSourcePath = (file) =>
  /^packages\/[^/]+\/src\/.+\.(?:cjs|cts|js|jsx|mjs|mts|ts|tsx)$/u.test(file)
/** @type {(file: string) => boolean} */
const isPackageCapabilityPath = (file) =>
  /^packages\/[^/]+\/src\/(?:audit|queues)(?:\/|$)/u.test(file)
/** @type {(file: string) => boolean} */
const isArchitecturePath = (file) =>
  isArchitectureContractPath(file) || isPackageSourcePath(file) || isPackageCapabilityPath(file)
/** @type {(file: string) => boolean} */
const isSourceCodePath = (file) => /\.(?:cjs|cts|js|jsx|mjs|mts|ts|tsx)$/u.test(file)
/** @type {(file: string) => boolean} */
const isBrowserPath = pathMatcher({
  prefixes: ["apps/app/", "apps/web/"],
  suffixes: [".e2e.test.ts", ".e2e.test.tsx"],
  includes: ["/e2e/"],
})
/** @type {(file: string) => boolean} */
const isRegistryDistributionPath = pathMatcher({
  exact: [
    "distribution.json",
    "registry.json",
    "scripts/check-distribution-policy.ts",
    "scripts/check-registry.ts",
    "scripts/registry-fixture-support.ts",
    "scripts/registry-fixture-support.unit.test.ts",
    "scripts/sync-registry-manifests.ts",
    "turbo/generators/src/registry.ts",
  ],
  prefixes: [
    ".changeset/",
    "registry/",
    "packages/harness/src/distribution-policy/",
    "scripts/fixtures/registry-consumer/",
  ],
  suffixes: ["/registry.json"],
})
/** @type {(file: string) => boolean} */
const isRegistryGraphPath = pathMatcher({
  exact: ["scripts/report-registry-source-graph.ts"],
  prefixes: ["packages/harness/src/registry-source-graph/"],
})
/** @type {(file: string) => boolean} */
const isRegistryClassificationPath = pathMatcher({
  exact: ["repository.classification.json"],
})
/** @type {(file: string) => boolean} */
const isRegistryConsumerPrerequisitePath = pathMatcher({
  prefixes: ["packages/typescript-config/", "packages/vitest-config/"],
})
/** @type {(file: string) => boolean} */
const isRegistryPilotPath = pathMatcher({
  prefixes: [
    "packages/access/",
    "packages/actions/",
    "packages/logger/",
    "packages/queues/",
    "packages/tools/",
  ],
})
/** @type {(file: string) => boolean} */
const matchesDistributionPolicyInputPath = pathMatcher({
  exact: ["distribution.json", "LICENSE", "package.json", "SECURITY.md"],
  suffixes: ["/source-provenance.json"],
})
/** @type {(file: string) => boolean} */
const isDistributionPolicyInputPath = (file) =>
  isTopLevelWorkspaceManifestPath(file) || matchesDistributionPolicyInputPath(file)
/** @type {(file: string) => boolean} */
const isRegistryValidationPath = (file) =>
  isDistributionPolicyInputPath(file) ||
  isRegistryClassificationPath(file) ||
  isRegistryGraphPath(file) ||
  isRegistryPilotPath(file)
/** @type {(file: string) => boolean} */
const isRegistryVerificationPath = (file) =>
  isRegistryClassificationPath(file) ||
  isRegistryConsumerPrerequisitePath(file) ||
  isRegistryDistributionPath(file) ||
  isRegistryGraphPath(file) ||
  isRegistryPilotPath(file)
/** @type {(file: string) => boolean} */
const isDeploymentContainerPath = pathMatcher({
  exact: [
    ".dockerignore",
    "docker-compose.yml",
    "scripts/smoke-self-hosted-runtime.mjs",
    "vercel.json",
  ],
  prefixes: ["Dockerfile", "packages/deployment/", "scripts/container-"],
  suffixes: ["/.dockerignore", "/docker-compose.yaml", "/docker-compose.yml", "/vercel.json"],
  includes: ["/Dockerfile"],
})
/** @type {(file: string) => boolean} */
const isCodexWorktreeSetupPath = pathMatcher({
  prefixes: [".codex/", "scripts/codex/", "packages/harness/src/codex"],
})
/** @type {(file: string) => boolean} */
const isLintConfigPath = pathMatcher({ exact: [".oxlintrc.json"] })
/** @type {(file: string) => boolean} */
const isFormatConfigPath = pathMatcher({ exact: [".oxfmtrc.json"] })
/** @type {(file: string) => boolean} */
const isKnipConfigPath = pathMatcher({ exact: ["knip.json"] })
/** @type {(file: string) => boolean} */
const isRepositoryAutomationPath = pathMatcher({
  exact: [".oxfmtrc.json", ".oxlintrc.json", "knip.json", "package.json", "turbo.json"],
  prefixes: [".github/workflows/", "scripts/"],
})

/** @type {readonly FocusedCheckRule[]} */
const FOCUSED_CHECK_RULES = [
  {
    matches: isWorkspaceVerificationPath,
    command: "pnpm workspace:check",
    reason:
      "A workspace manifest, shared dependency graph, Turbo contract, or workspace-producing generator template changed.",
  },
  {
    matches: isGeneratorPath,
    command: "pnpm generators:check",
    reason: "Generator implementation, templates, or snapshot contracts changed.",
  },
  {
    matches: isApiContractPath,
    command: "pnpm openapi:check",
    reason: "API routes, schemas, or generated client contracts may have changed.",
  },
  {
    matches: isActionVerificationPath,
    command: "pnpm actions:check",
    reason:
      "A capability manifest, public invocation surface, action coverage catalog, or action-to-journey contract changed.",
  },
  {
    matches: isDatabasePath,
    command: "pnpm db:setup",
    reason: "Database schemas or migrations require the isolated worktree database to be current.",
  },
  {
    matches: isDatabasePath,
    command: "pnpm test:int",
    reason: "Database changes need integration coverage against the migrated worktree database.",
  },
  {
    matches: isArchitecturePath,
    command: "pnpm architecture:check",
    reason:
      "Package boundaries, generator templates, transaction layout, audit behavior, or capability folders changed.",
    documentationSafe: true,
  },
  {
    matches: isBrowserPath,
    command: "pnpm test:e2e",
    reason:
      "Browser-facing behavior changed and needs committed end-to-end proof when load-bearing.",
  },
  {
    matches: isRegistryPilotPath,
    command: "pnpm registry:sync",
    reason: "A registry pilot package changed; regenerate its source-derived file inventory first.",
    documentationSafe: true,
  },
  {
    matches: isRegistryValidationPath,
    command: "pnpm registry:validate",
    reason:
      "A distribution policy input or registry pilot package changed; validate its metadata and generated manifest.",
    documentationSafe: true,
  },
  {
    matches: isRegistryVerificationPath,
    command: "pnpm registry:check",
    reason:
      "Registry inventory, distribution policy, or pilot source changed and needs the disposable consumer proof.",
    documentationSafe: true,
  },
  {
    matches: isRegistryVerificationPath,
    command: "pnpm invariants:check:strict",
    reason:
      "Distribution or registry publication surfaces changed and require strict repository invariant enforcement.",
    documentationSafe: true,
  },
  {
    matches: isDeploymentContainerPath,
    command: "pnpm deployment:smoke:self-hosted",
    reason:
      "Deployment or container runtime behavior changed and needs the self-hosted smoke contract.",
  },
  {
    matches: (file) => file.startsWith("packages/journeys/"),
    command: "pnpm --filter @repo/journeys test:e2e",
    reason: "Cross-package journey behavior changed and needs durable API-first end-to-end proof.",
  },
  {
    matches: isCodexWorktreeSetupPath,
    command: "pnpm codex:worktree-setup:test",
    reason: "Codex or worktree setup behavior changed and needs isolated setup-fixture coverage.",
  },
  {
    matches: isLintConfigPath,
    command: "pnpm lint",
    reason: "The repository lint policy changed and must validate the full source surface.",
  },
  {
    matches: isSourceCodePath,
    command: "pnpm lint",
    reason:
      "JavaScript or TypeScript source changed; path-only planning cannot rule out environment-access guardrail changes.",
  },
  {
    matches: isFormatConfigPath,
    command: "pnpm format:check",
    reason: "The repository formatting policy changed and must validate the full source surface.",
  },
  {
    matches: isKnipConfigPath,
    command: "pnpm knip",
    reason: "The repository dependency and dead-code policy changed.",
  },
]

/**
 * @param {readonly unknown[]} values
 * @returns {string[]}
 */
export function sortUniqueStrings(values) {
  /** @type {string[]} */
  const strings = []
  for (const value of values) {
    if (typeof value === "string" && value.length > 0) {
      strings.push(value)
    }
  }
  return [...new Set(strings)].sort(compareStrings)
}

/** @param {string} value */
export function normalizeRepositoryPath(value) {
  return value
    .replaceAll("\\", "/")
    .replace(/^\.\/+/u, "")
    .replace(/\/+/gu, "/")
}

/** @param {string} output */
export function parseNulSeparatedPaths(output) {
  return sortUniqueStrings(output.split("\0").filter(Boolean).map(normalizeRepositoryPath))
}

/** @param {string} output */
export function parseNulSeparatedNameStatus(output) {
  const entries = output.split("\0")
  if (entries.at(-1) === "") {
    entries.pop()
  }

  const paths = []
  for (let index = 0; index < entries.length;) {
    const status = entries[index]
    index += 1
    const statusCode = status.at(0)
    if (statusCode === undefined || !"ACDMRTUXB".includes(statusCode)) {
      throw new Error("Git returned a malformed NUL-separated name-status change set.")
    }

    const pathCount = statusCode === "R" || statusCode === "C" ? 2 : 1
    const changedPaths = entries.slice(index, index + pathCount)
    if (changedPaths.length !== pathCount || changedPaths.some((changedPath) => !changedPath)) {
      throw new Error("Git returned a malformed NUL-separated name-status change set.")
    }

    paths.push(...changedPaths.map(normalizeRepositoryPath))
    index += pathCount
  }

  return sortUniqueStrings(paths)
}

/**
 * @param {readonly string[]} changedFiles
 * @param {readonly WorkspaceOwner[]} workspaceOwners
 */
export function findDirectlyChangedWorkspaces(changedFiles, workspaceOwners) {
  const owners = []
  for (const workspace of workspaceOwners) {
    const prefix = `${normalizeRepositoryPath(workspace.directory)}/`
    if (changedFiles.some((file) => normalizeRepositoryPath(file).startsWith(prefix))) {
      owners.push(workspace.name)
    }
  }
  return sortUniqueStrings(owners)
}

/**
 * @param {readonly string[]} changedFiles
 * @param {readonly WorkspaceOwner[]} workspaceOwners
 */
export function selectDirtyWorkspaces(changedFiles, workspaceOwners) {
  const files = sortUniqueStrings(changedFiles.map(normalizeRepositoryPath))
  const directlyChangedWorkspaces = findDirectlyChangedWorkspaces(files, workspaceOwners)
  const hasUnownedPath = files.some(
    (file) =>
      !workspaceOwners.some((workspace) =>
        file.startsWith(`${normalizeRepositoryPath(workspace.directory)}/`)
      )
  )

  if (!hasUnownedPath) {
    return directlyChangedWorkspaces
  }

  return sortUniqueStrings(workspaceOwners.map((workspace) => workspace.name))
}

/**
 * @param {readonly string[]} changedFiles
 * @param {readonly WorkspaceOwner[]} survivingWorkspaceOwners
 * @param {readonly WorkspaceOwner[]} previousWorkspaceOwners
 * @param {readonly WorkspaceOwner[]} currentWorkspaceOwners
 */
export function selectSurvivingWorkspacesForChangedOwners(
  changedFiles,
  survivingWorkspaceOwners,
  previousWorkspaceOwners,
  currentWorkspaceOwners = survivingWorkspaceOwners
) {
  const files = sortUniqueStrings(changedFiles.map(normalizeRepositoryPath))
  const currentOwnersByDirectory = new Map(
    currentWorkspaceOwners.map((workspace) => [
      normalizeRepositoryPath(workspace.directory),
      workspace.name,
    ])
  )
  const changedOwnerChanged = previousWorkspaceOwners.some((previousWorkspace) => {
    const directory = normalizeRepositoryPath(previousWorkspace.directory)
    return (
      currentOwnersByDirectory.get(directory) !== previousWorkspace.name &&
      files.some((file) => file.startsWith(`${directory}/`))
    )
  })

  return changedOwnerChanged
    ? sortUniqueStrings(survivingWorkspaceOwners.map((workspace) => workspace.name))
    : []
}

/** @param {GitChangeSet} gitChangeSet */
export function collectWorkingTreeOverlayPaths(gitChangeSet) {
  if (!gitChangeSet.workingTreeOverlayIncluded) {
    return []
  }
  return sortUniqueStrings([
    ...(gitChangeSet.staged ?? []),
    ...(gitChangeSet.unstaged ?? []),
    ...(gitChangeSet.untracked ?? []),
  ])
}

/** @param {string} output */
export function parseTurboDryRun(output) {
  const document = parseJsonDocument(output, "Turbo dry-run")
  if (!isUnknownRecord(document)) {
    throw new Error("Turbo dry-run JSON must be an object.")
  }

  const tasks = Array.isArray(document.tasks) ? document.tasks : []
  /** @type {PlannedTask[]} */
  const plannedTasks = []

  for (const task of tasks) {
    if (!isUnknownRecord(task)) {
      continue
    }
    const workspace = typeof task.package === "string" ? task.package : splitTaskId(task.taskId, 0)
    const taskName = typeof task.task === "string" ? task.task : splitTaskId(task.taskId, 1)

    if (workspace !== undefined && taskName !== undefined && workspace !== "//") {
      plannedTasks.push({ workspace, task: taskName })
    }
  }

  /** @type {string[]} */
  const declaredPackages = []
  if (Array.isArray(document.packages)) {
    for (const workspace of document.packages) {
      if (typeof workspace === "string" && workspace !== "//") {
        declaredPackages.push(workspace)
      }
    }
  }

  return {
    affectedWorkspaces: sortUniqueStrings([
      ...declaredPackages,
      ...plannedTasks.map((task) => task.workspace),
    ]),
    plannedTasks: deduplicateAndSortTasks(plannedTasks),
  }
}

/** @param {readonly TurboPlan[]} plans */
export function mergeTurboPlans(plans) {
  return {
    affectedWorkspaces: sortUniqueStrings(plans.flatMap((plan) => plan.affectedWorkspaces)),
    plannedTasks: deduplicateAndSortTasks(plans.flatMap((plan) => plan.plannedTasks)),
  }
}

/**
 * @param {readonly string[]} changedFiles
 * @param {{ readonly baseRef: string, readonly headRef: string }} refs
 */
export function createRecommendations(changedFiles, { baseRef, headRef }) {
  const files = sortUniqueStrings(changedFiles.map(normalizeRepositoryPath))
  /** @type {Recommendation[]} */
  const focusedChecks = []
  /** @type {Recommendation[]} */
  const escalations = []
  const docsOnly = files.length > 0 && files.every(isDocumentationPath)
  const affectedCommand = `pnpm change:check --base ${shellQuote(baseRef)} --head ${shellQuote(headRef)}`

  if (files.length === 0) {
    addRecommendation(
      focusedChecks,
      affectedCommand,
      "No changed paths were detected; confirm the selected ref range remains empty."
    )
  } else if (!docsOnly) {
    addRecommendation(
      focusedChecks,
      affectedCommand,
      "Run dependency-aware typechecks and unit tests for the affected workspace graph."
    )
  }

  if (docsOnly || files.some(isDocumentationPath) || files.some(isTopLevelWorkspaceManifestPath)) {
    addRecommendation(
      focusedChecks,
      "pnpm docs:check",
      "Documentation or repository shape guidance changed."
    )
  }

  for (const rule of FOCUSED_CHECK_RULES) {
    if ((!docsOnly || rule.documentationSafe === true) && files.some(rule.matches)) {
      addRecommendation(focusedChecks, rule.command, rule.reason)
    }
  }

  const unclassifiedPaths = files.filter((file) => !isClassifiedPath(file))
  if (unclassifiedPaths.length > 0) {
    addRecommendation(
      escalations,
      "pnpm ci:pr",
      `Conservative full PR validation is required for unclassified paths: ${unclassifiedPaths.join(", ")}.`
    )
  }
  if (!docsOnly && files.some(isRepositoryAutomationPath)) {
    addRecommendation(
      escalations,
      "pnpm ci:pr",
      "Repository automation or validation code changed, so the source-owned PR gate must validate itself."
    )
  }

  return {
    focusedChecks: sortRecommendations(focusedChecks),
    escalations: sortRecommendations(escalations),
    conflictSurfaces: findConflictSurfaces(files),
  }
}

/** @param {readonly string[]} changedFiles */
export function findConflictSurfaces(changedFiles) {
  /** @type {ConflictSurface[]} */
  const surfaces = []
  for (const file of sortUniqueStrings(changedFiles.map(normalizeRepositoryPath))) {
    const reason = CONFLICT_SURFACES.get(file)
    if (reason !== undefined) {
      surfaces.push({ path: file, reason })
    }
  }
  return surfaces
}

/**
 * @param {{
 *   readonly baseRef: string,
 *   readonly headRef: string,
 *   readonly gitChangeSet: GitChangeSet,
 *   readonly workspaceOwners: readonly WorkspaceOwner[],
 *   readonly dirtyWorkspaces?: readonly string[],
 *   readonly turboPlan: TurboPlan,
 * }} options
 */
export function buildChangePlan({
  baseRef,
  headRef,
  gitChangeSet,
  workspaceOwners,
  dirtyWorkspaces: resolvedDirtyWorkspaces,
  turboPlan,
}) {
  const changedFiles = sortUniqueStrings(gitChangeSet.changedFiles.map(normalizeRepositoryPath))
  const overlayPaths = collectWorkingTreeOverlayPaths(gitChangeSet)
  const directlyChangedWorkspaces = findDirectlyChangedWorkspaces(changedFiles, workspaceOwners)
  const dirtyWorkspaces =
    resolvedDirtyWorkspaces === undefined
      ? selectDirtyWorkspaces(overlayPaths, workspaceOwners)
      : sortUniqueStrings(resolvedDirtyWorkspaces)
  const workingTreeDirty = overlayPaths.length > 0
  const recommendations = createRecommendations(changedFiles, { baseRef, headRef })

  return {
    schemaVersion: 1,
    baseRef,
    headRef,
    baseCommit: gitChangeSet.baseCommit,
    headCommit: gitChangeSet.headCommit,
    mergeBase: gitChangeSet.mergeBase,
    workingTreeOverlayIncluded: gitChangeSet.workingTreeOverlayIncluded,
    workingTreeDirty,
    changedPaths: {
      committed: sortUniqueStrings(gitChangeSet.committed ?? []),
      staged: sortUniqueStrings(gitChangeSet.staged ?? []),
      unstaged: sortUniqueStrings(gitChangeSet.unstaged ?? []),
      untracked: sortUniqueStrings(gitChangeSet.untracked ?? []),
    },
    changedFiles,
    directlyChangedWorkspaces,
    dirtyWorkspaces,
    affectedWorkspaces: sortUniqueStrings([
      ...directlyChangedWorkspaces,
      ...turboPlan.affectedWorkspaces,
    ]),
    plannedTasks: deduplicateAndSortTasks(turboPlan.plannedTasks),
    focusedChecks: recommendations.focusedChecks,
    escalations: recommendations.escalations,
    conflictSurfaces: recommendations.conflictSurfaces,
    exactHeadHandoff: createHandoff(gitChangeSet.headCommit, workingTreeDirty),
  }
}

/**
 * @param {string} headCommit
 * @param {boolean} workingTreeDirty
 */
function createHandoff(headCommit, workingTreeDirty) {
  /** @type {Array<readonly [string, string]>} */
  const commands = workingTreeDirty
    ? [
        ["git commit", "Create the commit whose exact identity will be pushed and signed."],
        ["git push", "Publish the committed head before recording signoff evidence."],
        [
          "pnpm signoff:ci",
          "Run the full source-owned PR gate and sign the already-pushed exact head.",
        ],
      ]
    : [
        ["git push", "Publish the exact commit that will receive signoff evidence."],
        [
          "pnpm signoff:ci",
          "Run the full source-owned PR gate and sign the already-pushed exact head.",
        ],
      ]

  return {
    requiresCommit: workingTreeDirty,
    expectedHead: workingTreeDirty ? null : headCommit,
    commands: commands.map(([command, reason]) => ({ command, reason })),
  }
}

/** @param {readonly PlannedTask[]} tasks */
function deduplicateAndSortTasks(tasks) {
  /** @type {Map<string, PlannedTask>} */
  const uniqueTasks = new Map()
  for (const task of tasks) {
    uniqueTasks.set(`${task.workspace}\0${task.task}`, task)
  }
  return [...uniqueTasks.values()].sort(
    (left, right) =>
      compareStrings(left.workspace, right.workspace) || compareStrings(left.task, right.task)
  )
}

/**
 * @param {unknown} taskId
 * @param {0 | 1} part
 */
function splitTaskId(taskId, part) {
  if (typeof taskId !== "string" || !taskId.includes("#")) {
    return undefined
  }
  const separator = taskId.lastIndexOf("#")
  return part === 0 ? taskId.slice(0, separator) : taskId.slice(separator + 1)
}

/**
 * @param {string} output
 * @param {string} label
 * @returns {unknown}
 */
function parseJsonDocument(output, label) {
  try {
    /** @type {unknown} */
    const document = JSON.parse(output.trim())
    return document
  } catch (error) {
    throw new Error(`${label} did not emit valid JSON.`, { cause: error })
  }
}

/**
 * @param {Recommendation[]} recommendations
 * @param {string} command
 * @param {string} reason
 */
function addRecommendation(recommendations, command, reason) {
  if (!recommendations.some((recommendation) => recommendation.command === command)) {
    recommendations.push({ command, reason })
  }
}

/** @param {Recommendation[]} recommendations */
function sortRecommendations(recommendations) {
  return recommendations.sort(
    (left, right) =>
      compareStrings(recommendationSortKey(left.command), recommendationSortKey(right.command)) ||
      compareStrings(left.reason, right.reason)
  )
}

/** @param {string} command */
function recommendationSortKey(command) {
  if (command === "pnpm registry:sync") {
    return "pnpm registry:0-sync"
  }
  if (command === "pnpm registry:validate") {
    return "pnpm registry:1-validate"
  }
  if (command === "pnpm registry:check") {
    return "pnpm registry:2-check"
  }
  if (command === "pnpm invariants:check:strict") {
    return "pnpm registry:3-invariants-check-strict"
  }
  return command
}

/**
 * @param {PathMatcherOptions} options
 * @returns {(file: string) => boolean}
 */
function pathMatcher({ exact = [], prefixes = [], suffixes = [], includes = [] }) {
  const exactPaths = new Set(exact)
  return (file) =>
    exactPaths.has(file) ||
    prefixes.some((prefix) => file.startsWith(prefix)) ||
    suffixes.some((suffix) => file.endsWith(suffix)) ||
    includes.some((fragment) => file.includes(fragment))
}

/** @param {string} file */
function isClassifiedPath(file) {
  return (
    /^(?:apps|packages)\/[^/]+\//u.test(file) ||
    isDocumentationPath(file) ||
    isRepositoryAutomationPath(file) ||
    FOCUSED_CHECK_RULES.some((rule) => rule.matches(file))
  )
}

/** @param {string} value */
function shellQuote(value) {
  if (/^[A-Za-z0-9_./:@^+-]+$/u.test(value)) {
    return value
  }
  return `'${value.replaceAll("'", "'\\''")}'`
}

/**
 * @param {string} left
 * @param {string} right
 */
function compareStrings(left, right) {
  return left < right ? -1 : left > right ? 1 : 0
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isUnknownRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
