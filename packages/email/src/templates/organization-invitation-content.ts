import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Link,
  Preview,
  Section,
  Tailwind,
  Text,
} from "react-email"
import { createElement } from "react"

export type OrganizationInvitationEmailProps = {
  readonly acceptUrl: string
  readonly expiresAt: string
  readonly inviterName: string
  readonly organizationName: string
  readonly role: string
}

export function OrganizationInvitationEmail({
  acceptUrl,
  expiresAt,
  inviterName,
  organizationName,
  role,
}: OrganizationInvitationEmailProps) {
  return createElement(
    Tailwind,
    null,
    createElement(
      Html,
      null,
      createElement(Head),
      createElement(Preview, null, `Join ${organizationName} on Harness Template`),
      createElement(
        Body,
        { className: "bg-zinc-50 font-sans" },
        createElement(
          Container,
          { className: "mx-auto py-12" },
          createElement(
            Section,
            { className: "rounded-md bg-white p-8" },
            createElement(
              Heading,
              { className: "m-0 text-2xl text-zinc-950" },
              `You are invited to ${organizationName}`
            ),
            createElement(
              Text,
              { className: "text-zinc-600" },
              `${inviterName} invited you to join as ${role}.`
            ),
            createElement(
              Link,
              {
                className: "inline-block rounded-md bg-zinc-950 px-4 py-3 text-white",
                href: acceptUrl,
              },
              "Accept invitation"
            ),
            createElement(
              Text,
              { className: "mb-0 text-sm text-zinc-500" },
              `This invitation expires at ${expiresAt}.`
            )
          )
        )
      )
    )
  )
}

export const organizationInvitationEmailFixture = {
  acceptUrl: "https://app.example.com/accept-invitation?id=invitation_preview",
  expiresAt: "2030-01-02T12:00:00.000Z",
  inviterName: "Jane Smith",
  organizationName: "Acme",
  role: "member",
} as const satisfies OrganizationInvitationEmailProps

OrganizationInvitationEmail.PreviewProps = organizationInvitationEmailFixture
