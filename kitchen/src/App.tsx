import { useState } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Evals } from './screens/Evals.tsx'
import { Inbox } from './screens/Inbox.tsx'
import { Office } from './screens/Office.tsx'
import { Tickets } from './screens/Tickets.tsx'

type Tab = 'tickets' | 'office' | 'inbox' | 'evals'

const TABS: { key: Tab; label: string }[] = [
  { key: 'tickets', label: 'Tickets' },
  { key: 'office', label: 'Bureau › Demandes' },
  { key: 'inbox', label: 'Bureau › Boîte' },
  { key: 'evals', label: 'Bureau › Évals' },
]

export function App() {
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('tickets')

  return (
    <div className="flex min-h-screen flex-col gap-4 p-6">
      <header className="border-primary flex items-center gap-3.5 border-b-4 pb-3.5">
        <svg viewBox="0 0 48 48" aria-hidden="true" className="size-11">
          <rect width="48" height="48" className="fill-primary" />
          <path d="M15 8v13a9 9 0 0 0 7 8.8V40h4V29.8A9 9 0 0 0 33 21V8h-4v12h-3V8h-4v12h-3V8z" className="fill-primary-foreground" />
        </svg>
        <h1 className="font-heading text-3xl font-extrabold tracking-tight">Fourchette & Cie — Cuisine</h1>
      </header>
      <Alert role="note" className="border-foreground text-foreground border-2 border-dashed bg-transparent">
        <AlertDescription className="text-foreground font-semibold">
          Données fictives de formation. Toute ressemblance avec un restaurant rentable serait fortuite.
        </AlertDescription>
      </Alert>
      {error !== null && (
        <Alert variant="destructive" role="alert">
          <AlertTitle className="text-xl font-bold">{error}</AlertTitle>
          <AlertDescription>
            <Button variant="outline" size="sm" onClick={() => setError(null)}>
              Fermer
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <nav role="tablist" aria-label="Écrans" className="flex gap-2">
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => {
              setTab(key)
              setError(null)
            }}
            className={cn(
              'font-heading border-b-4 px-3 py-1.5 text-xl font-bold',
              tab === key ? 'border-primary text-primary' : 'border-transparent opacity-80 hover:opacity-100',
            )}
          >
            {label}
          </button>
        ))}
      </nav>
      <main className="flex-1">
        {tab === 'tickets' && <Tickets report={setError} />}
        {tab === 'office' && <Office report={setError} />}
        {tab === 'inbox' && <Inbox />}
        {tab === 'evals' && <Evals />}
      </main>
      <footer className="border-t-2 pt-3 text-[15px] font-semibold">
        Fourchette & Cie — Solutions de restauration à taille humaine
      </footer>
    </div>
  )
}
