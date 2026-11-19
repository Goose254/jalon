/*
 * Les extensions Tiptap qui définissent le schéma d'une page : les mêmes nœuds et marques que ceux de
 * `parsePageDocument`. Le serveur en tire le JSON d'un document collaboratif sans rien accepter de plus que le
 * validateur ; l'éditeur du navigateur part de la même liste et y ajoute la saisie.
 */

// -- Imports bibliothèques --
import { getSchema } from '@tiptap/core'
import type { AnyExtension } from '@tiptap/core'
import Link from '@tiptap/extension-link'
import TaskItem from '@tiptap/extension-task-item'
import TaskList from '@tiptap/extension-task-list'
import type { Schema } from '@tiptap/pm/model'
import StarterKit from '@tiptap/starter-kit'

// -- Imports internes --
import {
  calloutNode,
  imageNode,
  issueRefNode,
  mentionNode,
  pageRefNode,
  tableCellNode,
  tableHeaderNode,
  tableNode,
  tableRowNode,
} from './nodes.js'
import { LINK_REL, LINK_TARGET } from '../limits.js'
import { isSafeHref } from '../link.js'

/**
 * Lien sans l'attribut `title` que le schéma refuse, et toujours rendu avec le même `rel` et le même `target`,
 * quelle que soit la valeur que porte le document.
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
}).configure({ isAllowedUri: (url: string): boolean => isSafeHref(url) })

/** Nom du fragment Yjs qui porte le contenu d'une page. */
export const PAGE_FIELD = 'default'

/**
 * Extensions d'une page. L'historique et les curseurs d'aide sont coupés : l'annulation vient de la collaboration,
 * et rien de ce qui ne touche pas au schéma n'a sa place côté serveur.
 */
export const createPageExtensions = (): AnyExtension[] => [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: false,
    underline: false,
    undoRedo: false,
    dropcursor: false,
    gapcursor: false,
    listKeymap: false,
    trailingNode: false,
  }),
  SafeLink,
  TaskList,
  TaskItem.configure({ nested: true }),
  mentionNode,
  issueRefNode,
  pageRefNode,
  imageNode,
  calloutNode,
  tableNode,
  tableRowNode,
  tableHeaderNode,
  tableCellNode,
]

let schema: Schema | null = null

/** Le schéma ProseMirror d'une page, construit une fois. */
export const pageSchema = (): Schema => {
  schema ??= getSchema(createPageExtensions())

  return schema
}
