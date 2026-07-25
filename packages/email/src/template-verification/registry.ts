import { createElement, type ComponentType, type ReactElement } from "react"

import {
  OrganizationInvitationEmail,
  organizationInvitationEmailFixture,
} from "../templates/organization-invitation-content.js"
import { WelcomeEmail, welcomeEmailFixture } from "../templates/welcome.js"

type PreviewableEmailTemplateComponent<Props extends object> = ComponentType<Props> & {
  readonly PreviewProps: NoInfer<Props>
}

export type PublicEmailTemplateDefinition = {
  readonly component: unknown
  readonly createElement: () => ReactElement
  readonly exportName: `${string}Email`
  readonly fixture: object
  readonly getPreviewProps: () => object
  readonly id: string
  readonly requiredValues: () => readonly string[]
}

export function definePublicEmailTemplate<Props extends object>(definition: {
  readonly component: PreviewableEmailTemplateComponent<Props>
  readonly exportName: `${string}Email`
  readonly fixture: NoInfer<Props>
  readonly id: string
  readonly requiredValues: (fixture: NoInfer<Props>) => readonly string[]
}): PublicEmailTemplateDefinition {
  return {
    component: definition.component,
    createElement: () => createElement(definition.component, definition.fixture),
    exportName: definition.exportName,
    fixture: definition.fixture,
    getPreviewProps: () => definition.component.PreviewProps,
    id: definition.id,
    requiredValues: () => definition.requiredValues(definition.fixture),
  }
}

export const publicEmailTemplateRegistry = [
  definePublicEmailTemplate({
    component: OrganizationInvitationEmail,
    exportName: "OrganizationInvitationEmail",
    fixture: organizationInvitationEmailFixture,
    id: "organization-invitation",
    requiredValues: (fixture) => [
      fixture.acceptUrl,
      fixture.expiresAt,
      fixture.inviterName,
      fixture.organizationName,
      fixture.role,
      "Accept invitation",
    ],
  }),
  definePublicEmailTemplate({
    component: WelcomeEmail,
    exportName: "WelcomeEmail",
    fixture: welcomeEmailFixture,
    id: "welcome",
    requiredValues: (fixture) => [
      fixture.name,
      fixture.productName ?? "Harness Template",
      "workspace is ready",
    ],
  }),
] as const satisfies readonly PublicEmailTemplateDefinition[]
