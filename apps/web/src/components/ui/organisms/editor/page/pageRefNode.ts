/*
 * Référence de page : une pastille qui porte le titre de la page citée. Le titre n'est jamais dans le document
 * (seul l'identifiant l'est) : il est résolu à l'affichage, et une page illisible ou inconnue devient une pastille
 * neutre qui ne dit rien de plus.
 */

// -- Imports bibliothèques --
import type { Node } from '@tiptap/core'
import type { Node as ProseNode } from '@tiptap/pm/model'

// -- Imports internes --
import { normalizeSearch } from '@/components/ui/organisms/editor/editor.utils'
import { createReferenceNode } from '@/components/ui/organisms/editor/extensions/referenceNode'
import { pageRefIconPath } from '@/components/ui/organisms/editor/page/pageRefIcon'
import type { SuggestionBridge, SuggestionItem } from '@/components/ui/organisms/types/editor.types'
import type {
  PageRefOption,
  PageRefOptions,
  ResolvedPageRef,
} from '@/components/ui/organisms/types/pageEditor.types'
import i18n from '@/i18n'
import { spacePagePath } from '@/router/constants'

/** Pastille construite à la main pour un nœud `pageRef` */
type PageRefNodeView = {
  dom: HTMLElement
  update: (next: ProseNode) => boolean
  destroy: () => void
}

/** Nombre de pages proposées après `[[`. */
const PAGE_SUGGESTIONS_MAX: number = 8

const toItem = (page: PageRefOption): SuggestionItem => ({ id: page.id, primary: page.title })

/** Pages proposées : la recherche du serveur quand l'éditeur n'a pas de liste locale, sinon un filtre de la liste. */
const pageItems = (
  options: PageRefOptions,
  query: string,
): SuggestionItem[] | Promise<SuggestionItem[]> => {
  if (options.searchPages !== undefined) {
    return options
      .searchPages(query)
      .then((pages: PageRefOption[]): SuggestionItem[] =>
        pages.slice(0, PAGE_SUGGESTIONS_MAX).map(toItem),
      )
  }
  const needle: string = normalizeSearch(query)

  return (options.getPages?.() ?? [])
    .filter((page: PageRefOption): boolean => normalizeSearch(page.title).includes(needle))
    .slice(0, PAGE_SUGGESTIONS_MAX)
    .map(toItem)
}

/** Petite icône de la page citée : celle choisie, ou celle par défaut du genre. */
const iconOf = (page: ResolvedPageRef): SVGSVGElement => {
  const svg: SVGSVGElement = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const path: SVGPathElement = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  path.setAttribute('d', pageRefIconPath(page))
  svg.appendChild(path)

  return svg
}

/** Pastille dessinée à la main : elle attend la résolution du titre, puis le montre ou se déclare inaccessible. */
const pageRefView =
  (options: PageRefOptions): ((props: { node: ProseNode }) => PageRefNodeView) =>
  ({ node }: { node: ProseNode }): PageRefNodeView => {
    const pageId: string = String(node.attrs['pageId'] ?? '')
    const dom: HTMLAnchorElement = document.createElement('a')
    let alive: boolean = true
    let resolved: ResolvedPageRef | null = null
    dom.setAttribute('data-type', 'pageRef')
    dom.setAttribute('data-page-id', pageId)
    dom.contentEditable = 'false'
    dom.textContent = i18n.t('ui.editor.pageRefLoading')
    void options.resolvePage(pageId).then((page: ResolvedPageRef | null): void => {
      if (!alive) {
        return
      }
      resolved = page
      if (page === null) {
        dom.setAttribute('data-state', 'inaccessible')
        dom.textContent = i18n.t('ui.editor.pageRefInaccessible')
      } else {
        dom.removeAttribute('data-state')
        dom.replaceChildren(iconOf(page), document.createTextNode(page.title))
        dom.setAttribute('data-icon-color', page.iconColor ?? '')
        dom.setAttribute('href', spacePagePath(page.spaceKey, page.id))
      }
    })
    dom.addEventListener('click', (event: MouseEvent): void => {
      if (resolved !== null) {
        event.preventDefault()
        options.openPage(resolved)
      }
    })

    return {
      dom,
      update: (next: ProseNode): boolean =>
        next.type.name === 'pageRef' && String(next.attrs['pageId'] ?? '') === pageId,
      destroy: (): void => {
        alive = false
      },
    }
  }

/** Nœud `pageRef` : saisie par `[[`, rendu par la pastille résolue. */
export const createPageRefNode = (options: PageRefOptions, bridge: SuggestionBridge): Node =>
  createReferenceNode({
    name: 'pageRef',
    char: '[[',
    allowSpaces: true,
    attrs: { pageId: 'data-page-id' },
    display: (): string => i18n.t('ui.editor.pageRefInaccessible'),
    items: (query: string): SuggestionItem[] | Promise<SuggestionItem[]> =>
      pageItems(options, query),
    attrsOf: (item: SuggestionItem): Record<string, string> => ({ pageId: item.id }),
    bridge,
  }).extend({
    selectable: true,
    addNodeView: (): ((props: { node: ProseNode }) => PageRefNodeView) => pageRefView(options),
  })
