import { registerHooks } from "node:module"

const deniedSpecifiers = new Set(
  (process.env.EMAIL_IMPORT_DENY_LIST ?? "")
    .split(",")
    .map((specifier) => specifier.trim())
    .filter(Boolean)
)

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (deniedSpecifiers.has(specifier)) {
      throw new Error(`Denied email import boundary: ${specifier}`)
    }

    return nextResolve(specifier, context)
  },
})
