import { isSafeRegistryRelativePath } from "./safety.js"
import type {
  RegistryCandidateDisposition,
  RegistryCandidateInput,
  RegistryItemDefinition,
} from "./schema.js"
import { registryItemDependencyForReport } from "./validation.js"
import { parseRegistryDependencyAddress } from "./utils.js"

export function registryDependencyAddressForReport(
  address: string,
  repositoryAddress: string
): string {
  return parseRegistryDependencyAddress(address, repositoryAddress) === null
    ? "[REDACTED]"
    : address
}

export function registryRepositoryForReport(repository: string): string {
  try {
    const parsed = new URL(repository)
    if (parsed.protocol !== "https:" || parsed.hostname === "") {
      return "[REDACTED]"
    }

    parsed.username = ""
    parsed.password = ""
    parsed.search = ""
    parsed.hash = ""
    return parsed.toString().replace(/\/$/, "")
  } catch {
    return "[REDACTED]"
  }
}

export function candidateDispositionForReport(
  candidate: RegistryCandidateInput
): RegistryCandidateDisposition {
  return {
    issue: candidate.issue === undefined ? null : "[REDACTED]",
    qualification: candidate.qualification,
    reason: "[REDACTED]",
  }
}

export function registryItemDefinitionForReport(
  definition: RegistryItemDefinition,
  repositoryAddress: string
): RegistryItemDefinition {
  return {
    ...(definition.author === undefined ? {} : { author: "[REDACTED]" }),
    ...(definition.categories === undefined ? {} : { categories: ["[REDACTED]"] }),
    ...(definition.css === undefined ? {} : { css: "[REDACTED]" }),
    ...(definition.cssVars === undefined ? {} : { cssVars: "[REDACTED]" }),
    ...(definition.dependencies === undefined
      ? {}
      : { dependencies: definition.dependencies.map(registryItemDependencyForReport) }),
    ...(definition.description === undefined ? {} : { description: "[REDACTED]" }),
    ...(definition.devDependencies === undefined
      ? {}
      : { devDependencies: definition.devDependencies.map(registryItemDependencyForReport) }),
    ...(definition.docs === undefined ? {} : { docs: "[REDACTED]" }),
    ...(definition.envVars === undefined
      ? {}
      : {
          envVars:
            Object.keys(definition.envVars).length === 0 ? {} : { "[REDACTED]": "[REDACTED]" },
        }),
    ...(definition.extends === undefined ? {} : { extends: "[REDACTED]" }),
    files: definition.files.map((file) => ({
      ...(file.content === undefined ? {} : { content: "[REDACTED]" }),
      path: isSafeRegistryRelativePath(file.path) ? file.path : "[REDACTED]",
      ...(file.target === undefined
        ? {}
        : {
            target:
              file.target.startsWith("~/") && isSafeRegistryRelativePath(file.target.slice(2))
                ? file.target
                : "[REDACTED]",
          }),
      type: file.type === "registry:file" ? file.type : "[REDACTED]",
    })),
    ...(definition.meta === undefined ? {} : { meta: "[REDACTED]" }),
    name: definition.name,
    registryDependencies: definition.registryDependencies.map((address) =>
      registryDependencyAddressForReport(address, repositoryAddress)
    ),
    ...(definition.tailwind === undefined ? {} : { tailwind: "[REDACTED]" }),
    ...(definition.title === undefined ? {} : { title: "[REDACTED]" }),
    type: definition.type === "registry:item" ? definition.type : "[REDACTED]",
  }
}
