import { Hono } from "hono"
import { describe, expect, it } from "vitest"
import { z } from "zod"

import { validationErrorHook } from "./validation.js"

const requestSchema = z.object({
  name: z.string().min(1),
})

describe("validationErrorHook", () => {
  it("allows successful validation to continue", async () => {
    const app = createValidationTestApp(requestSchema.safeParse({ name: "Control Plane" }))

    const response = await app.request("/")

    await expect(response.json()).resolves.toEqual({
      ok: true,
    })
    expect(response.status).toBe(200)
  })

  it("returns the standard API error body for validation failures", async () => {
    const app = createValidationTestApp(requestSchema.safeParse({ name: "" }))

    const response = await app.request("/")

    await expect(response.json()).resolves.toEqual({
      code: "VALIDATION_FAILED",
      details: [
        {
          message: "Too small: expected string to have >=1 characters",
          path: ["name"],
        },
      ],
      error: "Validation failed",
    })
    expect(response.status).toBe(400)
  })
})

function createValidationTestApp(result: Parameters<typeof validationErrorHook>[0]) {
  const app = new Hono()

  app.get("/", (c) => validationErrorHook(result, c) ?? c.json({ ok: true }))

  return app
}
