import { PasswordAuthForm } from "@/components/password-auth-form"
import { getPasswordAuthErrorMessage, getPasswordAuthReturnTo } from "@/lib/password-auth-errors"

export default async function SignInPage({
  searchParams,
}: {
  readonly searchParams: Promise<{
    readonly error?: string | string[]
    readonly returnTo?: string | string[]
  }>
}): Promise<React.JSX.Element> {
  const { error, returnTo } = await searchParams

  return (
    <PasswordAuthForm
      mode="sign-in"
      errorMessage={getPasswordAuthErrorMessage(error)}
      returnTo={getPasswordAuthReturnTo(returnTo)}
    />
  )
}
