import { spawnSync } from "node:child_process"
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import {
  ReviewProgressValidationError,
  isPlainObject,
  repositoryPattern,
  sha1Pattern,
} from "./review-progress-shared.mjs"

/**
 * @param {string[]} args
 * @param {string} description
 * @returns {unknown}
 */
function readGitHubJson(args, description) {
  const directory = mkdtempSync(join(tmpdir(), "review-progress-gh-"))
  const responsePath = join(directory, "response.json")
  const responseDescriptor = openSync(responsePath, "w")
  let descriptorOpen = true
  /** @type {string} */
  let response

  try {
    const result = spawnSync("gh", ["api", ...args], {
      stdio: ["ignore", responseDescriptor, "ignore"],
    })
    closeSync(responseDescriptor)
    descriptorOpen = false
    if (result.status !== 0) {
      throw new ReviewProgressValidationError([`authenticated GitHub ${description} fetch failed`])
    }
    response = readFileSync(responsePath, "utf8")
  } catch (error) {
    if (error instanceof ReviewProgressValidationError) {
      throw error
    }
    throw new ReviewProgressValidationError([`authenticated GitHub ${description} fetch failed`])
  } finally {
    if (descriptorOpen) {
      closeSync(responseDescriptor)
    }
    rmSync(directory, { recursive: true, force: true })
  }

  try {
    return /** @type {unknown} */ (JSON.parse(response))
  } catch {
    throw new ReviewProgressValidationError([
      `authenticated GitHub ${description} response was not valid JSON`,
    ])
  }
}

/**
 * Fetch the provenance envelope from GitHub instead of accepting identity or
 * current-ref assertions from stdin or a caller-owned file.
 *
 * @param {{ repository: string, pullRequest: number }} identity
 * @returns {import("./review-progress-types.d.ts").ReviewProgressCommentTranscript}
 */
export function loadAuthenticatedReviewProgressTranscript(identity) {
  if (
    !repositoryPattern.test(identity.repository) ||
    !Number.isInteger(identity.pullRequest) ||
    identity.pullRequest <= 0
  ) {
    throw new ReviewProgressValidationError([
      "GitHub review identity must include a normalized repository and positive pull request",
    ])
  }

  const pullRequest = readGitHubJson(
    ["--method", "GET", `repos/${identity.repository}/pulls/${String(identity.pullRequest)}`],
    "pull request metadata"
  )
  const pages = readGitHubJson(
    [
      "--method",
      "GET",
      "--paginate",
      "--slurp",
      `repos/${identity.repository}/issues/${String(identity.pullRequest)}/comments?per_page=100`,
    ],
    "pull request comments"
  )

  if (
    !isPlainObject(pullRequest) ||
    pullRequest.number !== identity.pullRequest ||
    !isPlainObject(pullRequest.user) ||
    typeof pullRequest.user.login !== "string" ||
    !isPlainObject(pullRequest.base) ||
    typeof pullRequest.base.sha !== "string" ||
    !sha1Pattern.test(pullRequest.base.sha) ||
    !isPlainObject(pullRequest.head) ||
    typeof pullRequest.head.sha !== "string" ||
    !sha1Pattern.test(pullRequest.head.sha) ||
    !Array.isArray(pages) ||
    !pages.every((page) => Array.isArray(page))
  ) {
    throw new ReviewProgressValidationError([
      "authenticated GitHub review metadata was incomplete or malformed",
    ])
  }

  return {
    repository: identity.repository,
    pullRequest: identity.pullRequest,
    baseSha: pullRequest.base.sha,
    headSha: pullRequest.head.sha,
    pullRequestAuthor: { login: pullRequest.user.login },
    comments: pages.flat().map((comment) => {
      if (
        !isPlainObject(comment) ||
        (typeof comment.id !== "string" && !Number.isInteger(comment.id)) ||
        !isPlainObject(comment.user) ||
        typeof comment.user.login !== "string" ||
        typeof comment.body !== "string"
      ) {
        throw new ReviewProgressValidationError([
          "authenticated GitHub comment metadata was incomplete or malformed",
        ])
      }
      return {
        id: comment.id,
        author: { login: comment.user.login },
        body: comment.body,
      }
    }),
  }
}
