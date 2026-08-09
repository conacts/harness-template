const missingOfflineTarballCode = "ERR_PNPM_NO_OFFLINE_TARBALL"

export function requiresProjectRenameDependencyRepair(output: string): boolean {
  return output.includes(missingOfflineTarballCode)
}
