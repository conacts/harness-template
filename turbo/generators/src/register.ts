import { registerRequiredModifyAction } from "./actions/required-modify.js"
import { registerApiModuleGenerator } from "./generators/api-module.js"
import { registerPackageGenerator } from "./generators/package.js"
import { registerProductDomainGenerator } from "./generators/product-domain.js"
import { registerToolGenerator } from "./generators/tool.js"
import { registerWorkflowModuleGenerator } from "./generators/workflow-module.js"
import type { GeneratorRegistry } from "./registry.js"

export function registerGenerators(plop: GeneratorRegistry): void {
  registerRequiredModifyAction(plop)
  registerPackageGenerator(plop)
  registerToolGenerator(plop)
  registerWorkflowModuleGenerator(plop)
  registerProductDomainGenerator(plop)
  registerApiModuleGenerator(plop)
}
