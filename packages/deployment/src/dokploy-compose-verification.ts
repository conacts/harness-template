import { createServer, type Server } from "node:net"

export const dokployVerificationServices = [
  { name: "app", path: "/", targetPort: 4100 },
  { name: "api", path: "/ready", targetPort: 4101 },
  { name: "web", path: "/", targetPort: 4102 },
] as const

type DokployVerificationServiceName = (typeof dokployVerificationServices)[number]["name"]

export type DokployVerificationPorts = Readonly<Record<DokployVerificationServiceName, number>>

export type DokployVerificationPortReservation = {
  readonly ports: DokployVerificationPorts
  readonly release: () => Promise<void>
}

type DokployForcedMigrationResult = {
  readonly composeStatus: number
  readonly containerExitCode: string
  readonly containerId: string
}

type ReservedPort = {
  readonly port: number
  readonly server: Server
}

export const requireDokployForcedMigrationExit = ({
  composeStatus,
  containerExitCode,
  containerId,
}: DokployForcedMigrationResult): void => {
  if (composeStatus !== 23) {
    throw new Error(
      `The forced migration project exited with status ${composeStatus} instead of 23.`
    )
  }

  if (!containerId) {
    throw new Error("The forced migration container was not created.")
  }

  if (containerExitCode !== "23") {
    throw new Error(`The forced migration container exited with status ${containerExitCode}.`)
  }
}

const closeServer = (server: Server): Promise<void> =>
  new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error)
        return
      }

      resolve()
    })
  })

const reserveLoopbackPort = (): Promise<ReservedPort> =>
  new Promise((resolve, reject) => {
    const server = createServer()

    server.once("error", reject)
    server.listen(0, "127.0.0.1", () => {
      server.removeListener("error", reject)

      const address = server.address()

      if (address === null || typeof address === "string") {
        void closeServer(server)
        reject(new Error("Failed to reserve an isolated IPv4 loopback port."))
        return
      }

      server.unref()
      resolve({ port: address.port, server })
    })
  })

export const reserveDokployVerificationPorts =
  async (): Promise<DokployVerificationPortReservation> => {
    const reservedPorts: ReservedPort[] = []

    try {
      for (const _service of dokployVerificationServices) {
        reservedPorts.push(await reserveLoopbackPort())
      }
    } catch (error) {
      await Promise.all(reservedPorts.map(({ server }) => closeServer(server)))
      throw error
    }

    const [appReservation, apiReservation, webReservation] = reservedPorts

    if (
      appReservation === undefined ||
      apiReservation === undefined ||
      webReservation === undefined
    ) {
      await Promise.all(reservedPorts.map(({ server }) => closeServer(server)))
      throw new Error("Failed to reserve all Dokploy verification ports.")
    }

    const ports: DokployVerificationPorts = {
      api: apiReservation.port,
      app: appReservation.port,
      web: webReservation.port,
    }
    let released = false

    return {
      ports,
      release: async () => {
        if (released) {
          return
        }

        released = true
        await Promise.all(reservedPorts.map(({ server }) => closeServer(server)))
      },
    }
  }

export const dokployVerificationOrigin = (
  service: (typeof dokployVerificationServices)[number],
  ports: DokployVerificationPorts
): string => `http://127.0.0.1:${ports[service.name]}`

export const dokployVerificationHealthUrl = (
  service: (typeof dokployVerificationServices)[number],
  ports: DokployVerificationPorts
): string => `${dokployVerificationOrigin(service, ports)}${service.path}`
