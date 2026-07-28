const generatorStatusFileEnvironmentVariable = "HARNESS_GENERATOR_STATUS_FILE"
const generatorNamedArgumentsEnvironmentVariable = "HARNESS_GENERATOR_NAMED_ARGUMENTS"

export function createGeneratorChildEnvironment(
  statusFile: string,
  namedArguments: readonly string[]
): NodeJS.ProcessEnv {
  return {
    ...process.env,
    [generatorNamedArgumentsEnvironmentVariable]: JSON.stringify(namedArguments),
    [generatorStatusFileEnvironmentVariable]: statusFile,
  }
}

export function readGeneratorNamedArguments(): readonly string[] {
  const value = process.env[generatorNamedArgumentsEnvironmentVariable]

  if (value === undefined || value.length === 0) {
    return []
  }

  try {
    const parsed: unknown = JSON.parse(value)

    return Array.isArray(parsed) && parsed.every((item) => typeof item === "string") ? parsed : []
  } catch {
    return []
  }
}

export function readGeneratorStatusFile(): string | undefined {
  const value = process.env[generatorStatusFileEnvironmentVariable]

  return value !== undefined && value.length > 0 ? value : undefined
}
