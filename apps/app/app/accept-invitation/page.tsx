import { headers } from "next/headers"

import { InvitationAcceptanceCard } from "../../components/invitation-acceptance-card"
import { deploymentRuntime, env } from "../../env"
import { loadApplicationContext } from "../../lib/application-context"
import {
  getInvitationAcceptanceErrorMessage,
  getInvitationId,
} from "../../lib/invitation-acceptance"
import { createServerApiRequestHeaders } from "../../lib/server-api-headers.server"
import { resolveServerRequestClientIp } from "../../lib/request-client-ip.server"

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

  if (invitationId === undefined || invitationId.length === 0) {
    return (
      <InvitationAcceptanceCard status="error" errorMessage="This invitation link is invalid." />
    )
  }

  const requestHeaders = await headers()
  const trustedHeaders = createServerApiRequestHeaders(requestHeaders, {
    clientIp: resolveServerRequestClientIp(requestHeaders, deploymentRuntime.kind),
    includeCookie: false,
    secret: env.INGRESS_RATE_LIMIT_IDENTITY_SECRET,
  })
  const contextState = await loadApplicationContext(requestHeaders.get("cookie") ?? "", {
    apiUrl: env.NEXT_PUBLIC_API_URL,
    trustedHeaders,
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

  if (errorMessage !== undefined && errorMessage.length > 0) {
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
