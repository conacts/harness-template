import { execFileSync, spawn, type StdioOptions } from "node:child_process"
import fs from "node:fs"
import http from "node:http"
import https from "node:https"
import net from "node:net"

import { Context, Effect, Layer } from "effect"
import pg, { type QueryResultRow } from "pg"

import {
  HarnessChildProcessError,
  HarnessCommandError,
  HarnessFileSystemError,
  HarnessPostgresError,
  HarnessProcessKillError,
} from "./errors.js"
import {
  makePrivateDirectorySync,
  preparePrivateParentDirectorySync,
  readOrCreatePrivateTextSync,
  removePrivateFileSync,
  repairPrivateFileSync,
  writePrivateFileAtomicSync,
} from "./platform-private-files.js"

const { Client } = pg

export type ExecFileTextOptions = {
  readonly args?: readonly string[]
  readonly command: string
  readonly cwd?: string
  readonly env?: NodeJS.ProcessEnv
  readonly stdio?: StdioOptions
}

export type SpawnInheritedProcessOptions = {
  readonly args: readonly string[]
  readonly command: string
  readonly cwd: string
  readonly env: NodeJS.ProcessEnv
}

export type ChildProcessResult = {
  readonly exitCode: number
}

export type HarnessProcessGroup = {
  readonly id: number
  readonly leaderArgv: readonly string[] | null
  readonly leaderOpenFiles: readonly string[]
}

export function parseNullDelimitedArgv(commandLine: Buffer): readonly string[] | null {
  const argv = commandLine.toString("utf8").split("\0")

  if (argv.at(-1) === "") {
    argv.pop()
  }

  return argv.length > 0 ? argv : null
}

export function hasMatchingRegularOpenFile(
  lsofOutput: string,
  expectedDevice: bigint,
  expectedInode: bigint
): boolean {
  let descriptorSeen = false
  let device: bigint | null = null
  let inode: bigint | null = null
  let regular = false

  const matchesCurrentDescriptor = () =>
    descriptorSeen && regular && device === expectedDevice && inode === expectedInode

  for (const line of lsofOutput.split("\n")) {
    if (line.startsWith("f")) {
      if (matchesCurrentDescriptor()) {
        return true
      }

      descriptorSeen = line.length > 1
      device = null
      inode = null
      regular = false
    } else if (!descriptorSeen) {
      continue
    } else if (line.startsWith("t")) {
      regular = line === "tREG"
    } else if (line.startsWith("D")) {
      device = parseBigInt(line.slice(1))
    } else if (line.startsWith("i")) {
      inode = parseBigInt(line.slice(1))
    }
  }

  return matchesCurrentDescriptor()
}

function parseBigInt(value: string): bigint | null {
  try {
    return BigInt(value)
  } catch {
    return null
  }
}

const SIGNAL_EXIT_CODES: Partial<Record<NodeJS.Signals, number>> = {
  SIGHUP: 129,
  SIGINT: 130,
  SIGQUIT: 131,
  SIGTERM: 143,
}

export type TcpPortCheckOptions = {
  readonly host: string
  readonly port: number
  readonly timeoutMs: number
}

export type TcpPortCheckResult = {
  readonly error: string | null
  readonly listening: boolean
  readonly status: "closed" | "error" | "listening" | "timeout"
}

export type HttpHeadCheckOptions = {
  readonly timeoutMs: number
  readonly url: string
}

export type HttpHeadCheckResult = {
  readonly error: string | null
  readonly reachable: boolean
  readonly status: "error" | "reachable" | "timeout"
  readonly statusCode: number | null
  readonly url: string
}

export type FileOperationOptions = {
  readonly operation: string
}

export type PrivateFileOperationOptions = FileOperationOptions & {
  readonly secureParentDirectory?: boolean
  readonly secureRootDirectory?: string
}

export type PrivateDirectoryOperationOptions = FileOperationOptions & {
  readonly secureRootDirectory?: string
}

export type PostgresClientOptions = {
  readonly databaseUrl: string
  readonly timeoutMs?: number
}

export type PostgresQueryOptions = PostgresClientOptions & {
  readonly query: string
  readonly values?: readonly unknown[]
}

export class HarnessFileSystem extends Context.Service<
  HarnessFileSystem,
  {
    readonly copyFile: (
      sourcePath: string,
      targetPath: string,
      options: FileOperationOptions
    ) => Effect.Effect<void, HarnessFileSystemError>
    readonly copyPrivateFileAtomic: (
      sourcePath: string,
      targetPath: string,
      options: PrivateFileOperationOptions
    ) => Effect.Effect<void, HarnessFileSystemError>
    readonly exists: (filePath: string) => Effect.Effect<boolean>
    readonly makeDirectory: (
      dirPath: string,
      options: FileOperationOptions
    ) => Effect.Effect<void, HarnessFileSystemError>
    readonly makePrivateDirectory: (
      dirPath: string,
      options: PrivateDirectoryOperationOptions
    ) => Effect.Effect<void, HarnessFileSystemError>
    readonly readText: (
      filePath: string,
      options: FileOperationOptions
    ) => Effect.Effect<string, HarnessFileSystemError>
    readonly readOrCreatePrivateText: (
      filePath: string,
      createContents: () => string,
      options: PrivateFileOperationOptions
    ) => Effect.Effect<string, HarnessFileSystemError>
    readonly removePrivateFile: (
      filePath: string,
      options: PrivateFileOperationOptions
    ) => Effect.Effect<void, HarnessFileSystemError>
    readonly realPath: (
      filePath: string,
      options: FileOperationOptions
    ) => Effect.Effect<string, HarnessFileSystemError>
    readonly repairPrivateFile: (
      filePath: string,
      options: PrivateFileOperationOptions
    ) => Effect.Effect<void, HarnessFileSystemError>
    readonly writePrivateTextAtomic: (
      filePath: string,
      contents: string,
      options: PrivateFileOperationOptions
    ) => Effect.Effect<void, HarnessFileSystemError>
    readonly writeText: (
      filePath: string,
      contents: string,
      options: FileOperationOptions
    ) => Effect.Effect<void, HarnessFileSystemError>
  }
>()("HarnessFileSystem") {}

export class HarnessProcess extends Context.Service<
  HarnessProcess,
  {
    readonly execFileText: (
      options: ExecFileTextOptions
    ) => Effect.Effect<string, HarnessCommandError>
    readonly exists: (pid: number) => Effect.Effect<boolean>
    readonly kill: (pid: number) => Effect.Effect<void, HarnessProcessKillError>
    readonly readListeningProcessIds: (
      port: number
    ) => Effect.Effect<readonly number[], HarnessCommandError>
    readonly readProcessGroup: (
      pid: number,
      expectedLeaderOpenFiles?: readonly string[]
    ) => Effect.Effect<HarnessProcessGroup, HarnessCommandError>
    readonly readProcessList: () => Effect.Effect<string, HarnessCommandError>
    readonly spawnInherited: (
      options: SpawnInheritedProcessOptions
    ) => Effect.Effect<ChildProcessResult, HarnessChildProcessError>
  }
>()("HarnessProcess") {}

export class HarnessGit extends Context.Service<
  HarnessGit,
  {
    readonly readCurrentBranch: (cwd: string) => Effect.Effect<string, HarnessCommandError>
    readonly readRepoRoot: (cwd: string) => Effect.Effect<string, HarnessCommandError>
  }
>()("HarnessGit") {}

export class HarnessTcpPort extends Context.Service<
  HarnessTcpPort,
  {
    readonly check: (options: TcpPortCheckOptions) => Effect.Effect<TcpPortCheckResult>
  }
>()("HarnessTcpPort") {}

export class HarnessHttpHead extends Context.Service<
  HarnessHttpHead,
  {
    readonly check: (options: HttpHeadCheckOptions) => Effect.Effect<HttpHeadCheckResult>
  }
>()("HarnessHttpHead") {}

export class HarnessPostgres extends Context.Service<
  HarnessPostgres,
  {
    readonly ping: (options: PostgresClientOptions) => Effect.Effect<void, HarnessPostgresError>
    readonly query: <Row extends QueryResultRow>(
      options: PostgresQueryOptions
    ) => Effect.Effect<readonly Row[], HarnessPostgresError>
  }
>()("HarnessPostgres") {}

export type HarnessProcessService = Context.Service.Shape<typeof HarnessProcess>

const HarnessFileSystemLive = Layer.succeed(HarnessFileSystem)({
  copyFile: Effect.fn("harness.platform.fs.copyFile")(function* (sourcePath, targetPath, options) {
    return yield* Effect.try({
      try: () => {
        fs.copyFileSync(sourcePath, targetPath)
      },
      catch: (cause) => new HarnessFileSystemError({ cause, operation: options.operation }),
    })
  }),
  copyPrivateFileAtomic: Effect.fn("harness.platform.fs.copyPrivateFileAtomic")(
    function* (sourcePath, targetPath, options) {
      return yield* Effect.try({
        try: () => {
          writePrivateFileAtomicSync(
            targetPath,
            fs.readFileSync(sourcePath),
            options.secureParentDirectory,
            options.secureRootDirectory
          )
        },
        catch: (cause) => new HarnessFileSystemError({ cause, operation: options.operation }),
      })
    }
  ),
  exists: Effect.fn("harness.platform.fs.exists")((filePath) =>
    Effect.sync(() => fs.existsSync(filePath))
  ),
  makeDirectory: Effect.fn("harness.platform.fs.makeDirectory")(function* (dirPath, options) {
    return yield* Effect.try({
      try: () => {
        fs.mkdirSync(dirPath, { recursive: true })
      },
      catch: (cause) => new HarnessFileSystemError({ cause, operation: options.operation }),
    })
  }),
  makePrivateDirectory: Effect.fn("harness.platform.fs.makePrivateDirectory")(
    function* (dirPath, options) {
      return yield* Effect.try({
        try: () => {
          makePrivateDirectorySync(dirPath, options.secureRootDirectory)
        },
        catch: (cause) => new HarnessFileSystemError({ cause, operation: options.operation }),
      })
    }
  ),
  readText: Effect.fn("harness.platform.fs.readText")(function* (filePath, options) {
    return yield* Effect.try({
      try: () => fs.readFileSync(filePath, "utf8"),
      catch: (cause) => new HarnessFileSystemError({ cause, operation: options.operation }),
    })
  }),
  readOrCreatePrivateText: Effect.fn("harness.platform.fs.readOrCreatePrivateText")(
    function* (filePath, createContents, options) {
      return yield* Effect.try({
        try: () =>
          readOrCreatePrivateTextSync(
            filePath,
            createContents,
            options.secureParentDirectory,
            options.secureRootDirectory
          ),
        catch: (cause) => new HarnessFileSystemError({ cause, operation: options.operation }),
      })
    }
  ),
  removePrivateFile: Effect.fn("harness.platform.fs.removePrivateFile")(
    function* (filePath, options) {
      return yield* Effect.try({
        try: () => {
          removePrivateFileSync(filePath, options.secureRootDirectory)
        },
        catch: (cause) => new HarnessFileSystemError({ cause, operation: options.operation }),
      })
    }
  ),
  realPath: Effect.fn("harness.platform.fs.realPath")(function* (filePath, options) {
    return yield* Effect.try({
      try: () => fs.realpathSync(filePath),
      catch: (cause) => new HarnessFileSystemError({ cause, operation: options.operation }),
    })
  }),
  repairPrivateFile: Effect.fn("harness.platform.fs.repairPrivateFile")(
    function* (filePath, options) {
      return yield* Effect.try({
        try: () => {
          preparePrivateParentDirectorySync(
            filePath,
            options.secureParentDirectory,
            options.secureRootDirectory
          )
          repairPrivateFileSync(filePath)
        },
        catch: (cause) => new HarnessFileSystemError({ cause, operation: options.operation }),
      })
    }
  ),
  writePrivateTextAtomic: Effect.fn("harness.platform.fs.writePrivateTextAtomic")(
    function* (filePath, contents, options) {
      return yield* Effect.try({
        try: () => {
          writePrivateFileAtomicSync(
            filePath,
            contents,
            options.secureParentDirectory,
            options.secureRootDirectory
          )
        },
        catch: (cause) => new HarnessFileSystemError({ cause, operation: options.operation }),
      })
    }
  ),
  writeText: Effect.fn("harness.platform.fs.writeText")(function* (filePath, contents, options) {
    return yield* Effect.try({
      try: () => {
        fs.writeFileSync(filePath, contents)
      },
      catch: (cause) => new HarnessFileSystemError({ cause, operation: options.operation }),
    })
  }),
})

const HarnessProcessLive = Layer.succeed(HarnessProcess)({
  execFileText: Effect.fn("harness.platform.process.execFileText")(function* (options) {
    const args = options.args ? [...options.args] : []

    return yield* Effect.try({
      try: () =>
        execFileSync(options.command, args, {
          cwd: options.cwd,
          encoding: "utf8",
          env: options.env,
          stdio: options.stdio ?? ["ignore", "pipe", "pipe"],
        }),
      catch: (cause) =>
        new HarnessCommandError({
          cause,
          command: [options.command, ...args].join(" "),
        }),
    })
  }),
  exists: Effect.fn("harness.platform.process.exists")((pid) =>
    Effect.sync(() => processExists(pid))
  ),
  kill: Effect.fn("harness.platform.process.kill")(function* (pid) {
    return yield* Effect.suspend(() => {
      try {
        process.kill(pid, "SIGTERM")
        return Effect.void
      } catch (cause) {
        if (readErrorCode(cause) === "ESRCH") {
          return Effect.void
        }

        return Effect.fail(new HarnessProcessKillError({ cause, pid }))
      }
    })
  }),
  readListeningProcessIds: Effect.fn("harness.platform.process.readListeningProcessIds")(
    function* (port) {
      const output = yield* Effect.try({
        try: () =>
          execFileSync("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-Fp"], {
            encoding: "utf8",
            stdio: ["ignore", "pipe", "pipe"],
          }),
        catch: (cause) =>
          new HarnessCommandError({
            cause,
            command: `lsof -nP -iTCP:${port} -sTCP:LISTEN -Fp`,
          }),
      })

      return output
        .split("\n")
        .flatMap((line) => (line.startsWith("p") ? [Number(line.slice(1))] : []))
        .filter((pid) => Number.isInteger(pid))
    }
  ),
  readProcessGroup: Effect.fn("harness.platform.process.readProcessGroup")(function* (
    pid,
    expectedLeaderOpenFiles = []
  ) {
    return yield* Effect.try({
      try: () => {
        const groupOutput = execFileSync("ps", ["-o", "pgid=", "-p", String(pid)], {
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        })
        const processGroupId = Number(groupOutput.trim())

        if (!Number.isSafeInteger(processGroupId) || processGroupId <= 0) {
          throw new Error("process group is unavailable")
        }

        let leaderArgv: readonly string[] | null = null
        let leaderOpenFiles: readonly string[] = []

        if (process.platform === "linux") {
          try {
            const commandLine = fs.readFileSync(`/proc/${String(processGroupId)}/cmdline`)
            leaderArgv = parseNullDelimitedArgv(commandLine)
          } catch {
            // Exact argv is optional. Callers must fail closed when it is unavailable.
          }
        }

        if (process.platform === "darwin" && expectedLeaderOpenFiles.length > 0) {
          const openFiles: string[] = []

          for (const expectedPath of expectedLeaderOpenFiles) {
            try {
              const expectedFile = fs.lstatSync(expectedPath, { bigint: true })

              if (!expectedFile.isFile()) {
                continue
              }

              const output = execFileSync(
                "lsof",
                ["-a", "-p", String(processGroupId), "-FftDin", "--", expectedPath],
                {
                  encoding: "utf8",
                  stdio: ["ignore", "pipe", "pipe"],
                }
              )

              if (hasMatchingRegularOpenFile(output, expectedFile.dev, expectedFile.ino)) {
                openFiles.push(expectedPath)
              }
            } catch {
              // A leader that does not hold this record is not supervisor-owned by it.
            }
          }

          leaderOpenFiles = openFiles
        }

        return { id: processGroupId, leaderArgv, leaderOpenFiles }
      },
      catch: (cause) =>
        new HarnessCommandError({
          cause,
          command: `ps -o pgid= -p ${String(pid)}`,
        }),
    })
  }),
  readProcessList: Effect.fn("harness.platform.process.readProcessList")(function* () {
    return yield* Effect.try({
      try: () =>
        execFileSync("ps", ["-axo", "pid=,command="], {
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        }),
      catch: (cause) =>
        new HarnessCommandError({
          cause,
          command: "ps -axo pid=,command=",
        }),
    })
  }),
  spawnInherited: Effect.fn("harness.platform.process.spawnInherited")(function* (options) {
    return yield* Effect.tryPromise({
      try: () =>
        new Promise<ChildProcessResult>((resolve, reject) => {
          const child = spawn(options.command, [...options.args], {
            cwd: options.cwd,
            env: options.env,
            shell: process.platform === "win32",
            stdio: "inherit",
          })

          child.on("error", reject)
          child.on("exit", (code, signal) => {
            if (signal) {
              resolve({
                exitCode: SIGNAL_EXIT_CODES[signal] ?? 1,
              })
              return
            }

            resolve({
              exitCode: code ?? 1,
            })
          })
        }),
      catch: (cause) =>
        new HarnessChildProcessError({
          cause,
          command: [options.command, ...options.args].join(" "),
        }),
    })
  }),
})

const HarnessGitLive = Layer.succeed(HarnessGit)({
  readCurrentBranch: Effect.fn("harness.platform.git.readCurrentBranch")((cwd) =>
    execGitTextEffect(cwd, ["rev-parse", "--abbrev-ref", "HEAD"])
  ),
  readRepoRoot: Effect.fn("harness.platform.git.readRepoRoot")((cwd) =>
    execGitTextEffect(cwd, ["rev-parse", "--show-toplevel"])
  ),
})

const HarnessTcpPortLive = Layer.succeed(HarnessTcpPort)({
  check: Effect.fn("harness.platform.tcp.check")((options) =>
    Effect.promise(
      () =>
        new Promise<TcpPortCheckResult>((resolve) => {
          const socket = net.createConnection({
            host: options.host,
            port: options.port,
          })
          let settled = false

          const finish = (report: TcpPortCheckResult) => {
            if (settled) {
              return
            }

            settled = true
            socket.destroy()
            resolve(report)
          }

          socket.setTimeout(options.timeoutMs)
          socket.once("connect", () => {
            finish({
              error: null,
              listening: true,
              status: "listening",
            })
          })
          socket.once("timeout", () => {
            finish({
              error: `Timed out after ${options.timeoutMs}ms.`,
              listening: false,
              status: "timeout",
            })
          })
          socket.once("error", (error) => {
            const code = readErrorCode(error)

            finish({
              error: code === "ECONNREFUSED" ? null : error.message,
              listening: false,
              status: code === "ECONNREFUSED" ? "closed" : "error",
            })
          })
        })
    )
  ),
})

const HarnessHttpHeadLive = Layer.succeed(HarnessHttpHead)({
  check: Effect.fn("harness.platform.httpHead.check")((options) =>
    Effect.promise(
      () =>
        new Promise<HttpHeadCheckResult>((resolve) => {
          let parsedUrl: URL

          try {
            parsedUrl = new URL(options.url)
          } catch (error) {
            resolve({
              error: error instanceof Error ? error.message : String(error),
              reachable: false,
              status: "error",
              statusCode: null,
              url: options.url,
            })
            return
          }

          const requestModule = parsedUrl.protocol === "https:" ? https : http
          const request = requestModule.request(
            parsedUrl,
            {
              method: "HEAD",
              ...(parsedUrl.protocol === "https:" ? { rejectUnauthorized: false } : {}),
              timeout: options.timeoutMs,
            },
            (response) => {
              response.resume()
              resolve({
                error: null,
                reachable: true,
                status: "reachable",
                statusCode: response.statusCode ?? null,
                url: options.url,
              })
            }
          )

          request.once("timeout", () => {
            request.destroy()
            resolve({
              error: `Timed out after ${options.timeoutMs}ms.`,
              reachable: false,
              status: "timeout",
              statusCode: null,
              url: options.url,
            })
          })
          request.once("error", (error) => {
            resolve({
              error: error.message,
              reachable: false,
              status: "error",
              statusCode: null,
              url: options.url,
            })
          })
          request.end()
        })
    )
  ),
})

const HarnessPostgresLive = Layer.succeed(HarnessPostgres)({
  ping: Effect.fn("harness.platform.postgres.ping")(function* (options) {
    yield* queryPostgresEffect({
      databaseUrl: options.databaseUrl,
      operation: "ping",
      query: "select 1",
      timeoutMs: options.timeoutMs,
    })
  }),
  query: <Row extends QueryResultRow>(options: PostgresQueryOptions) =>
    queryPostgresEffect<Row>({
      databaseUrl: options.databaseUrl,
      operation: "query",
      query: options.query,
      timeoutMs: options.timeoutMs,
      values: options.values,
    }),
})

const HarnessPlatformLive = Layer.mergeAll(
  HarnessFileSystemLive,
  HarnessGitLive,
  HarnessHttpHeadLive,
  HarnessPostgresLive,
  HarnessProcessLive,
  HarnessTcpPortLive
)

export function provideHarnessPlatform<A, E, R>(effect: Effect.Effect<A, E, R>) {
  return Effect.provide(effect, HarnessPlatformLive)
}

function execGitTextEffect(cwd: string, args: readonly string[]) {
  return Effect.try({
    try: () =>
      execFileSync("git", [...args], {
        cwd,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }),
    catch: (cause) =>
      new HarnessCommandError({
        cause,
        command: ["git", ...args].join(" "),
      }),
  })
}

function queryPostgresEffect<Row extends QueryResultRow>(options: {
  readonly databaseUrl: string
  readonly operation: string
  readonly query: string
  readonly timeoutMs?: number
  readonly values?: readonly unknown[]
}) {
  return Effect.scoped(
    Effect.gen(function* () {
      const client = yield* acquirePostgresClientEffect(options)
      const result = yield* Effect.tryPromise({
        try: () => {
          const values = options.values ? [...options.values] : undefined

          return values
            ? client.query<Row>(options.query, values)
            : client.query<Row>(options.query)
        },
        catch: (cause) =>
          new HarnessPostgresError({
            cause,
            databaseUrl: options.databaseUrl,
            operation: options.operation,
          }),
      })

      return result.rows
    })
  )
}

function acquirePostgresClientEffect(options: {
  readonly databaseUrl: string
  readonly operation: string
  readonly timeoutMs?: number
}) {
  return Effect.acquireRelease(
    Effect.tryPromise({
      try: async () => {
        const client = new Client({
          connectionString: options.databaseUrl,
          connectionTimeoutMillis: options.timeoutMs ?? 2000,
        })

        await client.connect()

        return client
      },
      catch: (cause) =>
        new HarnessPostgresError({
          cause,
          databaseUrl: options.databaseUrl,
          operation: options.operation,
        }),
    }),
    (client) => Effect.promise(() => client.end().catch(() => undefined))
  )
}

function processExists(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return readErrorCode(error) === "EPERM"
  }
}

function readErrorCode(error: unknown): unknown {
  if (typeof error !== "object" || error === null) {
    return undefined
  }

  return Object.getOwnPropertyDescriptor(error, "code")?.value
}
