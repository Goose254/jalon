// -- Imports bibliothèques --
import { readFileSync } from 'node:fs'

// Le fichier vit dans apps/api/data, à la même distance de src/ et de dist/.
const LIST_URL = new URL('../../data/common-passwords.txt', import.meta.url)

let cache: ReadonlySet<string> | null = null

const load = (): ReadonlySet<string> => {
  cache ??= new Set(
    readFileSync(LIST_URL, 'utf8')
      .split('\n')
      .filter((line) => line !== ''),
  )

  return cache
}

/** Vrai quand le mot de passe figure, sans tenir compte de la casse, dans la liste des mots de passe courants. */
export const isCommonPassword = (password: string): boolean => load().has(password.toLowerCase())
