export async function listAuditActionsForOrganizationStep(
  organizationId: string
): Promise<string[]> {
  const { pool } = await import("@repo/db/client")
  const result = await pool.query<{ action: string }>(
    'select "action" from "audit_event" where "organization_id" = $1 order by "created_at" asc',
    [organizationId]
  )

  return result.rows.map((row) => row.action)
}
