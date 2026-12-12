import { Button } from '@/components/ui/button'
import { Board } from '../components/Board.tsx'
import { LoadError } from '../components/LoadError.tsx'
import { TicketCard } from '../components/TicketCard.tsx'
import type { BoardLine, Ticket, TicketStatus } from '../contract.ts'
import { call, sentence } from '../lib/api.ts'
import { STATUS_LABELS } from '../lib/labels.ts'
import { expected } from '../lib/ticket.ts'
import { useData } from '../lib/useData.ts'
import { useLock } from '../lib/useLock.ts'

type Props = {
  report: (message: string | null) => void
}

export const COLUMNS: TicketStatus[] = ['todo', 'in-progress', 'ready']

export function Tickets({ report }: Props) {
  const { data: tickets, error, reload } = useData<Ticket[]>('/api/kitchen/tickets')

  const board = useData<BoardLine[]>('/api/kitchen/board')

  const { busy, guard } = useLock()

  async function refresh() {
    await Promise.all([reload(), board.reload()])
  }

  function act(ticket: Ticket, gesture: 'advance' | 'seen') {
    return guard(async () => {
      try {
        const body = gesture === 'seen' ? { text: ticket.banner?.text } : { expected: expected(ticket) }
        await call<Ticket>('POST', `/api/kitchen/tickets/${ticket.id}/${gesture}`, body)
        report(null)
      } catch (e) {
        report(sentence(e))
      }
      await reload()
    })
  }

  if (error !== null) return <LoadError message={error} onRetry={reload} />
  if (tickets === null) return null

  return (
    <div className="flex flex-col gap-4">
      <Button variant="outline" className="self-start" onClick={refresh}>
        Rafraîchir
      </Button>
      {tickets.length === 0 && <p className="font-heading text-3xl font-bold">Aucun ticket. La cuisine reste à votre écoute.</p>}
      <div className="grid grid-cols-[1fr_17rem] items-start gap-4">
        <div className="grid grid-cols-3 gap-4">
          {COLUMNS.map((status) => {
            const column = tickets.filter((ticket) => ticket.status === status)
            return (
              <section key={status} aria-label={STATUS_LABELS[status]} className="group bg-muted flex min-h-44 flex-col gap-4 rounded-lg p-3">
                <h2 className="font-heading flex items-center gap-2.5 px-0.5 pt-1 text-3xl leading-none font-extrabold">
                  <span
                    aria-hidden="true"
                    className="group-last:bg-foreground size-5 shrink-0 rounded-full border-[3px] group-nth-2:bg-linear-[90deg,var(--foreground)_50%,transparent_50%]"
                  />
                  {STATUS_LABELS[status]} <span className="font-mono text-2xl font-bold">({column.length})</span>
                </h2>
                {column.map((ticket) => (
                  <TicketCard
                    key={ticket.id}
                    ticket={ticket}
                    busy={busy}
                    onAdvance={() => act(ticket, 'advance')}
                    onSeen={() => act(ticket, 'seen')}
                  />
                ))}
              </section>
            )
          })}
        </div>
        <Board lines={board.data} error={board.error} reload={board.reload} report={report} />
      </div>
    </div>
  )
}
