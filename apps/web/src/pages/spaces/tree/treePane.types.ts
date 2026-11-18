/** État gardé du panneau de l'arbre */
export type TreePaneState = {
  collapsed: boolean
  width: number
}

/** Ce que renvoie useTreePaneState */
export type UseTreePaneState = TreePaneState & {
  setWidth: (width: number) => void
  toggle: () => void
}
