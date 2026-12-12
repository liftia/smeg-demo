export type Service = 'lunch' | 'dinner'

export type OfficeRequest = { id: number; from: string; subject: string; date: string; body: string }

export type ModelNames = { fast: string | null; strong: string | null; mode: string }

export type OfficeRequests = { models: ModelNames; requests: OfficeRequest[] }

export type Span = { start: number; end: number }

export type Field = { key: string; value: string; quote: string; start: number | null; end: number | null }

export type Analysis = {
  id: number
  category: string | null
  fields: Field[]
  decision: string
  justification: string[]
  reservation: { date: string; service: Service; table: number; covers: number; name: string } | null
  models: ModelNames
}

export type Schedule = {
  days: {
    date: string
    services: { service: Service; tables: { number: number; seats: number; reservation: { name: string; covers: number } | null }[] }[]
  }[]
}

export const CATEGORY_LABELS: Record<string, string> = {
  reservation: 'Réservation',
  complaint: 'Réclamation',
  review: 'Avis',
  'special-request': 'Demande spéciale',
  supplier: 'Fournisseur',
  'software-bug': 'Anomalie logicielle',
  'feature-request': "Demande d'évolution",
  ignore: 'À ignorer',
}

export const DECISION_LABELS: Record<string, string> = {
  accept: 'Accepter',
  'propose-other-service': 'Proposer un autre service',
  refuse: 'Refuser',
  'manager-review': 'À vérifier par la gérante',
}

export const FIELD_LABELS: Record<string, string> = {
  name: 'Nom',
  date: 'Date',
  service: 'Service',
  covers: 'Couverts',
  allergy: 'Allergie',
  dish: 'Plat cité',
}

export const SERVICE_LABELS: Record<Service, string> = { lunch: 'midi', dinner: 'soir' }

const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']

export function segments(text: string, span: Span | null): { text: string; marked: boolean }[] {
  if (span === null || span.start < 0 || span.end > text.length || span.start >= span.end) return [{ text, marked: false }]
  return [
    { text: text.slice(0, span.start), marked: false },
    { text: text.slice(span.start, span.end), marked: true },
    { text: text.slice(span.end), marked: false },
  ].filter((segment) => segment.text !== '')
}

export function fieldText(field: { key: string; value: string }): string {
  return field.key === 'service' && (field.value === 'lunch' || field.value === 'dinner') ? SERVICE_LABELS[field.value] : field.value
}

export function dayLabel(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`)
  return `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()}`
}
