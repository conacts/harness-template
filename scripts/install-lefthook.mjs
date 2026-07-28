import { spawnSync } from "node:child_process"

if (
  (process.env.CI !== undefined && process.env.CI.length > 0) ||
  (process.env.VERCEL !== undefined && process.env.VERCEL.length > 0)
) {
  process.stdout.write("Skipping lefthook install outside local development.\n")
  process.exit(0)
}

const gitCheck = spawnSync("git", ["rev-parse", "--is-inside-work-tree"], {
  stdio: "ignore",
})

if (gitCheck.status !== 0) {
  process.stdout.write("Skipping lefthook install: not a Git worktree.\n")
  process.exit(0)
}

const lefthook = spawnSync("lefthook", ["install"], {
  stdio: "inherit",
})

if (lefthook.error?.code === "ENOENT") {
  process.stdout.write("Skipping lefthook install: lefthook binary is not available.\n")
  process.exit(0)
}

process.exit(lefthook.status ?? 1)
