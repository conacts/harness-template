import type { MemberInsert } from "../../schema/index.js"
import { nextFactoryId } from "./ids.js"

export type { MemberInsert } from "../../schema/index.js"

export function buildMember(
  input: Pick<MemberInsert, "organizationId" | "userId"> &
    Partial<Omit<MemberInsert, "organizationId" | "userId">>
): MemberInsert {
  const { organizationId, userId, ...overrides } = input

  return {
    id: nextFactoryId("member"),
    organizationId,
    role: "member",
    userId,
    ...overrides,
  }
}
