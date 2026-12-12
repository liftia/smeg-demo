import { TriangleAlert } from 'lucide-react'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import type { Ticket } from '../contract.ts'
import { quantity } from '../lib/format.ts'
import { allStruck } from '../lib/ticket.ts'

type Props = {
  ticket: Ticket
  busy: boolean
  onAdvance: () => void
  onSeen: () => void
}

export function TicketCard({ ticket, busy, onAdvance, onSeen }: Props) {
  const banner = ticket.banner ?? null
  const toSee = banner?.level === 'alert'
  const toRemove = allStruck(ticket)

  return (
    <Card className={cn('slip rounded-t-none pt-5', toSee && 'outline-destructive outline-6', toRemove && 'hatched')}>
      <CardHeader>
        <CardTitle className="border-card-foreground flex items-center justify-between gap-2 border-b-[3px] pb-2.5">
          <span className="font-mono text-4xl leading-none font-bold tracking-tight">n° {ticket.number}</span>
          <Badge
            variant="outline"
            className="border-card-foreground text-card-foreground font-heading h-auto rounded-none border-[3px] px-2.5 py-1 text-[22px] leading-none font-extrabold"
          >
            Table {ticket.table}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {banner !== null && (
          <Alert
            variant={banner.level === 'alert' ? 'destructive' : 'default'}
            role={banner.level === 'alert' ? 'alert' : 'note'}
          >
            <AlertTitle className="font-heading flex min-w-0 flex-wrap items-center justify-end gap-2 text-[22px] leading-tight font-extrabold">
              {toSee && <TriangleAlert className="size-8 shrink-0" />}
              <span className="flex-1">{banner.text}</span>
              {toSee && (
                <Button
                  variant="destructive"
                  size="xl"
                  className="min-w-0 px-3"
                  aria-label={`Allergie vue, ticket n° ${ticket.number}`}
                  disabled={busy}
                  onClick={onSeen}
                >
                  Vu
                </Button>
              )}
            </AlertTitle>
          </Alert>
        )}
        <ul className="flex flex-col gap-3">
          {ticket.lines.map((line) => {
            const struck = line.struck === true
            return (
              <li key={line.id} className="flex flex-col items-start gap-1.5">
                <div className={struck ? 'line-through decoration-[3px]' : undefined}>
                  <p className="text-xl font-bold text-pretty">{quantity(line.quantity, line.dish)}</p>
                  {line.note !== null && (
                    <p className="bg-accent mt-1.5 ml-3.5 w-fit px-2 py-px text-xl font-bold">{line.note}</p>
                  )}
                </div>
                {line.mark != null && (
                  <Badge variant="mark">{line.mark}</Badge>
                )}
              </li>
            )
          })}
        </ul>
        <Button
          size="xl"
          className="self-end"
          aria-label={toRemove ? `Retirer le ticket n° ${ticket.number}` : `Faire avancer le ticket n° ${ticket.number}`}
          disabled={busy || (toSee && !toRemove)}
          onClick={onAdvance}
        >
          {toRemove ? 'Retirer' : '→'}
        </Button>
      </CardContent>
    </Card>
  )
}
