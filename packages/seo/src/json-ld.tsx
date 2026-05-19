import type { Thing, WithContext } from "schema-dts"

export type JsonLdCode = WithContext<Thing> | readonly WithContext<Thing>[]

export type JsonLdProps = {
  readonly code: JsonLdCode
}

export function serializeJsonLd(code: JsonLdCode): string {
  return JSON.stringify(code)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029")
}

export function JsonLd({ code }: JsonLdProps) {
  return (
    <script
      // JSON-LD is inert data; serializeJsonLd escapes HTML-significant chars.
      dangerouslySetInnerHTML={{
        __html: serializeJsonLd(code),
      }}
      type="application/ld+json"
    />
  )
}

export type { Thing, WithContext } from "schema-dts"
export type * from "schema-dts"
