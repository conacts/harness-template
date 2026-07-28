declare module "@vercel/ncc" {
  export type NccAsset = {
    readonly permissions?: number
    readonly source: string | Uint8Array
  }

  export type NccOptions = {
    readonly cache: boolean
    readonly minify: boolean
    readonly quiet: boolean
    readonly sourceMap: boolean
    readonly sourceMapRegister: boolean
    readonly target: string
  }

  export type NccResult = {
    readonly assets: Readonly<Record<string, NccAsset>>
    readonly code: string
    readonly map?: string
  }

  export default function ncc(entry: string, options: NccOptions): Promise<NccResult>
}
