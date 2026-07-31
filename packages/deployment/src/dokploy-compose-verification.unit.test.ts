import { describe, expect, it } from "vitest"

import {
  dokployVerificationHealthUrl,
  dokployVerificationOrigin,
  dokployVerificationServices,
  requireDokployForcedMigrationExit,
  reserveDokployVerificationPorts,
} from "./dokploy-compose-verification.js"

describe("Dokploy Compose verification ports", () => {
  it("reserves distinct loopback ports across concurrent verifier runs", async () => {
    const first = await reserveDokployVerificationPorts()
    const second = await reserveDokployVerificationPorts()

    try {
      const ports = [...Object.values(first.ports), ...Object.values(second.ports)]

      expect(new Set(ports).size).toBe(ports.length)
      expect(
        dokployVerificationServices.map((service) =>
          dokployVerificationOrigin(service, first.ports)
        )
      ).toEqual([
        `http://127.0.0.1:${first.ports.app}`,
        `http://127.0.0.1:${first.ports.api}`,
        `http://127.0.0.1:${first.ports.web}`,
      ])
      expect(
        dokployVerificationServices.map((service) =>
          dokployVerificationHealthUrl(service, first.ports)
        )
      ).toEqual([
        `http://127.0.0.1:${first.ports.app}/`,
        `http://127.0.0.1:${first.ports.api}/ready`,
        `http://127.0.0.1:${first.ports.web}/`,
      ])
    } finally {
      await first.release()
      await second.release()
    }
  })

  it("releases a reservation idempotently", async () => {
    const reservation = await reserveDokployVerificationPorts()

    await reservation.release()
    await expect(reservation.release()).resolves.toBeUndefined()
  })

  it("requires the forced migration container to exit with the fixture status", () => {
    expect(() => {
      requireDokployForcedMigrationExit({
        composeStatus: 23,
        containerExitCode: "23",
        containerId: "migration-container",
      })
    }).not.toThrow()

    expect(() => {
      requireDokployForcedMigrationExit({
        composeStatus: 17,
        containerExitCode: "",
        containerId: "",
      })
    }).toThrow("The forced migration project exited with status 17 instead of 23.")

    expect(() => {
      requireDokployForcedMigrationExit({
        composeStatus: 23,
        containerExitCode: "",
        containerId: "",
      })
    }).toThrow("The forced migration container was not created.")

    expect(() => {
      requireDokployForcedMigrationExit({
        composeStatus: 23,
        containerExitCode: "1",
        containerId: "migration-container",
      })
    }).toThrow("The forced migration container exited with status 1.")
  })
})
