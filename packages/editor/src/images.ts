// -- Imports internes --
import type { PageDocument } from './page-types.js'

/** Un nœud vu sans sa forme précise : seuls le type, l'attribut d'image et les enfants importent ici. */
type Loose = { type: string; attrs?: { attachmentId?: string }; content?: Loose[] }

/** Les nœuds sans les images refusées ; un conteneur qui se vide garde un paragraphe, car il en exige un. */
const strip = (nodes: Loose[], keep: ReadonlySet<string>): Loose[] =>
  nodes.flatMap((node) => {
    if (node.type === 'image') {
      return node.attrs?.attachmentId !== undefined && keep.has(node.attrs.attachmentId)
        ? [node]
        : []
    }
    if (node.content === undefined) {
      return [node]
    }
    const content = strip(node.content, keep)

    return [
      {
        ...node,
        content:
          content.length === 0 && node.content.length > 0 ? [{ type: 'paragraph' }] : content,
      },
    ]
  })

/**
 * Le document sans les images dont la pièce jointe n'est pas dans `keep`. Sert à reprendre une ancienne version dont
 * des images ont disparu : le document rendu reste valide.
 */
export const withoutImages = (document: PageDocument, keep: ReadonlySet<string>): PageDocument => ({
  type: 'doc',
  content: strip(document.content as Loose[], keep) as unknown as PageDocument['content'],
})
