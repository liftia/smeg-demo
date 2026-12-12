export type Mail = { headers: Record<string, string>; body: string }

export function parseMail(text: string): Mail {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const blank = lines.indexOf('')
  const headerLines = blank === -1 ? lines : lines.slice(0, blank)
  const headers: Record<string, string> = {}
  for (const line of headerLines) {
    const colon = line.indexOf(':')
    if (colon > 0) headers[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim()
  }
  const body = blank === -1 ? '' : lines.slice(blank + 1).join('\n').trimEnd()
  return { headers, body }
}
