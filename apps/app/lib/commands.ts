export type AppCommand = {
  description: string
  href?: string
  id: string
  label: string
  shortcut?: string
}

export type AppCommandGroup = {
  commands: readonly AppCommand[]
  heading: string
}

export const appCommandGroups: readonly AppCommandGroup[] = [
  {
    heading: "Navigation",
    commands: [
      {
        description: "Open the application overview",
        href: "/",
        id: "overview",
        label: "Overview",
      },
      {
        description: "Review workspace containers",
        href: "/",
        id: "workspaces",
        label: "Workspaces",
      },
      {
        description: "Review delegated agent work",
        href: "/",
        id: "agents",
        label: "Agents",
      },
    ],
  },
  {
    heading: "Actions",
    commands: [
      {
        description: "Start a new application run",
        id: "new-run",
        label: "New run",
      },
      {
        description: "Export the current view",
        id: "export-view",
        label: "Export view",
      },
    ],
  },
]
