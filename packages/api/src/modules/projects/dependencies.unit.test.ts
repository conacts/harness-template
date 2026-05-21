import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  createProjectsDependenciesLayer,
  ProjectEventsService,
  ProjectsRepositoryProvider,
} from "./dependencies.js"
import { createNoopProjectEvents } from "./events.js"
import { createInMemoryProjectRepository } from "./testing/index.js"

describe("project dependencies", () => {
  it.effect("provides injected repository and event services", () =>
    Effect.gen(function* () {
      const { repository } = createInMemoryProjectRepository()
      const events = createNoopProjectEvents()
      const dependenciesLayer = createProjectsDependenciesLayer({
        events,
        getRepository: () => repository,
      })

      const resolved = yield* Effect.gen(function* () {
        const repositoryProvider = yield* ProjectsRepositoryProvider
        const eventService = yield* ProjectEventsService

        return {
          eventService,
          repository: yield* repositoryProvider.getRepositoryEffect(),
        }
      }).pipe(Effect.provide(dependenciesLayer))

      assert.strictEqual(resolved.repository, repository)
      assert.strictEqual(resolved.eventService, events)
    })
  )

  it.effect("maps repository resolver failures to project repository errors", () =>
    Effect.gen(function* () {
      const cause = new Error("repository unavailable")
      const dependenciesLayer = createProjectsDependenciesLayer({
        getRepository: () => {
          throw cause
        },
      })

      const error = yield* Effect.gen(function* () {
        const repositoryProvider = yield* ProjectsRepositoryProvider

        return yield* Effect.flip(repositoryProvider.getRepositoryEffect())
      }).pipe(Effect.provide(dependenciesLayer))

      assert.strictEqual(error._tag, "ProjectRepositoryError")
      assert.strictEqual(error.cause, cause)
      assert.strictEqual(error.operation, "resolveProjectRepository")
    })
  )
})
