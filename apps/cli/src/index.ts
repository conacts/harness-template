#!/usr/bin/env node

import { fileURLToPath } from "node:url"

import { createProgram } from "./create-program.js"

export { createProgram } from "./create-program.js"

if (
  process.argv[1] !== undefined &&
  process.argv[1].length > 0 &&
  fileURLToPath(import.meta.url) === process.argv[1]
) {
  await createProgram().parseAsync(process.argv)
}
