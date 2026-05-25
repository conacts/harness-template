export const currentUser = {
  email: "member@harness.local",
  initials: "HM",
} as const

export function getUserAvatarUrl(email: string) {
  return `https://avatar.vercel.sh/${encodeURIComponent(email)}.svg?size=24`
}
