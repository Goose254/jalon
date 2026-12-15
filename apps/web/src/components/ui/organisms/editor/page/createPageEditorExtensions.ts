/*
 * Extensions de l'éditeur de page : la liste du schéma partagé, dont on remplace les nœuds qui demandent un rendu
 * ou une saisie (mention, ticket, page, image, encadré, tableau) par leur version de l'éditeur. L'historique est
 * celui de la collaboration, pas celui de ProseMirror.
 */

// -- Imports bibliothèques --
import { createPageExtensions } from '@jalon/editor/extensions'
import type { AnyExtension, Node } from '@tiptap/core'
import Placeholder from '@tiptap/extension-placeholder'

// -- Imports internes --
import {
  createIssueRefNode,
  createMentionNode,
} from '@/components/ui/organisms/editor/extensions/createExtensions'
import {
  createCalloutNode,
  createImageNode,
  createTableNodes,
  tableEditingExtension,
} from '@/components/ui/organisms/editor/page/pageNodes'
import { createPageRefNode } from '@/components/ui/organisms/editor/page/pageRefNode'
import type {
  EditorExtensionOptions,
  SuggestionBridge,
} from '@/components/ui/organisms/types/editor.types'
import type { PageExtensionOptions } from '@/components/ui/organisms/types/pageEditor.types'

/** Noms des nœuds que l'éditeur redéfinit. */
const REPLACED: ReadonlySet<string> = new Set([
  'mention',
  'issueRef',
  'pageRef',
  'image',
  'callout',
  'table',
  'tableRow',
  'tableHeader',
  'tableCell',
])

/** Les extensions d'une page ; `bridge` pilote la liste des suggestions `@`, `#` et `[[`. */
export const createPageEditorExtensions = (
  options: PageExtensionOptions,
  bridge: SuggestionBridge,
): AnyExtension[] => {
  const mentionOptions: EditorExtensionOptions = {
    placeholder: options.placeholder,
    getMembers: options.getMembers,
    searchIssues: options.searchIssues,
    bridge,
    onSubmit: (): void => undefined,
  }

  const shared: AnyExtension[] = createPageExtensions()
  const sharedNode = (name: string): Node => {
    const found: AnyExtension | undefined = shared.find(
      (extension: AnyExtension): boolean => extension.name === name,
    )
    if (found === undefined) {
      throw new Error(`Nœud de page absent du schéma partagé : ${name}`)
    }

    return found as Node
  }

  return [
    ...shared.filter((extension: AnyExtension): boolean => !REPLACED.has(extension.name)),
    createMentionNode(mentionOptions),
    createIssueRefNode(mentionOptions),
    createPageRefNode(options, bridge),
    createImageNode(sharedNode('image'), options.pageId, options.imageUrl),
    createCalloutNode(sharedNode('callout')),
    ...createTableNodes(sharedNode),
    tableEditingExtension,
    Placeholder.configure({ placeholder: options.placeholder }),
  ]
}
