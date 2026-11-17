// -- Imports internes --
import type { AnyNode } from './types.js'

/** Visite chaque nœud du document en profondeur, dans l'ordre de lecture. Un document valide est borné en profondeur. */
export const walk = (node: AnyNode, visit: (node: AnyNode) => void): void => {
  visit(node)
  const children: readonly AnyNode[] =
    'content' in node && node.content !== undefined ? node.content : []
  for (const child of children) {
    walk(child, visit)
  }
}
