// -- Imports internes --
import { contentDisposition } from './file-name.js'

/** Seuls types montrés dans la page : des images raster, qu'un navigateur ne peut pas exécuter. */
export const INLINE_TYPES: ReadonlySet<string> = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
])

/** Vrai pour un type montré dans la page : une image raster commune. */
export const isInlineImage = (storedType: string): boolean => INLINE_TYPES.has(storedType)

/** Les en-têtes d'une réponse de téléchargement : tout ce qui n'est pas une image raster part en téléchargement opaque. */
export const downloadHeaders = (
  storedType: string,
  fileName: string,
): { type: string; disposition: string; headers: Record<string, string> } => {
  const inline = INLINE_TYPES.has(storedType)

  return {
    type: inline ? storedType : 'application/octet-stream',
    disposition: contentDisposition(inline ? 'inline' : 'attachment', fileName),
    headers: {
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': 'sandbox',
      'Cache-Control': 'private, no-store',
    },
  }
}
