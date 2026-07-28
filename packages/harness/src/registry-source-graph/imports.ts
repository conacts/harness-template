import { isBuiltin } from "node:module"

import ts from "typescript"

import { isForbiddenRegistryImportSpecifier } from "./safety.js"
import { compareCodeUnits } from "./utils.js"

export function extractPackageImports(source: string): readonly string[] {
  const matches = new Set<string>()
  const sourceFile = ts.createSourceFile(
    "registry-source.tsx",
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX
  )

  const recordSpecifier = (specifier: string): void => {
    if (isForbiddenRegistryImportSpecifier(specifier)) {
      matches.add(specifier)
    } else if (isRelativeImportSpecifier(specifier)) {
      matches.add(specifier)
    } else if (
      !specifier.startsWith("#") &&
      !specifier.startsWith("bun:") &&
      !isBuiltin(specifier)
    ) {
      matches.add(toImportedPackageName(specifier))
    }
  }

  const visit = (node: ts.Node): void => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier !== undefined &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      recordSpecifier(node.moduleSpecifier.text)
    } else if (ts.isImportEqualsDeclaration(node)) {
      const moduleReference: ts.ModuleReference = node.moduleReference

      if (
        moduleReference.kind === ts.SyntaxKind.ExternalModuleReference &&
        ts.isStringLiteralLike(moduleReference.expression)
      ) {
        recordSpecifier(moduleReference.expression.text)
      }
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteralLike(node.argument.literal)
    ) {
      recordSpecifier(node.argument.literal.text)
    } else if (ts.isCallExpression(node)) {
      const argument = node.arguments[0]
      const isImportCall = node.expression.kind === ts.SyntaxKind.ImportKeyword
      const isRequireCall = ts.isIdentifier(node.expression) && node.expression.text === "require"
      const isRequireResolveCall =
        ts.isPropertyAccessExpression(node.expression) &&
        ts.isIdentifier(node.expression.expression) &&
        node.expression.expression.text === "require" &&
        node.expression.name.text === "resolve"
      const isImportMetaResolveCall =
        ts.isPropertyAccessExpression(node.expression) &&
        ts.isMetaProperty(node.expression.expression) &&
        node.expression.expression.keywordToken === ts.SyntaxKind.ImportKeyword &&
        node.expression.expression.name.text === "meta" &&
        node.expression.name.text === "resolve"

      if (
        argument !== undefined &&
        ts.isStringLiteralLike(argument) &&
        (isImportCall || isRequireCall || isRequireResolveCall || isImportMetaResolveCall)
      ) {
        recordSpecifier(argument.text)
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return [...matches].sort(compareCodeUnits)
}

export function isRelativeImportSpecifier(specifier: string): boolean {
  return (
    specifier === "." ||
    specifier === ".." ||
    specifier.startsWith("./") ||
    specifier.startsWith("../")
  )
}

function toImportedPackageName(specifier: string): string {
  const segments = specifier.split("/")

  return specifier.startsWith("@") ? segments.slice(0, 2).join("/") : (segments[0] ?? specifier)
}
