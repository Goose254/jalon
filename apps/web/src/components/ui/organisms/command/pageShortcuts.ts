/**
 * Raccourcis d'une touche propres à une page (`i` sur la fiche d'un ticket), lus par le gestionnaire de la coque : ils
 * suivent ainsi ses règles, séquences `g` comprises. Une touche n'a qu'un gestionnaire à la fois, le dernier inscrit.
 */
const handlers: Map<string, () => void> = new Map()

/** Inscrit `handler` pour `key` ; la fonction rendue le retire, s'il est encore celui de la touche. */
export const registerPageShortcut = (key: string, handler: () => void): (() => void) => {
  handlers.set(key, handler)

  return (): void => {
    if (handlers.get(key) === handler) {
      handlers.delete(key)
    }
  }
}

/** Le gestionnaire inscrit pour `key`, s'il y en a un. */
export const pageShortcut = (key: string): (() => void) | undefined => handlers.get(key)
