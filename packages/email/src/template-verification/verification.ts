import { render } from "@react-email/render"
import { Data, Effect } from "effect"

import * as publicTemplateExports from "../templates/index.js"
import { publicEmailTemplateRegistry, type PublicEmailTemplateDefinition } from "./registry.js"

export type RenderedEmailTemplateFixture = {
  readonly exportName: `${string}Email`
  readonly html: string
  readonly id: string
  readonly text: string
}

export class EmailTemplateVerificationError extends Data.TaggedError(
  "EmailTemplateVerificationError"
)<{
  readonly exportName?: string
  readonly format: "html" | "registry" | "text"
  readonly message: string
  readonly reason:
    | "invalid-fixture"
    | "invalid-registry"
    | "missing-content"
    | "missing-fixture"
    | "render-failed"
    | "undefined-output"
  readonly templateId: string
}> {}

export const verifyPublicEmailTemplatesEffect = Effect.fn("email.templates.verify")(function* (
  options: {
    readonly publicExports?: Readonly<Record<string, unknown>>
    readonly registry?: readonly PublicEmailTemplateDefinition[]
  } = {}
) {
  const publicExports = options.publicExports ?? publicTemplateExports
  const registry = options.registry ?? publicEmailTemplateRegistry

  yield* verifyRegistryCoverageEffect(registry, publicExports)

  return yield* Effect.forEach(registry, verifyTemplateFixtureEffect, {
    concurrency: "unbounded",
  })
})

function verifyRegistryCoverageEffect(
  registry: readonly PublicEmailTemplateDefinition[],
  publicExports: Readonly<Record<string, unknown>>
) {
  return Effect.gen(function* () {
    const exportedTemplates = Object.entries(publicExports)
      .filter((entry): entry is [`${string}Email`, unknown] =>
        /^[A-Z][A-Za-z0-9]*Email$/.test(entry[0])
      )
      .sort(([left], [right]) => left.localeCompare(right))
    const registeredNames = new Set<string>()
    const registeredIds = new Set<string>()

    for (const definition of registry) {
      if (registeredNames.has(definition.exportName)) {
        return yield* Effect.fail(
          createRegistryError(
            definition,
            `Public email template ${definition.exportName} has more than one fixture.`
          )
        )
      }

      if (registeredIds.has(definition.id) || !isValidTemplateId(definition.id)) {
        return yield* Effect.fail(
          createRegistryError(
            definition,
            `Public email template ${definition.exportName} has an invalid or duplicate id.`
          )
        )
      }

      registeredNames.add(definition.exportName)
      registeredIds.add(definition.id)

      if (definition.getPreviewProps() !== definition.fixture) {
        return yield* Effect.fail(
          createRegistryError(
            definition,
            `Public email template ${definition.exportName} does not share its fixture with PreviewProps.`
          )
        )
      }
    }

    for (const [exportName, component] of exportedTemplates) {
      const definition = registry.find((candidate) => candidate.exportName === exportName)

      if (!definition) {
        return yield* Effect.fail(
          new EmailTemplateVerificationError({
            exportName,
            format: "registry",
            message: `Public email template ${exportName} does not have a fixture.`,
            reason: "missing-fixture",
            templateId: "public-template-registry",
          })
        )
      }

      if (definition.component !== component) {
        return yield* Effect.fail(
          createRegistryError(
            definition,
            `Public email template ${exportName} does not match its registered component.`
          )
        )
      }
    }

    for (const definition of registry) {
      if (!exportedTemplates.some(([exportName]) => exportName === definition.exportName)) {
        return yield* Effect.fail(
          createRegistryError(
            definition,
            `Registered email template ${definition.exportName} is not publicly exported.`
          )
        )
      }
    }
  })
}

function verifyTemplateFixtureEffect(definition: PublicEmailTemplateDefinition) {
  return Effect.gen(function* () {
    const requiredValues = definition.requiredValues()

    if (
      requiredValues.length === 0 ||
      requiredValues.some((value) => typeof value !== "string" || value.trim().length === 0)
    ) {
      return yield* Effect.fail(
        new EmailTemplateVerificationError({
          exportName: definition.exportName,
          format: "registry",
          message: `Email fixture ${definition.id} has incomplete representative values.`,
          reason: "invalid-fixture",
          templateId: definition.id,
        })
      )
    }

    const renderFormat = (format: "html" | "text") =>
      Effect.tryPromise({
        catch: () =>
          new EmailTemplateVerificationError({
            exportName: definition.exportName,
            format,
            message: `Email fixture ${definition.id} failed to render as ${format}.`,
            reason: "render-failed",
            templateId: definition.id,
          }),
        try: () =>
          render(
            definition.createElement(),
            format === "text"
              ? {
                  plainText: true,
                }
              : undefined
          ),
      })
    const [html, text] = yield* Effect.all([renderFormat("html"), renderFormat("text")])

    yield* verifyRenderedFormatEffect(definition, "html", html, requiredValues)
    yield* verifyRenderedFormatEffect(definition, "text", text, requiredValues)

    return {
      exportName: definition.exportName,
      html,
      id: definition.id,
      text,
    } satisfies RenderedEmailTemplateFixture
  })
}

function verifyRenderedFormatEffect(
  definition: PublicEmailTemplateDefinition,
  format: "html" | "text",
  output: string,
  requiredValues: readonly string[]
) {
  if (/\bundefined\b/i.test(output)) {
    return Effect.fail(
      new EmailTemplateVerificationError({
        exportName: definition.exportName,
        format,
        message: `Email fixture ${definition.id} rendered literal undefined.`,
        reason: "undefined-output",
        templateId: definition.id,
      })
    )
  }

  const missingValue = requiredValues.find((value) => !containsRequiredValue(output, value, format))

  if (missingValue !== undefined && missingValue.length > 0) {
    return Effect.fail(
      new EmailTemplateVerificationError({
        exportName: definition.exportName,
        format,
        message: `Email fixture ${definition.id} omitted required representative content.`,
        reason: "missing-content",
        templateId: definition.id,
      })
    )
  }

  return Effect.void
}

function createRegistryError(
  definition: PublicEmailTemplateDefinition,
  message: string
): EmailTemplateVerificationError {
  return new EmailTemplateVerificationError({
    exportName: definition.exportName,
    format: "registry",
    message,
    reason: "invalid-registry",
    templateId: definition.id,
  })
}

function isValidTemplateId(value: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
}

function containsRequiredValue(
  output: string,
  requiredValue: string,
  format: "html" | "text"
): boolean {
  const normalizedOutput = output.toLocaleLowerCase()
  const normalizedRequiredValue = requiredValue.toLocaleLowerCase()

  if (normalizedOutput.includes(normalizedRequiredValue)) {
    return true
  }

  return (
    format === "html" && normalizedOutput.includes(escapeHtml(requiredValue).toLocaleLowerCase())
  )
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;")
}
