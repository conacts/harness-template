import { Effect } from "effect"
import { Command } from "effect/unstable/cli"

import {
  resolveHarnessContextEffect,
  resolveHarnessResourceLeaseRequestEffect,
} from "../context.js"
import { HarnessContextResolveError } from "../errors.js"
import { migrateHarnessResourceLeaseEffect } from "../resource-registry/index.js"
import { writeHarnessRuntimeFilesEffect } from "../setup.js"

type ResourcesCliOptions = {
  readonly cwd: string
  readonly env: NodeJS.ProcessEnv
  readonly resourceRegistryPath?: string
  readonly stdout: {
    write(chunk: string): unknown
  }
}

type SetExitCode = (exitCode: number) => Effect.Effect<void>

export function makeHarnessResourcesCommand(
  options: ResourcesCliOptions,
  setExitCode: SetExitCode
) {
  const migrate = Command.make("migrate", {}, () =>
    Effect.flatMap(runResourcesMigrateEffect(options), () => setExitCode(0))
  ).pipe(
    Command.withDescription(
      "Deliberately replace this worktree lease and rewrite generated runtime state"
    )
  )

  return Command.make("resources").pipe(
    Command.withDescription("Manage current worktree resource ownership"),
    Command.withSubcommands([migrate])
  )
}

const runResourcesMigrateEffect = Effect.fn("harness.cli.resources.migrate")(function* (
  options: ResourcesCliOptions
) {
  const contextOptions = {
    cwd: options.cwd,
    env: options.env,
    resourceRegistryPath: options.resourceRegistryPath,
  }
  const request = yield* resolveHarnessResourceLeaseRequestEffect(contextOptions)
  const migration = yield* migrateHarnessResourceLeaseEffect(request).pipe(
    Effect.mapError((cause) => new HarnessContextResolveError({ cause }))
  )
  const context = yield* resolveHarnessContextEffect(contextOptions)
  const setup = yield* writeHarnessRuntimeFilesEffect(context)

  yield* Effect.sync(() => {
    options.stdout.write(
      `${JSON.stringify(
        {
          changed: migration.changed,
          lease: {
            id: migration.lease.leaseId,
            ports: migration.lease.ports,
            previousId: migration.previousLeaseId,
          },
          paths: {
            resourceLease: setup.paths.resourceLease,
            resourceRegistry: setup.paths.resourceRegistry,
            resolvedEnv: setup.paths.resolvedEnv,
            workspaceJson: setup.paths.workspaceJson,
          },
          workspace: {
            slug: setup.workspace.slug,
            source: setup.workspace.source,
          },
        },
        null,
        2
      )}\n`
    )
  })
})
