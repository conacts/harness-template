import { getWorkspaceToolDescriptor } from "./get-workspace.js"

export const workspaceToolDescriptors = [getWorkspaceToolDescriptor] as const

export * from "./get-workspace.js"
