/** Échange la place de deux identifiants voisins d'une liste : le nouvel ordre complet. Une liste sans l'un des deux reste telle quelle. */
export const swapIds = (ids: readonly string[], a: string, b: string): string[] => {
  const from: number = ids.indexOf(a)
  const to: number = ids.indexOf(b)
  if (from < 0 || to < 0) {
    return [...ids]
  }
  const next: string[] = [...ids]
  next[from] = b
  next[to] = a

  return next
}

/** Voisin d'un élément parmi une sélection, dans le sens `delta` ; undefined au bout de la liste. */
export const neighbourOf = <Item extends { id: string }>(
  items: readonly Item[],
  id: string,
  delta: -1 | 1,
): Item | undefined => items[items.findIndex((item: Item): boolean => item.id === id) + delta]
