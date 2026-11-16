import { readFileSync } from 'node:fs'

export type RegisterRow = {
  id: string
  carriedBy: string
  route: string
}

const REGISTER_URL = new URL('../../../../docs/security/exposure-register.md', import.meta.url)

const LIVE_HEADING = '## Ouvertures actives'

/**
 * Lignes du tableau sous "Ouvertures actives" : la première colonne est l'identifiant, la deuxième
 * la porteuse de l'ouverture, la troisième la route. Un identifiant peut porter plusieurs routes (une
 * ligne par route) ; deux lignes identiques sont refusées.
 */
export const parseLiveRegister = (markdown: string): RegisterRow[] => {
  const lines = markdown.split('\n')
  const start = lines.findIndex((line) => line.trim() === LIVE_HEADING)
  if (start === -1) {
    throw new Error(`Titre "${LIVE_HEADING}" introuvable dans le registre`)
  }

  const rows: RegisterRow[] = []
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('## ')) {
      break
    }
    if (!line.startsWith('|')) {
      continue
    }
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim())
    const [id, carriedBy, route] = cells
    if (id !== undefined && /^EXP-\d+$/.test(id)) {
      rows.push({ id, carriedBy: carriedBy ?? '', route: route ?? '' })
    }
  }

  const pairs = rows.map((row) => `${row.id} ${row.carriedBy} ${row.route}`)
  if (new Set(pairs).size !== pairs.length) {
    throw new Error('Lignes en double dans le registre')
  }

  return rows
}

export const readLiveRegister = (): RegisterRow[] =>
  parseLiveRegister(readFileSync(REGISTER_URL, 'utf8'))
