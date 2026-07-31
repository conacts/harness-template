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

type ReservedPort = {
  readonly port: number
  readonly server: Server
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

    const ports = Object.fromEntries(
      dokployVerificationServices.map((service, index) => {
        const reservedPort = reservedPorts.at(index)

        if (reservedPort === undefined) {
          throw new Error(`No isolated loopback port was reserved for ${service.name}.`)
        }

        return [service.name, reservedPort.port]
      })
    ) as Record<DokployVerificationServiceName, number>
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
