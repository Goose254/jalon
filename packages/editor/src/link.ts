// -- Imports internes --
import { HREF_MAX_LENGTH, LINK_PROTOCOLS } from './limits.js'

/** Vrai pour un blanc ou un caractère de contrôle, que les navigateurs ignorent dans une adresse. */
const isBlankOrControl = (char: string): boolean => {
  const code = char.charCodeAt(0)

  return code <= 0x20 || code === 0x7f
}

/** Une adresse absolue en `http:`, `https:` ou `mailto:`, sans blanc ni caractère de contrôle ; tout le reste est refusé. */
export const isSafeHref = (value: unknown): boolean => {
  if (typeof value !== 'string' || value.length === 0 || value.length > HREF_MAX_LENGTH) {
    return false
  }
  if ([...value].some(isBlankOrControl)) {
    return false
  }
  try {
    return LINK_PROTOCOLS.includes(new URL(value).protocol)
  } catch {
    return false
  }
}
