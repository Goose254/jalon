// -- Imports bibliothèques --
import type { PageDocument } from '@jalon/editor'

/**
 * Le seul accès des autres modules à la co-édition : écrire le contenu d'une page. Le module des pages ne dépend que
 * de ce contrat, jamais du serveur de co-édition lui-même.
 */
export abstract class PageContentWriter {
  /**
   * Remplace le contenu de la page par ce document, au nom du compte, en passant par le document collaboratif : les
   * éditeurs ouverts le reçoivent et l'état enregistré ne peut pas diverger. Le document est validé ici aussi.
   */
  abstract applyContent(
    pageId: string,
    actor: { userId: string },
    content: PageDocument,
  ): Promise<void>
}
