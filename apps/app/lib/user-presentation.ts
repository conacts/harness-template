export function getUserAvatarUrl(email: string): string {
  return `https://avatar.vercel.sh/${encodeURIComponent(email)}.svg?size=24`
}

export function getUserInitials(input: { readonly email: string; readonly name: string }): string {
  const nameInitials = input.name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("")

  return nameInitials || input.email.slice(0, 2).toUpperCase()
}
