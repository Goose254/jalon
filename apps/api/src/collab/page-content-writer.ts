// -- Imports bibliothèques --
import type { PageDocument } from '@jalon/editor'

/**
 * Variantes d'une écriture : `silent` ne la compte pas comme une modification à versionner ; `sanitize` retire les
 * images dont la pièce jointe n'est plus celle de la page ; `announceRestore` signale aux éditeurs ouverts que le
 * contenu est celui d'une version restaurée.
 */
export type ApplyContentOptions = {
  silent?: boolean
  sanitize?: boolean
  announceRestore?: boolean
}

/**
 * Le seul accès des autres modules à la co-édition : écrire le contenu d'une page. Le module des pages ne dépend que
 * de ce contrat, jamais du serveur de co-édition lui-même.
 */
export abstract class PageContentWriter {
  /**
   * Remplace le contenu de la page par ce document, au nom du compte, en passant par le document collaboratif : les
   * éditeurs ouverts le reçoivent et l'état enregistré ne peut pas diverger. Le document est validé ici aussi, y compris les images : une image doit désigner une image
   * de pièces jointes de la page, sinon l'écriture est refusée. Sans compte (`userId` nul, cas d'un import dont
   * l'auteur n'est pas relié), l'écriture ne change ni le dernier éditeur ni les contributeurs.
   */
  abstract applyContent(
    pageId: string,
    actor: { userId: string | null },
    content: PageDocument,
    options?: ApplyContentOptions,
  ): Promise<void>
}
