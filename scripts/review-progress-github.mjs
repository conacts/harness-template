import { spawnSync } from "node:child_process"
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import {
  ReviewProgressValidationError,
  hashReviewProgressValue,
  isPlainObject,
  repositoryPattern,
  sha1Pattern,
} from "./review-progress-shared.mjs"

const reviewThreadsQuery = `query($owner:String!,$name:String!,$number:Int!,$endCursor:String){
  repository(owner:$owner,name:$name){
    pullRequest(number:$number){
      reviewThreads(first:100,after:$endCursor){
        nodes{
          id isResolved isOutdated path line startLine diffSide
          comments(first:100){
            nodes{databaseId author{login} body createdAt updatedAt url commit{oid}}
            pageInfo{hasNextPage}
          }
        }
        pageInfo{hasNextPage endCursor}
      }
    }
  }
}`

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
 * @param {unknown} value
 * @param {string} description
 * @returns {Record<string, unknown>[]}
 */
function flattenRestPages(value, description) {
  if (!Array.isArray(value) || !value.every((page) => Array.isArray(page))) {
    throw new ReviewProgressValidationError([
      `authenticated GitHub ${description} pagination was incomplete or malformed`,
    ])
  }
  const entries = value.flat()
  if (!entries.every(isPlainObject)) {
    throw new ReviewProgressValidationError([
      `authenticated GitHub ${description} entries were incomplete or malformed`,
    ])
  }
  return entries
}

/** @param {Record<string, unknown>} entry */
function actorLogin(entry) {
  return isPlainObject(entry.user) && typeof entry.user.login === "string" ? entry.user.login : null
}

/** @param {unknown} value */
function normalizeReviewThreads(value) {
  if (!Array.isArray(value)) {
    throw new ReviewProgressValidationError([
      "authenticated GitHub review-thread pagination was incomplete or malformed",
    ])
  }
  const threads = []
  for (const page of value) {
    const data = isPlainObject(page) && isPlainObject(page.data) ? page.data : undefined
    const repository = isPlainObject(data?.repository) ? data.repository : undefined
    const pullRequest = isPlainObject(repository?.pullRequest) ? repository.pullRequest : undefined
    const reviewThreads = isPlainObject(pullRequest?.reviewThreads)
      ? pullRequest.reviewThreads
      : undefined
    const nodes = reviewThreads?.nodes
    if (!Array.isArray(nodes) || !nodes.every(isPlainObject)) {
      throw new ReviewProgressValidationError([
        "authenticated GitHub review-thread pagination was incomplete or malformed",
      ])
    }
    for (const thread of nodes) {
      const commentsContainer = isPlainObject(thread.comments) ? thread.comments : undefined
      const comments = commentsContainer?.nodes
      if (
        !Array.isArray(comments) ||
        !comments.every(isPlainObject) ||
        !isPlainObject(commentsContainer?.pageInfo) ||
        commentsContainer.pageInfo.hasNextPage !== false
      ) {
        throw new ReviewProgressValidationError([
          "authenticated GitHub review-thread comments were incomplete or malformed",
        ])
      }
      threads.push({
        id: thread.id,
        isResolved: thread.isResolved,
        isOutdated: thread.isOutdated,
        path: thread.path,
        line: thread.line,
        startLine: thread.startLine,
        diffSide: thread.diffSide,
        comments: comments.map((comment) => ({
          databaseId: comment.databaseId,
          author:
            isPlainObject(comment.author) && typeof comment.author.login === "string"
              ? comment.author.login
              : null,
          body: comment.body,
          createdAt: comment.createdAt,
          updatedAt: comment.updatedAt,
          url: comment.url,
          commit:
            isPlainObject(comment.commit) && typeof comment.commit.oid === "string"
              ? comment.commit.oid
              : null,
        })),
      })
    }
  }
  return threads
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

  if (!isPlainObject(pullRequest) || !isPlainObject(pullRequest.head)) {
    throw new ReviewProgressValidationError([
      "authenticated GitHub review metadata was incomplete or malformed",
    ])
  }
  const [owner, name] = identity.repository.split("/")
  const filesPages = readGitHubJson(
    [
      "--method",
      "GET",
      "--paginate",
      "--slurp",
      `repos/${identity.repository}/pulls/${String(identity.pullRequest)}/files?per_page=100`,
    ],
    "changed files"
  )
  const reviewPages = readGitHubJson(
    [
      "--method",
      "GET",
      "--paginate",
      "--slurp",
      `repos/${identity.repository}/pulls/${String(identity.pullRequest)}/reviews?per_page=100`,
    ],
    "pull request reviews"
  )
  const threadPages = readGitHubJson(
    [
      "graphql",
      "--paginate",
      "--slurp",
      "-f",
      `query=${reviewThreadsQuery}`,
      "-F",
      `owner=${String(owner)}`,
      "-F",
      `name=${String(name)}`,
      "-F",
      `number=${String(identity.pullRequest)}`,
    ],
    "review threads"
  )
  const checkRunPages = readGitHubJson(
    [
      "--method",
      "GET",
      "--paginate",
      "--slurp",
      `repos/${identity.repository}/commits/${String(pullRequest.head.sha)}/check-runs?per_page=100`,
    ],
    "check runs"
  )
  const combinedStatus = readGitHubJson(
    [
      "--method",
      "GET",
      `repos/${identity.repository}/commits/${String(pullRequest.head.sha)}/status?per_page=100`,
    ],
    "commit statuses"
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
    !pages.every((page) => Array.isArray(page)) ||
    !isPlainObject(combinedStatus) ||
    !Array.isArray(combinedStatus.statuses)
  ) {
    throw new ReviewProgressValidationError([
      "authenticated GitHub review metadata was incomplete or malformed",
    ])
  }

  const comments = flattenRestPages(pages, "pull request comments")
  const files = flattenRestPages(filesPages, "changed files")
  const reviews = flattenRestPages(reviewPages, "pull request reviews")
  if (!Array.isArray(checkRunPages) || !checkRunPages.every(isPlainObject)) {
    throw new ReviewProgressValidationError([
      "authenticated GitHub check-run pagination was incomplete or malformed",
    ])
  }
  const checkRuns = checkRunPages.flatMap((page) => {
    if (!Array.isArray(page.check_runs) || !page.check_runs.every(isPlainObject)) {
      throw new ReviewProgressValidationError([
        "authenticated GitHub check-run pagination was incomplete or malformed",
      ])
    }
    return page.check_runs
  })
  const statuses = combinedStatus.statuses
  if (!statuses.every(isPlainObject)) {
    throw new ReviewProgressValidationError([
      "authenticated GitHub commit statuses were incomplete or malformed",
    ])
  }
  const nonMarkerComments = comments.filter(
    (comment) =>
      typeof comment.body !== "string" ||
      !/<!--\s*codex-review-progress(?:-part)?\b/u.test(comment.body)
  )
  const providerSnapshotHashes = {
    changed_files: hashReviewProgressValue(
      files.map((file) => ({
        sha: file.sha,
        filename: file.filename,
        status: file.status,
        previousFilename: file.previous_filename ?? null,
        additions: file.additions,
        deletions: file.deletions,
        changes: file.changes,
        patch: file.patch ?? null,
      }))
    ),
    pr_comments: hashReviewProgressValue(
      nonMarkerComments.map((comment) => ({
        id: comment.id,
        author: actorLogin(comment),
        body: comment.body,
        createdAt: comment.created_at,
        updatedAt: comment.updated_at,
      }))
    ),
    reviews: hashReviewProgressValue(
      reviews.map((review) => ({
        id: review.id,
        nodeId: review.node_id,
        author: actorLogin(review),
        state: review.state,
        body: review.body,
        commitId: review.commit_id,
        submittedAt: review.submitted_at,
      }))
    ),
    review_threads: hashReviewProgressValue(normalizeReviewThreads(threadPages)),
    checks: hashReviewProgressValue({
      checkRuns: checkRuns.map((check) => ({
        id: check.id,
        name: check.name,
        status: check.status,
        conclusion: check.conclusion,
        startedAt: check.started_at,
        completedAt: check.completed_at,
        detailsUrl: check.details_url,
        externalId: check.external_id,
        app: isPlainObject(check.app) && typeof check.app.slug === "string" ? check.app.slug : null,
      })),
      statuses: statuses.map((status) => ({
        id: status.id,
        context: status.context,
        state: status.state,
        description: status.description,
        targetUrl: status.target_url,
        createdAt: status.created_at,
        updatedAt: status.updated_at,
        creator: actorLogin({ user: status.creator }),
      })),
    }),
  }

  return {
    repository: identity.repository,
    pullRequest: identity.pullRequest,
    baseSha: pullRequest.base.sha,
    headSha: pullRequest.head.sha,
    pullRequestAuthor: { login: pullRequest.user.login },
    providerSnapshotHashes,
    comments: comments.map((comment) => {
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
