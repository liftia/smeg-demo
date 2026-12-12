import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import type { BoardLine } from '../contract.ts'
import { call, sentence } from '../lib/api.ts'
import { useLock } from '../lib/useLock.ts'

type Props = {
  lines: BoardLine[] | null
  error: string | null
  reload: () => Promise<void>
  report: (message: string | null) => void
}

export function Board({ lines, error, reload, report }: Props) {
  const { busy, guard } = useLock()

  function sellOut(line: BoardLine) {
    return guard(async () => {
      try {
        await call<BoardLine[]>('POST', `/api/kitchen/board/${line.dishId}/sell-out`)
        report(null)
      } catch (e) {
        report(sentence(e))
      }
      await reload()
    })
  }

  return (
    <Card aria-label="Quantités limitées" className="text-foreground border-4 bg-black/40">
      <CardHeader>
        <CardTitle className="font-heading border-b-[3px] pb-2.5 text-3xl leading-none font-extrabold">Quantités limitées</CardTitle>
      </CardHeader>
      <CardContent>
        {error !== null && (
          <div role="status" className="flex flex-col items-start gap-2">
            <p>Quantités limitées indisponibles : {error}</p>
            <Button variant="outline" size="sm" onClick={reload}>
              Réessayer
            </Button>
          </div>
        )}
        {error === null && lines?.length === 0 && (
          <p className="text-xl font-bold">Aucun plat en quantité limitée pour ce service.</p>
        )}
        <ul className="flex flex-col gap-4">
          {(error === null ? (lines ?? []) : []).map((line) => (
            <li key={line.dishId} className="flex flex-col gap-2">
              <p className={cn('text-xl leading-tight font-bold text-pretty', line.soldOut && 'line-through decoration-[3px]')}>
                {line.dish}
              </p>
              <div className="flex items-center justify-between gap-2">
                <span className="text-primary font-mono text-2xl font-bold whitespace-nowrap">{line.soldOut ? 'Épuisé' : `reste ${line.remaining}`}</span>
                <Button
                  variant="outline"
                  aria-label={`Déclarer épuisé : ${line.dish}`}
                  disabled={busy || line.soldOut}
                  onClick={() => sellOut(line)}
                >
                  Épuisé
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
