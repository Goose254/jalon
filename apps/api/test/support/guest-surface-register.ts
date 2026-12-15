import { readFileSync } from 'node:fs'

export type GuestSurfaceRow = { id: string; route: string }

const REGISTER_URL = new URL('../../../../docs/security/guest-surface.md', import.meta.url)

const LIVE_HEADING = '## Surface active'

/** Lignes du tableau sous "Surface active" : identifiant, méthode, chemin. Un identifiant en double est refusé. */
export const parseGuestSurface = (markdown: string): GuestSurfaceRow[] => {
  const lines = markdown.split('\n')
  const start = lines.findIndex((line) => line.trim() === LIVE_HEADING)
  if (start === -1) {
    throw new Error(`Titre "${LIVE_HEADING}" introuvable dans le registre`)
  }
  const rows: GuestSurfaceRow[] = []
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('## ')) {
      break
    }
    const [id, method, path] = line
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim())
    if (id !== undefined && /^GST-\d+$/.test(id)) {
      rows.push({ id, route: `${method ?? ''} ${path ?? ''}` })
    }
  }
  if (new Set(rows.map((row) => row.id)).size !== rows.length) {
    throw new Error('Identifiant en double dans le registre de la surface invitée')
  }

  return rows
}

export const readGuestSurface = (): GuestSurfaceRow[] =>
  parseGuestSurface(readFileSync(REGISTER_URL, 'utf8'))
