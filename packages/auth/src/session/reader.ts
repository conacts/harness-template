import type { db as databaseClient } from "@repo/db/client"
import { member } from "@repo/db/schema"
import { and, eq } from "drizzle-orm"

import type { SessionMembershipReader } from "./resolve.js"

export type SessionMembershipDatabase = typeof databaseClient

export function createSessionMembershipReader(
  database: SessionMembershipDatabase
): SessionMembershipReader {
  return {
    async findMembership(input) {
      const rows = await database
        .select({
          id: member.id,
          organizationId: member.organizationId,
          role: member.role,
          userId: member.userId,
        })
        .from(member)
        .where(
          and(eq(member.organizationId, input.organizationId), eq(member.userId, input.userId))
        )
        .limit(1)

      return rows[0] ?? null
    },
  }
}
