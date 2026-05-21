import { inspect } from "node:util"

import { Console, Data, Effect, FileSystem, Layer, Path, Stdio, Terminal } from "effect"
import { CliError, CliOutput, Command } from "effect/unstable/cli"
import { ChildProcessSpawner } from "effect/unstable/process"

export class BufferedCliError extends Data.TaggedError("BufferedCliError")<{
  readonly cause: CliError.CliError
  readonly message: string
  readonly output: string
}> {
  constructor(args: { readonly cause: CliError.CliError; readonly output: string }) {
    super({
      ...args,
      message: args.cause.message,
    })
  }
}

export function runBufferedCliCommandEffect<Name extends string, Input, ContextInput, E, R>({
  argv,
  command,
  version,
}: {
  readonly argv: readonly string[]
  readonly command: Command.Command<Name, Input, ContextInput, E, R>
  readonly version: string
}): Effect.Effect<string, BufferedCliError | E, R> {
  const cliOutput = createBufferedCliOutput()

  return Effect.gen(function* () {
    yield* Command.runWith(command, { version })(normalizeArgvForEffectCli(argv)).pipe(
      Effect.provide(createEffectCliEnvironmentLayer(cliOutput)),
      Effect.provide(CliOutput.layer(CliOutput.defaultFormatter({ colors: false }))),
      Effect.provideService(Console.Console, cliOutput.console),
      Effect.catchIf(CliError.isCliError, (error) =>
        Effect.fail(
          new BufferedCliError({
            cause: error,
            output: cliOutput.value(),
          })
        )
      )
    )

    return cliOutput.value()
  })
}

function normalizeArgvForEffectCli(argv: readonly string[]): readonly string[] {
  return argv.length === 0 ? ["--help"] : argv
}

type BufferedCliOutput = {
  readonly append: (text: string) => void
  readonly console: Console.Console
  readonly value: () => string
}

function createBufferedCliOutput(): BufferedCliOutput {
  let output = ""
  const append = (text: string) => {
    output += text
  }
  const writeLine = (args: ReadonlyArray<unknown>) => {
    append(`${args.map(formatConsoleArg).join(" ")}\n`)
  }

  return {
    append,
    value: () => output,
    console: {
      assert(condition: boolean, ...args: ReadonlyArray<unknown>) {
        if (!condition) {
          writeLine(args.length > 0 ? ["Assertion failed:", ...args] : ["Assertion failed"])
        }
      },
      clear() {
        output = ""
      },
      count() {},
      countReset() {},
      debug(...args: ReadonlyArray<unknown>) {
        writeLine(args)
      },
      dir(item: unknown) {
        writeLine([inspect(item, { colors: false, depth: 5 })])
      },
      dirxml(...args: ReadonlyArray<unknown>) {
        writeLine(args)
      },
      error(...args: ReadonlyArray<unknown>) {
        writeLine(args)
      },
      group(...args: ReadonlyArray<unknown>) {
        if (args.length > 0) {
          writeLine(args)
        }
      },
      groupCollapsed(...args: ReadonlyArray<unknown>) {
        if (args.length > 0) {
          writeLine(args)
        }
      },
      groupEnd() {},
      info(...args: ReadonlyArray<unknown>) {
        writeLine(args)
      },
      log(...args: ReadonlyArray<unknown>) {
        writeLine(args)
      },
      table(tabularData: unknown) {
        writeLine([inspect(tabularData, { colors: false, depth: 5 })])
      },
      time() {},
      timeEnd() {},
      timeLog(_label?: string, ...args: ReadonlyArray<unknown>) {
        if (args.length > 0) {
          writeLine(args)
        }
      },
      trace(...args: ReadonlyArray<unknown>) {
        writeLine(args)
      },
      warn(...args: ReadonlyArray<unknown>) {
        writeLine(args)
      },
    },
  }
}

function formatConsoleArg(arg: unknown): string {
  return typeof arg === "string" ? arg : inspect(arg, { colors: false, depth: 5 })
}

function createEffectCliEnvironmentLayer(output: BufferedCliOutput) {
  const terminal = Terminal.make({
    columns: Effect.succeed(120),
    rows: Effect.succeed(40),
    readInput: Effect.die("Harness CLI does not support interactive terminal input."),
    readLine: Effect.fail(new Terminal.QuitError()),
    display: (text) =>
      Effect.sync(() => {
        output.append(text)
      }),
  })

  return Layer.mergeAll(
    FileSystem.layerNoop({}),
    Path.layer,
    Stdio.layerTest({}),
    Layer.succeed(Terminal.Terminal)(terminal),
    Layer.succeed(ChildProcessSpawner.ChildProcessSpawner)(
      ChildProcessSpawner.make(() =>
        Effect.die("Harness CLI does not use Effect child process spawning.")
      )
    )
  )
}
