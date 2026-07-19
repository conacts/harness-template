import { PasswordAuthForm } from "@/components/password-auth-form"
import { getPasswordAuthErrorMessage } from "@/lib/password-auth-errors"

export default async function SignUpPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ readonly error?: string | string[] }>
}): Promise<React.JSX.Element> {
  const { error } = await searchParams

  return <PasswordAuthForm mode="sign-up" errorMessage={getPasswordAuthErrorMessage(error)} />
}
