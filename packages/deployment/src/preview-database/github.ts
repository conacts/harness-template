import { z } from "zod"

import { providerRequest } from "./http.js"
import type { PullRequestProvider } from "./types.js"

const pullRequestSchema = z.object({
  head: z.object({ ref: z.string().min(1) }),
  state: z.enum(["open", "closed"]),
})

export const createGitHubPullRequestProvider = ({
  repository,
  token,
}: {
  repository: string
  token: string
}): PullRequestProvider => ({
  async get(pullRequestNumber) {
    const value = await providerRequest({
      init: {
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
          "X-GitHub-Api-Version": "2022-11-28",
        },
      },
      operation: "Read GitHub pull request lifecycle",
      parse: (body) => pullRequestSchema.parse(body),
      url: new URL(`repos/${repository}/pulls/${pullRequestNumber}`, "https://api.github.com/"),
    })

    return { gitBranch: value.head.ref, open: value.state === "open" }
  },
})
