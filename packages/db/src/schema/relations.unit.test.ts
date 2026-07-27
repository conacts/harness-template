import {
  createTableRelationsHelpers,
  extractTablesRelationalConfig,
  normalizeRelation,
} from "drizzle-orm/relations"
import { describe, expect, it } from "vitest"

import * as schema from "./index.js"

const relationalConfig = extractTablesRelationalConfig(schema, createTableRelationsHelpers)

const normalizeExportedRelation = (tableName: string, relationName: string) => {
  const table = relationalConfig.tables[tableName]
  if (!table) {
    throw new Error(`Missing table relation config for ${tableName}`)
  }

  const relation = table.relations[relationName]
  if (!relation) {
    throw new Error(`Missing exported relation ${tableName}.${relationName}`)
  }

  return normalizeRelation(relationalConfig.tables, relationalConfig.tableNamesMap, relation)
}

describe("exported schema relations", () => {
  it("normalizes every exported relation without ambiguity", () => {
    let normalizedRelationCount = 0

    for (const [tableName, table] of Object.entries(relationalConfig.tables)) {
      for (const relationName of Object.keys(table.relations)) {
        expect(
          () => normalizeExportedRelation(tableName, relationName),
          `${tableName}.${relationName}`
        ).not.toThrow()
        normalizedRelationCount += 1
      }
    }

    expect(normalizedRelationCount).toBeGreaterThan(0)
  })

  it("distinguishes session users from session impersonators", () => {
    expect(normalizeExportedRelation("session", "user")).toEqual({
      fields: [schema.session.userId],
      references: [schema.user.id],
    })
    expect(normalizeExportedRelation("session", "impersonator")).toEqual({
      fields: [schema.session.impersonatedBy],
      references: [schema.user.id],
    })
    expect(normalizeExportedRelation("user", "sessions")).toEqual({
      fields: [schema.user.id],
      references: [schema.session.userId],
    })
    expect(normalizeExportedRelation("user", "sessionsImpersonated")).toEqual({
      fields: [schema.user.id],
      references: [schema.session.impersonatedBy],
    })
  })
})
