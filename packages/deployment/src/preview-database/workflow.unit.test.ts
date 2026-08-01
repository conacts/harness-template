import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"
import { parse } from "yaml"
import { z } from "zod"

const workflowSchema = z.object({
  jobs: z.object({
    lifecycle: z.object({
      if: z.string(),
      permissions: z.never().optional(),
      steps: z.array(
        z.object({
          name: z.string(),
          run: z.string().optional(),
          uses: z.string().optional(),
          with: z.record(z.string(), z.unknown()).optional(),
        })
      ),
    }),
  }),
  permissions: z.object({ contents: z.literal("read"), "pull-requests": z.literal("read") }),
})

describe("preview database workflow", () => {
  it("executes only trusted base code with least-privilege pull request access", () => {
    const workflow = workflowSchema.parse(
      parse(
        readFileSync(
          new URL("../../../../.github/workflows/preview-database.yml", import.meta.url),
          "utf8"
        )
      )
    )
    const checkout = workflow.jobs.lifecycle.steps.find(
      (step) => step.name === "Checkout trusted lifecycle implementation"
    )
    const lifecycle = workflow.jobs.lifecycle.steps.find(
      (step) => step.name === "Apply lifecycle event"
    )

    expect(workflow.jobs.lifecycle.if).toContain("head.repo.full_name == github.repository")
    expect(checkout?.uses).toBe("actions/checkout@v6")
    expect(checkout?.with?.ref).toContain("pull_request.base.sha")
    expect(lifecycle?.run).toBe('pnpm preview-database "$GITHUB_EVENT_PATH"')
  })
})
