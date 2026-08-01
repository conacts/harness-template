import { z } from "zod"

import { providerDelete, providerRequest } from "./http.js"
import type { PreviewEnvironmentProvider } from "./types.js"

const variablesSchema = z.object({
  envs: z.array(z.object({ id: z.string(), key: z.string() })),
})

export const createVercelPreviewEnvironmentProvider = ({
  projectId,
  teamId,
  token,
}: {
  projectId: string
  teamId: string
  token: string
}): PreviewEnvironmentProvider => {
  const url = (version: "v9" | "v10", path = "") => {
    const value = new URL(
      `${version}/projects/${encodeURIComponent(projectId)}/env${path}`,
      "https://api.vercel.com/"
    )
    value.searchParams.set("teamId", teamId)
    return value
  }
  const authorization = { Authorization: `Bearer ${token}` }

  return {
    async listVariables(gitBranch) {
      const requestUrl = url("v10")
      requestUrl.searchParams.set("gitBranch", gitBranch)
      const value = await providerRequest({
        init: { headers: authorization },
        operation: "List Vercel preview variables",
        parse: (body) => variablesSchema.parse(body),
        url: requestUrl,
      })
      return value.envs
    },
    async upsertVariable({ gitBranch, key, sensitive, value }) {
      const requestUrl = url("v10")
      requestUrl.searchParams.set("upsert", "true")
      await providerRequest({
        init: {
          body: JSON.stringify({
            comment: "Managed by the harness preview database lifecycle.",
            gitBranch,
            key,
            target: ["preview"],
            type: sensitive ? "sensitive" : "encrypted",
            value,
          }),
          headers: { ...authorization, "Content-Type": "application/json" },
          method: "POST",
        },
        operation: `Upsert Vercel preview variable ${key}`,
        parse: () => undefined,
        url: requestUrl,
      })
    },
    async deleteVariable(variableId) {
      await providerDelete({
        init: { headers: authorization, method: "DELETE" },
        notFoundIsSuccess: true,
        operation: "Delete Vercel preview variable",
        url: url("v9", `/${encodeURIComponent(variableId)}`),
      })
    },
  }
}
