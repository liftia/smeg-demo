import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { LoadError } from '../components/LoadError.tsx'
import { call, sentence } from '../lib/api.ts'
import {
  CATEGORY_LABELS,
  DECISION_LABELS,
  FIELD_LABELS,
  SERVICE_LABELS,
  dayLabel,
  fieldText,
  segments,
  type Analysis,
  type Field,
  type ModelNames,
  type OfficeRequest,
  type OfficeRequests,
  type Schedule,
} from '../lib/office.ts'
import { useData } from '../lib/useData.ts'
import { useLock } from '../lib/useLock.ts'

type Props = {
  report: (message: string | null) => void
}

export function Office({ report }: Props) {
  const inbox = useData<OfficeRequests>('/api/office/requests')
  const schedule = useData<Schedule>('/api/office/schedule')
  const [chosen, setChosen] = useState<number | null>(null)
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [hovered, setHovered] = useState<Field | null>(null)
  const { busy, guard } = useLock()

  function choose(id: number) {
    setChosen(id)
    setAnalysis(null)
    setHovered(null)
  }

  function analyze(id: number) {
    return guard(async () => {
      try {
        setAnalysis(await call<Analysis>('POST', `/api/office/requests/${id}/analyze`))
        report(null)
      } catch (e) {
        report(sentence(e))
      }
      await schedule.reload()
    })
  }

  if (inbox.error !== null) return <LoadError message={inbox.error} onRetry={inbox.reload} />
  if (inbox.data === null) return null

  const requests = inbox.data.requests
  const request = requests.find((r) => r.id === chosen) ?? null
  // Une réponse lente peut arriver après un changement de demande : elle ne s'affiche que sur la sienne.
  const shown = analysis !== null && analysis.id === chosen ? analysis : null

  return (
    <div className="flex flex-col gap-5">
      <div role="group" aria-label="Demandes" className="flex flex-wrap items-center gap-3">
        {requests.map((r, index) => (
          <Button
            key={r.id}
            variant={r.id === chosen ? 'default' : 'outline'}
            aria-pressed={r.id === chosen}
            className="h-auto py-2 text-base"
            onClick={() => choose(r.id)}
          >
            <span className="font-mono font-bold">D{index + 1}</span> {r.subject}
          </Button>
        ))}
        <Button disabled={busy || request === null} className="h-auto py-2 text-base font-bold" onClick={() => request !== null && analyze(request.id)}>
          Analyser
        </Button>
      </div>

      {request === null && <p className="font-heading text-2xl font-bold">Choisissez une demande, puis « Analyser ».</p>}

      {request !== null && (
        <>
          {shown !== null && <Decision analysis={shown} />}
          <div className="grid grid-cols-[3fr_2fr] items-start gap-4">
            <Message request={request} hovered={hovered} />
            <Extraction analysis={shown} onHover={setHovered} />
          </div>
        </>
      )}

      <Models models={shown?.models ?? inbox.data.models} />
      <Week schedule={schedule.data} error={schedule.error} reload={schedule.reload} />
    </div>
  )
}

function Decision({ analysis }: { analysis: Analysis }) {
  const refused = analysis.decision === 'refuse'
  return (
    <section aria-label="Décision" className={cn('border-l-8 pl-4', refused ? 'border-destructive' : 'border-primary')}>
      <p className="font-heading text-3xl font-extrabold">{DECISION_LABELS[analysis.decision] ?? analysis.decision}</p>
      {analysis.justification.map((line) => (
        <p key={line} className="text-lg">
          {line}
        </p>
      ))}
    </section>
  )
}

function Message({ request, hovered }: { request: OfficeRequest; hovered: Field | null }) {
  const span = hovered !== null && hovered.start !== null && hovered.end !== null ? { start: hovered.start, end: hovered.end } : null
  return (
    <Card aria-label="Message" className="slip rounded-t-none pt-5">
      <CardHeader>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 font-mono text-sm">
          <dt className="font-bold">De</dt>
          <dd>{request.from}</dd>
          <dt className="font-bold">Objet</dt>
          <dd>{request.subject}</dd>
          <dt className="font-bold">Date</dt>
          <dd>{request.date}</dd>
        </dl>
      </CardHeader>
      <CardContent>
        <p className="text-lg leading-relaxed whitespace-pre-wrap">
          {segments(request.body, span).map((segment, index) =>
            segment.marked ? (
              <mark key={index} className="bg-primary text-primary-foreground rounded-sm px-0.5">
                {segment.text}
              </mark>
            ) : (
              <span key={index}>{segment.text}</span>
            ),
          )}
        </p>
      </CardContent>
    </Card>
  )
}

function Extraction({ analysis, onHover }: { analysis: Analysis | null; onHover: (field: Field | null) => void }) {
  if (analysis === null) return <p className="text-lg">Pas encore analysée.</p>
  return (
    <section aria-label="Extraction" className="flex flex-col gap-3">
      <p className="font-heading text-2xl font-extrabold">
        Catégorie : {analysis.category === null ? 'illisible' : (CATEGORY_LABELS[analysis.category] ?? analysis.category)}
      </p>
      <ul className="flex flex-col gap-2" onMouseLeave={() => onHover(null)}>
        {analysis.fields.map((field, index) => (
          <li
            key={index}
            tabIndex={0}
            onMouseEnter={() => onHover(field)}
            onFocus={() => onHover(field)}
            onBlur={() => onHover(null)}
            className="hover:border-primary focus:border-primary flex items-baseline justify-between gap-3 border-b-2 border-dashed pb-1 outline-none"
          >
            <span className="text-muted-foreground">{FIELD_LABELS[field.key] ?? field.key}</span>
            <span className={cn('text-xl font-bold', field.key === 'allergy' && 'bg-destructive px-1.5 text-white')}>
              {fieldText(field)}
              {field.start === null && <span className="text-muted-foreground ml-2 text-sm font-normal">(introuvable dans le texte)</span>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Models({ models }: { models: ModelNames }) {
  return (
    <p className="font-mono text-sm">
      Système 1 : {models.fast ?? 'non défini'} · Système 2 : {models.strong ?? 'non défini'}
      {models.mode === 'replay' ? ' · rejeu' : ''}
    </p>
  )
}

function Week({ schedule, error, reload }: { schedule: Schedule | null; error: string | null; reload: () => Promise<void> }) {
  if (error !== null) return <LoadError message={`Planning indisponible : ${error}`} onRetry={reload} />
  if (schedule === null) return null
  return (
    <Card aria-label="Planning de la semaine" className="text-foreground border-4 bg-black/40">
      <CardHeader>
        <CardTitle className="font-heading border-b-[3px] pb-2.5 text-3xl leading-none font-extrabold">Planning de la semaine</CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-6 gap-3">
        {schedule.days.map((day) => (
          <div key={day.date} className="flex flex-col gap-2">
            <h3 className="font-heading text-xl font-bold capitalize">{dayLabel(day.date)}</h3>
            {day.services.map((slot) => {
              const taken = slot.tables.filter((t) => t.reservation !== null)
              return (
                <div key={slot.service} className="bg-card text-card-foreground rounded-sm p-2 text-sm">
                  <p className="font-bold capitalize">{SERVICE_LABELS[slot.service]}</p>
                  {taken.length === 0 && <p className="opacity-70">Tout est libre</p>}
                  <ul>
                    {taken.map((t) => (
                      <li key={t.number}>
                        <span className="font-mono font-bold">T{t.number}</span> {t.reservation?.name} ({t.reservation?.covers})
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })}
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
