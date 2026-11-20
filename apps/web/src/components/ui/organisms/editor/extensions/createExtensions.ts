/*
 * Extensions de l'éditeur : exactement les nœuds et les marques du schéma partagé, rien de plus. Les
 * réglages écartent ce que le serveur refuserait (titres au-delà de 3, soulignement, attribut `title`
 * d'un lien, liens hors http, https et mailto).
 */

// -- Imports bibliothèques --
import { isSafeHref, LINK_REL, LINK_TARGET } from '@jalon/editor'
import { parseIssueKey } from '@jalon/shared'
import type { AnyExtension } from '@tiptap/core'
import { Extension } from '@tiptap/core'
import Link from '@tiptap/extension-link'
import Placeholder from '@tiptap/extension-placeholder'
import TaskItem from '@tiptap/extension-task-item'
import TaskList from '@tiptap/extension-task-list'
import StarterKit from '@tiptap/starter-kit'

// -- Imports internes --
import { memberName, normalizeSearch } from '@/components/ui/organisms/editor/editor.utils'
import { createReferenceNode } from '@/components/ui/organisms/editor/extensions/referenceNode'
import { createPageRefNode } from '@/components/ui/organisms/editor/page/pageRefNode'
import type {
  EditorExtensionOptions,
  EditorMember,
  IssueSuggestion,
  SuggestionItem,
} from '@/components/ui/organisms/types/editor.types'
import type { PageRefOptions } from '@/components/ui/organisms/types/pageEditor.types'
import i18n from '@/i18n'

/** Nombre de propositions affichées. */
const SUGGESTIONS_MAX: number = 8

/**
 * Lien : sans l'attribut `title` que le schéma refuse, seulement vers des adresses sûres, et toujours avec le même
 * `rel` et le même `target` au rendu, quelle que soit la valeur que porte le document.
 */
const SafeLink = Link.extend({
  addAttributes(): Record<string, unknown> {
    const attributes: Record<string, unknown> = { ...this.parent?.() }
    delete attributes['title']
    attributes['rel'] = {
      default: LINK_REL,
      parseHTML: (): string => LINK_REL,
      renderHTML: (): Record<string, string> => ({ rel: LINK_REL }),
    }
    attributes['target'] = {
      default: LINK_TARGET,
      parseHTML: (): string => LINK_TARGET,
      renderHTML: (): Record<string, string> => ({ target: LINK_TARGET }),
    }

    return attributes
  },
}).configure({
  openOnClick: false,
  autolink: true,
  linkOnPaste: true,
  isAllowedUri: (url: string): boolean => isSafeHref(url),
  HTMLAttributes: { rel: LINK_REL, target: LINK_TARGET },
})

const memberItems = (members: readonly EditorMember[], query: string): SuggestionItem[] => {
  const needle: string = normalizeSearch(query)

  return members
    .filter((member: EditorMember): boolean => normalizeSearch(member.displayName).includes(needle))
    .slice(0, SUGGESTIONS_MAX)
    .map((member: EditorMember): SuggestionItem => ({ id: member.id, primary: member.displayName }))
}

const issueItems = async (
  search: (query: string) => Promise<IssueSuggestion[]>,
  query: string,
): Promise<SuggestionItem[]> => {
  const typed: string = query.trim().toUpperCase()
  const found: IssueSuggestion[] = typed === '' ? [] : await search(query.trim())
  const items: SuggestionItem[] = found
    .slice(0, SUGGESTIONS_MAX)
    .map((issue: IssueSuggestion): SuggestionItem => ({
      id: issue.key,
      primary: issue.key,
      secondary: issue.title,
    }))
  // Une clé complète saisie à la main est proposée même sans résultat de recherche.
  if (
    parseIssueKey(typed) !== null &&
    !items.some((item: SuggestionItem): boolean => item.id === typed)
  ) {
    items.unshift({ id: typed, primary: typed })
  }

  return items
}

/** Sans réglage de l'appelant, `[[` ne propose rien et toute pastille reste neutre : le nœud est là pour que le schéma le garde. */
const NO_PAGE_REF: PageRefOptions = {
  searchPages: (): Promise<[]> => Promise.resolve([]),
  resolvePage: (): Promise<null> => Promise.resolve(null),
  openPage: (): void => undefined,
}

/** Ctrl+Entrée envoie le contenu : commentaire ou description. */
const submitShortcut = (onSubmit: () => void): AnyExtension =>
  Extension.create({
    name: 'submitShortcut',
    addKeyboardShortcuts(): Record<string, () => boolean> {
      return {
        'Mod-Enter': (): boolean => {
          onSubmit()

          return true
        },
      }
    },
  })

/** Nœud de mention `@` : les personnes viennent de `getMembers`. */
export const createMentionNode = (options: EditorExtensionOptions): AnyExtension =>
  createReferenceNode({
    name: 'mention',
    char: '@',
    attrs: { userId: 'data-user-id', label: 'data-label' },
    display: (attrs: Record<string, string>): string =>
      `@${memberName(options.getMembers(), attrs['userId'] ?? '') ?? i18n.t('ui.editor.mentionUnknown')}`,
    items: (query: string): SuggestionItem[] => memberItems(options.getMembers(), query),
    attrsOf: (item: SuggestionItem): Record<string, string> => ({
      userId: item.id,
      label: item.primary,
    }),
    bridge: options.bridge,
  })

/** Nœud de référence de ticket `#` : les propositions viennent de `searchIssues`. */
export const createIssueRefNode = (options: EditorExtensionOptions): AnyExtension =>
  createReferenceNode({
    name: 'issueRef',
    char: '#',
    attrs: { key: 'data-key' },
    display: (attrs: Record<string, string>): string => attrs['key'] ?? '',
    items: (query: string): Promise<SuggestionItem[]> => issueItems(options.searchIssues, query),
    attrsOf: (item: SuggestionItem): Record<string, string> => ({ key: item.id }),
    bridge: options.bridge,
  })

export const createExtensions = (options: EditorExtensionOptions): AnyExtension[] => [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: false,
    underline: false,
  }),
  SafeLink,
  TaskList,
  TaskItem.configure({ nested: true }),
  Placeholder.configure({ placeholder: options.placeholder }),
  createMentionNode(options),
  createIssueRefNode(options),
  createPageRefNode(options.pageRef ?? NO_PAGE_REF, options.bridge),
  submitShortcut(options.onSubmit),
]
