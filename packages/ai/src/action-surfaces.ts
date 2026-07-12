import type { AiService } from "./service.js"

export const aiSdkSurfaceMethods = {
  generateObject: defineAiServiceSdkMethod("generateObjectEffect"),
} as const

export const aiSdkSurfaceMethodCatalog = [aiSdkSurfaceMethods.generateObject] as const

function defineAiServiceSdkMethod<const Method extends Extract<keyof AiService, string>>(
  method: Method
): `AiService.${Method}` {
  return `AiService.${method}`
}
