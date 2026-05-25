import type { LucideIcon } from "lucide-react"

import { Badge } from "@repo/ui/components/badge"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@repo/ui/components/card"

type QueueItem = {
  detail: string
  icon: LucideIcon
  status: string
  title: string
}

export function WorkQueue({
  items,
  title,
}: {
  items: readonly QueueItem[]
  title: string
}): React.JSX.Element {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardAction>
          <Badge variant="outline">{items.length}</Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-4">
        {items.map((item) => {
          const Icon = item.icon

          return (
            <article key={item.title} className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <div className="flex min-w-0 gap-3">
                <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-medium">{item.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{item.detail}</p>
                </div>
              </div>
              <div className="sm:justify-self-end">
                <Badge variant="secondary">{item.status}</Badge>
              </div>
            </article>
          )
        })}
      </CardContent>
    </Card>
  )
}
