import type { PlopTypes } from "@turbo/gen"

import { registerGenerators } from "./src/register.js"

export default function generator(plop: PlopTypes.NodePlopAPI): void {
  registerGenerators(plop)
}
