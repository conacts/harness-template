export function readFormDataString(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value : ""
}
