import { useState } from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { LoadError } from '../components/LoadError.tsx'
import { bookingText, quoteSpan, senderName, type InboxRow, type InboxView } from '../lib/inbox.ts'
import { CATEGORY_LABELS, segments } from '../lib/office.ts'
import { useData } from '../lib/useData.ts'

const HEADINGS = ['Expéditeur', 'Objet', 'Catégorie', 'À faire', 'Extrait', 'Issue']

export function Inbox() {
  const inbox = useData<InboxView>('/api/office/inbox')
  const [chosen, setChosen] = useState<number | null>(null)

  if (inbox.error !== null) return <LoadError message={inbox.error} onRetry={inbox.reload} />
  if (inbox.data === null) return null

  const { rows, source, error, unknown } = inbox.data
  const row = rows.find((r) => r.id === chosen) ?? null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <p className="font-heading text-xl font-bold">
          {source === 'triage' ? 'Tri : inbox/triage.json' : source === 'example' ? 'Pas encore de tri : une ligne en exemple' : 'Pas encore de tri'}
        </p>
        <Button variant="outline" size="sm" onClick={() => void inbox.reload()}>
          Rafraîchir
        </Button>
      </div>
      {error !== null && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {unknown.length > 0 && (
        <Alert variant="destructive">
          <AlertDescription>Lignes sans mail dans la boîte : {unknown.join(', ')}</AlertDescription>
        </Alert>
      )}
      <div className="overflow-x-auto">
        <table aria-label="Boîte" className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b-4">
              <th className="p-2 font-mono">#</th>
              {HEADINGS.map((heading) => (
                <th key={heading} className="font-heading p-2 text-lg">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Line key={r.id} row={r} example={source === 'example'} chosen={r.id === chosen} onChoose={() => setChosen(r.id === chosen ? null : r.id)} />
            ))}
          </tbody>
        </table>
      </div>
      {row !== null && <Mail row={row} />}
    </div>
  )
}

function Line({ row, example, chosen, onChoose }: { row: InboxRow; example: boolean; chosen: boolean; onChoose: () => void }) {
  const triage = row.triage
  return (
    <tr
      tabIndex={0}
      aria-selected={chosen}
      onClick={onChoose}
      onKeyDown={(event) => (event.key === 'Enter' || event.key === ' ') && onChoose()}
      className={cn('cursor-pointer border-b-2 align-top outline-none', triage === null && 'opacity-50', chosen && 'bg-primary/15', 'focus:bg-primary/10')}
    >
      <td className="p-2 font-mono">{String(row.id).padStart(2, '0')}</td>
      <td className="p-2">{senderName(row.from)}</td>
      <td className="p-2">{row.subject}</td>
      <td className="p-2">
        {triage !== null && (
          <span className="flex flex-wrap items-center gap-1.5">
            {triage.category === null ? '—' : (CATEGORY_LABELS[triage.category] ?? triage.category)}
            {triage.review && <Badge className="bg-destructive text-white">À vérifier</Badge>}
            {example && <Badge variant="outline">exemple</Badge>}
          </span>
        )}
      </td>
      <td className="p-2">
        {triage?.action}
        {triage?.booking != null && <span className="text-muted-foreground block text-sm">{bookingText(triage.booking)}</span>}
        {row.malformed !== null && <span className="text-destructive block text-sm font-bold">Ligne mal formée : {row.malformed}</span>}
      </td>
      <td className="p-2 italic">{triage !== null && triage.quote !== '' ? `« ${triage.quote} »` : ''}</td>
      <td className="p-2">
        {triage?.issue != null && (
          <a href={triage.issue} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()} className="text-primary font-bold underline">
            {triage.issue.replace(/^.*\/issues\//, 'n° ')}
          </a>
        )}
      </td>
    </tr>
  )
}

function Mail({ row }: { row: InboxRow }) {
  const span = row.triage === null ? null : quoteSpan(row.body, row.triage.quote)
  return (
    <Card aria-label="Mail" className="slip rounded-t-none pt-5">
      <CardHeader>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 font-mono text-sm">
          <dt className="font-bold">De</dt>
          <dd>{row.from}</dd>
          <dt className="font-bold">Objet</dt>
          <dd>{row.subject}</dd>
          <dt className="font-bold">Date</dt>
          <dd>{row.date}</dd>
        </dl>
      </CardHeader>
      <CardContent>
        <p className="text-lg leading-relaxed whitespace-pre-wrap">
          {segments(row.body, span).map((segment, index) =>
            segment.marked ? (
              <mark key={index} className="bg-primary text-primary-foreground rounded-sm px-0.5">
                {segment.text}
              </mark>
            ) : (
              <span key={index}>{segment.text}</span>
            ),
          )}
        </p>
        {row.triage !== null && row.triage.quote !== '' && span === null && (
          <p className="text-destructive mt-2 font-bold">Extrait introuvable dans le mail.</p>
        )}
      </CardContent>
    </Card>
  )
}
