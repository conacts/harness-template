export const appKeyboardShortcuts = {
  commandMenu: {
    display: "⌘K",
    key: "k",
  },
} as const

export function isCommandMenuShortcut(event: KeyboardEvent) {
  return (
    (event.metaKey || event.ctrlKey) &&
    event.key.toLowerCase() === appKeyboardShortcuts.commandMenu.key
  )
}
