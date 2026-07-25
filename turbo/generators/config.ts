import type { PlopTypes } from "@turbo/gen"

import { registerGenerators } from "./src/register.js"
import { createGeneratorRegistry } from "./src/registry.js"

export default function generator(plop: PlopTypes.NodePlopAPI): void {
  registerGenerators(createGeneratorRegistry(plop))
}
