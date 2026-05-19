import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Tailwind,
  Text,
} from "@react-email/components"

export type WelcomeEmailProps = {
  readonly name: string
  readonly productName?: string
}

export function WelcomeEmail({
  name,
  productName = "Harness Template",
}: WelcomeEmailProps) {
  return (
    <Tailwind>
      <Html>
        <Head />
        <Preview>Welcome to {productName}</Preview>
        <Body className="bg-zinc-50 font-sans">
          <Container className="mx-auto py-12">
            <Section className="rounded-md bg-white p-8">
              <Heading className="m-0 text-2xl text-zinc-950">
                Welcome, {name}
              </Heading>
              <Text className="mb-0 text-zinc-600">
                Your {productName} workspace is ready.
              </Text>
            </Section>
          </Container>
        </Body>
      </Html>
    </Tailwind>
  )
}

WelcomeEmail.PreviewProps = {
  name: "Jane Smith",
  productName: "Harness Template",
} satisfies WelcomeEmailProps

export default WelcomeEmail
