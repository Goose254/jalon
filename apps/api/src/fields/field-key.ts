const MAX_LENGTH = 40

/** Clé tirée d'un nom : minuscules sans accents, `a-z0-9_`, commençant par une lettre. */
export const keyFromName = (name: string): string => {
  const slug = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, MAX_LENGTH)
    .replace(/_+$/g, '')

  if (slug === '') {
    return 'field'
  }

  return /^[a-z]/.test(slug) ? slug : `f_${slug}`
}

/** La clé libre la plus proche de `base` : `base`, puis `base_2`, `base_3`... */
export const freeKey = (base: string, taken: ReadonlySet<string>): string => {
  let candidate = base
  for (let n = 2; taken.has(candidate); n += 1) {
    candidate = `${base}_${n}`
  }

  return candidate
}
