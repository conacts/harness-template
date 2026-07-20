import { headers } from "next/headers"

import { InvitationAcceptanceCard } from "../../components/invitation-acceptance-card"
import { env } from "../../env"
import { loadApplicationContext } from "../../lib/application-context"
import {
  getInvitationAcceptanceErrorMessage,
  getInvitationId,
} from "../../lib/invitation-acceptance"

export default async function AcceptInvitationPage({
  searchParams,
}: {
  readonly searchParams: Promise<{
    readonly error?: string | string[]
    readonly id?: string | string[]
  }>
}): Promise<React.JSX.Element> {
  const { error, id } = await searchParams
  const invitationId = getInvitationId(id)

  if (!invitationId) {
    return (
      <InvitationAcceptanceCard status="error" errorMessage="This invitation link is invalid." />
    )
  }

  const contextState = await loadApplicationContext((await headers()).get("cookie") ?? "", {
    apiUrl: env.NEXT_PUBLIC_API_URL,
  })

  if (contextState.status === "unauthenticated") {
    return <InvitationAcceptanceCard status="unauthenticated" invitationId={invitationId} />
  }

  if (contextState.status !== "authenticated") {
    return (
      <InvitationAcceptanceCard
        status="error"
        invitationId={invitationId}
        errorMessage="Invitation acceptance is temporarily unavailable. Try again."
      />
    )
  }

  const errorMessage = getInvitationAcceptanceErrorMessage(error)

  if (errorMessage) {
    return (
      <InvitationAcceptanceCard
        status="error"
        invitationId={invitationId}
        errorMessage={errorMessage}
      />
    )
  }

  return <InvitationAcceptanceCard status="ready" invitationId={invitationId} />
}
