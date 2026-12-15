/*
 * Rendu et saisie des nœuds propres aux pages. Le schéma (types, attributs par défaut, contenus) reste celui de
 * `@jalon/editor/extensions` : on n'y ajoute que le rendu HTML, la lecture du HTML collé et, pour le tableau, le
 * rôle des nœuds que lisent les commandes de tableau de ProseMirror.
 */

// -- Imports bibliothèques --
import { Extension, mergeAttributes, type Attributes, type Node } from '@tiptap/core'
import type { DOMOutputSpec } from '@tiptap/pm/model'
import type { Plugin } from '@tiptap/pm/state'
import { tableEditing } from '@tiptap/pm/tables'

// -- Imports internes --
import { pageImageUrl } from '@/services/spaces/pageAttachments.service'

/** Attributs d'une cellule : étendue et largeur, lus et écrits comme ProseMirror les attend. */
const cellAttributes = (): Attributes => ({
  colspan: {
    default: 1,
    parseHTML: (element: HTMLElement): number => Number(element.getAttribute('colspan') ?? 1) || 1,
    renderHTML: (attributes: Record<string, unknown>): Record<string, unknown> =>
      attributes['colspan'] === 1 ? {} : { colspan: attributes['colspan'] },
  },
  rowspan: {
    default: 1,
    parseHTML: (element: HTMLElement): number => Number(element.getAttribute('rowspan') ?? 1) || 1,
    renderHTML: (attributes: Record<string, unknown>): Record<string, unknown> =>
      attributes['rowspan'] === 1 ? {} : { rowspan: attributes['rowspan'] },
  },
  colwidth: { default: null },
})

/** Les quatre nœuds du tableau, avec leur rôle et leur rendu ; `base` donne ceux du schéma partagé par leur nom. */
export const createTableNodes = (base: (name: string) => Node): Node[] => [
  base('table').extend({
    parseHTML: (): { tag: string }[] => [{ tag: 'table' }],
    renderHTML: (): DOMOutputSpec => ['table', ['tbody', 0]],
  }),
  base('tableRow').extend({
    parseHTML: (): { tag: string }[] => [{ tag: 'tr' }],
    renderHTML: (): DOMOutputSpec => ['tr', 0],
  }),
  base('tableHeader').extend({
    addAttributes: cellAttributes,
    parseHTML: (): { tag: string }[] => [{ tag: 'th' }],
    renderHTML: ({
      HTMLAttributes,
    }: {
      HTMLAttributes: Record<string, unknown>
    }): DOMOutputSpec => ['th', HTMLAttributes, 0],
  }),
  base('tableCell').extend({
    addAttributes: cellAttributes,
    parseHTML: (): { tag: string }[] => [{ tag: 'td' }],
    renderHTML: ({
      HTMLAttributes,
    }: {
      HTMLAttributes: Record<string, unknown>
    }): DOMOutputSpec => ['td', HTMLAttributes, 0],
  }),
]

/** Rôle de chaque nœud du tableau pour les commandes de ProseMirror, qui le lisent dans le schéma. */
const TABLE_ROLES: Record<string, string> = {
  table: 'table',
  tableRow: 'row',
  tableHeader: 'header_cell',
  tableCell: 'cell',
}

/**
 * Pose le rôle de tableau sur les nœuds du schéma partagé, qui ne le déclarent pas, et branche le plugin de
 * ProseMirror qui garde le tableau cohérent (sélection de cellules, grille rectangulaire).
 */
export const tableEditingExtension: Extension = Extension.create({
  name: 'tableEditing',
  extendNodeSchema: (extension: { name: string }): Record<string, unknown> => {
    const role: string | undefined = TABLE_ROLES[extension.name]

    return role === undefined ? {} : { tableRole: role }
  },
  addProseMirrorPlugins: (): Plugin[] => [tableEditing()],
})

/** Encadré : un bloc de contenu dont le genre colore le fond. */
export const createCalloutNode = (base: Node): Node =>
  base.extend({
    addAttributes: (): Attributes => ({
      kind: {
        default: 'info',
        parseHTML: (element: HTMLElement): string => element.getAttribute('data-callout') ?? 'info',
        renderHTML: (attributes: Record<string, unknown>): Record<string, string> => ({
          'data-callout': String(attributes['kind'] ?? 'info'),
        }),
      },
    }),
    parseHTML: (): { tag: string }[] => [{ tag: 'div[data-callout]' }],
    renderHTML: ({
      HTMLAttributes,
    }: {
      HTMLAttributes: Record<string, unknown>
    }): DOMOutputSpec => ['div', mergeAttributes({ class: 'callout' }, HTMLAttributes), 0],
  })

/**
 * Image d'une pièce jointe de la page : la source est la route d'image, jamais une adresse saisie. `imageUrl` remplace
 * la route des membres (l'espace invité sert les images par la sienne).
 */
export const createImageNode = (
  base: Node,
  pageId: string,
  imageUrl: (attachmentId: string) => string = (attachmentId: string): string =>
    pageImageUrl(pageId, attachmentId),
): Node =>
  base.extend({
    parseHTML: (): {
      tag: string
      getAttrs: (element: HTMLElement | string) => false | Record<string, unknown>
    }[] => [
      {
        tag: 'img[data-attachment-id]',
        getAttrs: (element: HTMLElement | string): false | Record<string, unknown> =>
          typeof element === 'string'
            ? false
            : {
                attachmentId: element.getAttribute('data-attachment-id'),
                alt: element.getAttribute('alt'),
                width: Number(element.getAttribute('width')) || null,
              },
      },
    ],
    renderHTML: ({ node }: { node: { attrs: Record<string, unknown> } }): DOMOutputSpec => {
      const attachmentId: string = String(node.attrs['attachmentId'] ?? '')
      const width: unknown = node.attrs['width']

      return [
        'img',
        {
          src: imageUrl(attachmentId),
          'data-attachment-id': attachmentId,
          alt: String(node.attrs['alt'] ?? ''),
          loading: 'lazy',
          ...(typeof width === 'number' ? { width: String(width) } : {}),
        },
      ]
    },
  })
