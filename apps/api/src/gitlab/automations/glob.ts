/** Motif de branche accepté : lettres, chiffres, `.`, `_`, `-`, `/` et les jokers `*` et `?`. */
const PATTERN = /^[A-Za-z0-9._/*?-]{1,100}$/

/** Vrai pour un motif de branche valide : `*` remplace une suite de caractères, `?` un seul. */
export const isValidBranchPattern = (value: unknown): value is string =>
  typeof value === 'string' && PATTERN.test(value)

/** Vrai quand le nom de branche correspond au motif, tout entier. */
export const matchesBranchPattern = (pattern: string, branch: string): boolean => {
  const source = [...pattern]
    .map((char) =>
      char === '*' ? '.*' : char === '?' ? '.' : char.replace(/[.\-/_]/g, (c) => `\\${c}`),
    )
    .join('')

  return new RegExp(`^${source}$`).test(branch)
}
