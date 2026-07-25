export type AsyncCleanup = () => Promise<void>

export function createRetryableCleanupSlot() {
  let pendingCleanup: AsyncCleanup | undefined

  return {
    hasPendingCleanup: () => pendingCleanup !== undefined,
    register(cleanup: AsyncCleanup): void {
      if (pendingCleanup) {
        throw new Error("Cannot replace a pending test cleanup.")
      }

      pendingCleanup = cleanup
    },
    async run(): Promise<void> {
      const cleanup = pendingCleanup

      if (!cleanup) {
        return
      }

      await cleanup()

      if (pendingCleanup === cleanup) {
        pendingCleanup = undefined
      }
    },
  }
}
