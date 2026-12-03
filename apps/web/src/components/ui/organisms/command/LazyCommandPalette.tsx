// -- Imports bibliothèques --
import { lazy, Suspense, type ComponentType, type ReactElement } from 'react'

// -- Imports internes --
import type { CommandPaletteProps } from '@/components/ui/organisms/types/command.types'

// La palette porte la recherche et ses listes : un fichier à part, chargé à la première ouverture.
const Palette = lazy((): Promise<{ default: ComponentType<CommandPaletteProps> }> =>
  import('@/components/ui/organisms/command/CommandPalette').then(
    (module: {
      CommandPalette: ComponentType<CommandPaletteProps>
    }): {
      default: ComponentType<CommandPaletteProps>
    } => ({ default: module.CommandPalette }),
  ),
)

/** Palette de commandes, chargée à la demande. */
export const LazyCommandPalette = (props: CommandPaletteProps): ReactElement => (
  <Suspense fallback={null}>
    <Palette {...props} />
  </Suspense>
)
