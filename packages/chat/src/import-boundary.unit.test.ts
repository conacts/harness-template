import { describe, expect, it, vi } from "vitest"

describe("chat import boundaries", () => {
  it("keeps root imports free of Chat SDK platform adapters", async () => {
    vi.resetModules()
    vi.doMock("chat", () => {
      throw new Error("Root @repo/chat imports must not load the Vercel Chat SDK.")
    })
    vi.doMock("chat/ai", () => {
      throw new Error("Root @repo/chat imports must not load Chat SDK AI helpers.")
    })
    vi.doMock("@chat-adapter/state-memory", () => {
      throw new Error("Root @repo/chat imports must not load the memory state adapter.")
    })

    const root = await import("@repo/chat")

    expect(root.createConversationId).toEqual(expect.any(Function))
    expect(root.createChatService).toEqual(expect.any(Function))
    expect("createChatSdkEffect" in root).toBe(false)
    expect("createDefaultChatRepositoryEffect" in root).toBe(false)
    expect("createDrizzleChatRepository" in root).toBe(false)
  })
})
