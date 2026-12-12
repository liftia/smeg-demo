import { writeFileSync } from 'node:fs'
import { isStaff } from './reading-validator.ts'
import { formatTriage, readInbox, readTriage, triagePath, type TriageRow } from './triage.ts'

export type IssuePlan = { title: string; body: string; ids: number[] }

export type GhRunner = (args: string[]) => { status: number; stdout: string; stderr: string }

type InboxMail = ReturnType<typeof readInbox>[number]

const ISSUE_CATEGORIES: Record<string, string> = { 'software-bug': 'Anomalie logicielle', 'feature-request': "Demande d'évolution" }

function pad(id: number): string {
  return String(id).padStart(2, '0')
}

function mailList(ids: number[]): string {
  const names = ids.map(pad)
  return names.length === 1 ? `mail ${names[0]}` : `mails ${names.slice(0, -1).join(', ')} et ${names.at(-1)}`
}

function displayName(from: string): string {
  return from.replace(/<[^>]*>/, '').replace(/"/g, '').trim()
}

export function findPersonalData(text: string, mails: InboxMail[]): string[] {
  const found: string[] = []
  for (const address of text.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) ?? []) found.push(`adresse : ${address}`)
  for (const phone of text.match(/(\+33\s?|\b0)\d([\s.-]?\d{2}){4}\b/g) ?? []) found.push(`téléphone : ${phone}`)
  const names = new Set<string>()
  for (const { mail } of mails) {
    const name = displayName(mail.headers['from'] ?? '')
    if (name !== '' && text.includes(name)) names.add(name)
  }
  for (const name of names) found.push(`nom : ${name}`)
  return found
}

export function planIssues(rows: TriageRow[], mails: InboxMail[]): IssuePlan[] {
  const plans: IssuePlan[] = []
  for (const [category, label] of Object.entries(ISSUE_CATEGORIES)) {
    const group = rows.filter((row) => {
      const from = mails.find((item) => item.id === row.id)?.mail.headers['from'] ?? ''
      return row.category === category && !row.review && isStaff(from)
    })
    if (group.length === 0 || group.some((row) => row.issue !== null)) continue
    const ids = group.map((row) => row.id)
    const subject = mails.find((item) => item.id === ids[0])?.mail.headers['subject'] ?? ''
    const quotes = group.map((row) => `> ${row.quote.replace(/\s+/g, ' ')} (mail ${pad(row.id)})`)
    const body = [`Signalé par l'équipe dans la boîte du restaurant (${mailList(ids)}).`, '', ...quotes, '', 'Issue ouverte par le tri de la boîte.'].join('\n')
    plans.push({ title: `${label} : ${subject}`, body, ids })
  }
  return plans
}

export type IssuesOptions = { inbox: string; repo: string | null; yes: boolean; gh: GhRunner }

export function issuesCommand({ inbox, repo, yes, gh }: IssuesOptions): string[] {
  if (yes && repo === null) throw new Error('Pour créer, donnez --repo <propriétaire/dépôt>.')
  const rows = readTriage(inbox)
  if (rows === null) throw new Error("inbox/triage.json manque : lancez d'abord npm run triage.")
  const mails = readInbox(inbox)
  const plans = planIssues(rows, mails)
  for (const plan of plans) {
    const leaks = findPersonalData(`${plan.title}\n${plan.body}`, mails)
    if (leaks.length > 0) throw new Error(`Issue « ${plan.title} » refusée, données personnelles : ${leaks.join(', ')}`)
  }
  if (plans.length === 0) return ['Aucune issue à créer : chaque anomalie et chaque évolution a déjà la sienne.']
  const report: string[] = []
  if (!yes) {
    report.push(`À blanc : ${plans.length} issue${plans.length > 1 ? 's' : ''} (ajoutez -- --repo <propriétaire/dépôt> --yes pour créer).`)
    for (const plan of plans) report.push('', `# ${plan.title}`, plan.body)
    return report
  }
  for (const plan of plans) {
    const end = gh(['issue', 'create', '--repo', repo ?? '', '--title', plan.title, '--body', plan.body])
    if (end.status !== 0) throw new Error(`gh issue create a échoué : ${end.stderr.trim()}`)
    const url = end.stdout.trim().split('\n').at(-1) ?? ''
    for (const row of rows) if (plan.ids.includes(row.id)) row.issue = url
    writeFileSync(triagePath(inbox), formatTriage(rows))
    report.push(`Créée : ${plan.title} → ${url}`)
  }
  return report
}
