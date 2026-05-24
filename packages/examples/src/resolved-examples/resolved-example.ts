import type { CreateResolvedExampleInput, ResolvedExample } from "./types.js"

export function createResolvedExample(input: CreateResolvedExampleInput): ResolvedExample {
  return {
    createdAt: input.createdAt,
    graph: input.graph,
    id: input.id,
    metadata: {
      cleanupHints: input.cleanupHints ?? [],
      values: input.metadataValues ?? {},
    },
    name: input.name,
  }
}
