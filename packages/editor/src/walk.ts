// -- Imports internes --
import type { PageAnyNode } from './page-types.js'

/** Visite chaque nœud du document en profondeur, dans l'ordre de lecture. Un document valide est borné en profondeur. */
export const walk = (node: PageAnyNode, visit: (node: PageAnyNode) => void): void => {
  visit(node)
  const children: readonly PageAnyNode[] =
    'content' in node && node.content !== undefined ? node.content : []
  for (const child of children) {
    walk(child, visit)
  }
}
