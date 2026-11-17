/** Longueur maximale d'un nom de fichier affiché, en caractères. */
const NAME_MAX = 200

const FALLBACK_NAME = 'fichier'

/** Caractères qui changent le sens d'affichage d'un texte (marques de direction) : ils n'ont rien à faire dans un nom. */
const isDirectional = (code: number): boolean =>
  (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069)

const isControl = (code: number): boolean => code < 0x20 || (code >= 0x7f && code <= 0x9f)

/**
 * Nom d'affichage tiré du nom que le client déclare : sans dossier, sans caractère de contrôle ni de direction, sans
 * blancs en tête ou en queue, tronqué. Il ne sert qu'à l'affichage et au téléchargement, jamais à ranger le fichier.
 */
export const displayFileName = (declared: string): string => {
  const base = declared.split(/[\\/]/).at(-1) ?? ''
  const cleaned = [...base]
    .filter((char) => {
      const code = char.codePointAt(0) ?? 0

      return !isControl(code) && !isDirectional(code)
    })
    .join('')
    .trim()
  const name = [...cleaned].slice(0, NAME_MAX).join('').trim()

  return name === '' || name === '.' || name === '..' ? FALLBACK_NAME : name
}

/** Valeur RFC 5987 : tout ce qui n'est pas un caractère simple est encodé en pour cent. */
const encodeExtended = (name: string): string =>
  encodeURIComponent(name).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  )

/** En-tête `Content-Disposition` : un repli ASCII pour les anciens clients et le nom exact encodé pour les autres. */
export const contentDisposition = (kind: 'inline' | 'attachment', name: string): string => {
  const fallback = name.replace(/[^\x20-\x7e]|["\\%]/g, '_')

  return `${kind}; filename="${fallback}"; filename*=UTF-8''${encodeExtended(name)}`
}
