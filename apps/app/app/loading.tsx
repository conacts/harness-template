import { Card, CardContent } from "@repo/ui/components/card"
import { Skeleton } from "@repo/ui/components/skeleton"

export default function Loading(): React.JSX.Element {
  return (
    <main className="mx-auto grid min-h-screen w-full max-w-7xl gap-4 px-4 py-5 sm:px-6 lg:px-8">
      <span className="sr-only">Loading organization dashboard</span>
      <Card aria-hidden="true">
        <CardContent className="grid gap-3">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-80 max-w-full" />
        </CardContent>
      </Card>
      <div className="grid gap-4 md:grid-cols-3" aria-hidden="true">
        {[0, 1, 2].map((item) => (
          <Card key={item} size="sm">
            <CardContent className="grid gap-3">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-3 w-36" />
            </CardContent>
          </Card>
        ))}
      </div>
    </main>
  )
}
