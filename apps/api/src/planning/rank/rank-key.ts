/*
 * Clés de rang : des chaînes qui se comparent octet par octet et laissent toujours une clé entre deux voisines.
 * Une clé est une partie entière dont la première lettre donne la longueur (`a` : un chiffre, `b` : deux, ..., `z` :
 * vingt-six ; `Z` à `A` pour les entiers négatifs), suivie d'une partie fractionnaire sans zéro final. Les ajouts en
 * fin ou en tête incrémentent la partie entière, si bien que la longueur croît comme le logarithme du nombre de
 * tickets ; une insertion entre deux voisines ajoute un chiffre fractionnaire tous les six insertions au même endroit.
 */

/** Chiffres dans l'ordre des octets ASCII : `0-9`, `A-Z`, `a-z`. */
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'

const ZERO = DIGITS[0] as string
const LAST = DIGITS[DIGITS.length - 1] as string

/** Le plus petit entier : aucune clé ne peut le précéder. */
const SMALLEST_INTEGER = `A${ZERO.repeat(26)}`

const integerLength = (head: string): number => {
  if (head >= 'a' && head <= 'z') {
    return head.charCodeAt(0) - 'a'.charCodeAt(0) + 2
  }
  if (head >= 'A' && head <= 'Z') {
    return 'Z'.charCodeAt(0) - head.charCodeAt(0) + 2
  }
  throw new Error(`Clé de rang invalide : ${head}`)
}

const integerPart = (key: string): string => {
  const length = integerLength(key[0] as string)
  if (length > key.length) {
    throw new Error(`Clé de rang invalide : ${key}`)
  }

  return key.slice(0, length)
}

/** Lève une erreur quand la chaîne n'est pas une clé que ce module produit. */
export const assertRankKey = (key: string): void => {
  const fraction = key.slice(integerPart(key).length)
  if (
    key === SMALLEST_INTEGER ||
    fraction.endsWith(ZERO) ||
    [...key].some((c) => !DIGITS.includes(c))
  ) {
    throw new Error(`Clé de rang invalide : ${key}`)
  }
}

/** Vrai pour une clé que ce module sait lire et prolonger. */
export const isRankKey = (key: string): boolean => {
  try {
    assertRankKey(key)

    return true
  } catch {
    return false
  }
}

/** Milieu entre deux fractions (`a` < `b`, `b` nul pour la borne haute 1) ; `a` peut être vide. */
const midpoint = (a: string, b: string | null): string => {
  if (b !== null) {
    let common = 0
    while ((a[common] ?? ZERO) === b[common]) {
      common += 1
    }
    if (common > 0) {
      return b.slice(0, common) + midpoint(a.slice(common), b.slice(common))
    }
  }
  const low = a === '' ? 0 : DIGITS.indexOf(a[0] as string)
  const high = b === null ? DIGITS.length : DIGITS.indexOf(b[0] as string)
  if (high - low > 1) {
    return DIGITS[Math.round((low + high) / 2)] as string
  }
  if (b !== null && b.length > 1) {
    return b.slice(0, 1)
  }

  return (DIGITS[low] as string) + midpoint(a.slice(1), null)
}

const incrementInteger = (integer: string): string | null => {
  const head = integer[0] as string
  const digits = [...integer.slice(1)]
  let carry = true
  for (let i = digits.length - 1; carry && i >= 0; i -= 1) {
    const next = DIGITS.indexOf(digits[i] as string) + 1
    if (next === DIGITS.length) {
      digits[i] = ZERO
    } else {
      digits[i] = DIGITS[next] as string
      carry = false
    }
  }
  if (!carry) {
    return head + digits.join('')
  }
  if (head === 'Z') {
    return `a${ZERO}`
  }
  if (head === 'z') {
    return null
  }
  const nextHead = String.fromCharCode(head.charCodeAt(0) + 1)
  if (nextHead > 'a') {
    digits.push(ZERO)
  } else {
    digits.pop()
  }

  return nextHead + digits.join('')
}

const decrementInteger = (integer: string): string | null => {
  const head = integer[0] as string
  const digits = [...integer.slice(1)]
  let borrow = true
  for (let i = digits.length - 1; borrow && i >= 0; i -= 1) {
    const previous = DIGITS.indexOf(digits[i] as string) - 1
    if (previous === -1) {
      digits[i] = LAST
    } else {
      digits[i] = DIGITS[previous] as string
      borrow = false
    }
  }
  if (!borrow) {
    return head + digits.join('')
  }
  if (head === 'a') {
    return `Z${LAST}`
  }
  if (head === 'A') {
    return null
  }
  const previousHead = String.fromCharCode(head.charCodeAt(0) - 1)
  if (previousHead < 'Z') {
    digits.push(LAST)
  } else {
    digits.pop()
  }

  return previousHead + digits.join('')
}

/**
 * Une clé strictement entre `before` et `after` ; `null` ouvre la borne (avant la première, après la dernière,
 * ou la toute première clé d'une liste vide). Lève une erreur quand `before >= after` ou qu'une clé est invalide.
 */
export const rankBetween = (before: string | null, after: string | null): string => {
  if (before !== null) {
    assertRankKey(before)
  }
  if (after !== null) {
    assertRankKey(after)
  }
  if (before !== null && after !== null && before >= after) {
    throw new Error(`${before} doit précéder ${after}`)
  }
  if (before === null) {
    if (after === null) {
      return `a${ZERO}`
    }
    const integer = integerPart(after)
    const fraction = after.slice(integer.length)
    if (integer === SMALLEST_INTEGER) {
      return integer + midpoint('', fraction)
    }
    if (integer < after) {
      return integer
    }
    const lower = decrementInteger(integer)
    if (lower === null) {
      throw new Error('Plus de clé avant la première')
    }

    return lower
  }
  const beforeInteger = integerPart(before)
  const beforeFraction = before.slice(beforeInteger.length)
  if (after === null) {
    const next = incrementInteger(beforeInteger)

    return next ?? beforeInteger + midpoint(beforeFraction, null)
  }
  const afterInteger = integerPart(after)
  const afterFraction = after.slice(afterInteger.length)
  if (beforeInteger === afterInteger) {
    return beforeInteger + midpoint(beforeFraction, afterFraction)
  }
  const next = incrementInteger(beforeInteger)
  if (next === null) {
    throw new Error('Clés de rang hors limites')
  }

  return next < after ? next : beforeInteger + midpoint(beforeFraction, null)
}
