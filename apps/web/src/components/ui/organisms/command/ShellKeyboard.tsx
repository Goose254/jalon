// -- Imports bibliothèques --
import { useMemo, useState, type ReactElement } from 'react'
import { useMatch, useNavigate, type NavigateFunction } from 'react-router'

// -- Imports internes --
import { LazyCommandPalette } from '@/components/ui/organisms/command/LazyCommandPalette'
import { ShortcutHelp } from '@/components/ui/organisms/command/ShortcutHelp'
import { createTicketPath } from '@/components/ui/organisms/command/usePaletteItems'
import { useShortcuts, type ShortcutActions } from '@/components/ui/organisms/command/useShortcuts'
import type { PaletteMode } from '@/components/ui/organisms/types/command.types'
import { useDisplayPreferences } from '@/hooks/account/useDisplayPreferences'
import { ROUTES } from '@/router/constants'
import { useDisplayStore } from '@/store/useDisplayStore'
import type { DisplayState } from '@/types/shell/display.types'

/**
 * Les raccourcis clavier de la coque et ce qu'ils ouvrent : la palette de commandes (Ctrl ou Cmd + K, ou `c` hors d'un
 * projet pour choisir où créer un ticket) et l'aide des raccourcis (`?`). Ne dessine rien tant que rien n'est ouvert.
 */
export const ShellKeyboard = (): ReactElement => {
  const navigate: NavigateFunction = useNavigate()
  const projectId: string | null = useMatch(`${ROUTES.project}/*`)?.params.projectId ?? null
  const [palette, setPalette] = useState<PaletteMode | null>(null)
  const [help, setHelp] = useState<boolean>(false)
  const enabled: boolean = useDisplayStore((state: DisplayState): boolean => state.shortcutsEnabled)
  const preferences = useDisplayPreferences()

  const actions: ShortcutActions = useMemo(
    (): ShortcutActions => ({
      openPalette: (): void => setPalette('all'),
      openHelp: (): void => setHelp(true),
      // Dans un projet, `c` ouvre la création de ce projet ; ailleurs, la palette demande où créer.
      create: (): void =>
        projectId === null ? setPalette('create') : void navigate(createTicketPath(projectId)),
      goHome: (): void => void navigate(ROUTES.dashboard),
      goProjects: (): void => void navigate(ROUTES.projects),
      goMine: (): void => void navigate(ROUTES.myTickets),
    }),
    [navigate, projectId],
  )
  useShortcuts(actions, enabled)

  return (
    <>
      {palette !== null && (
        <LazyCommandPalette
          initialMode={palette}
          onClose={(): void => setPalette(null)}
        />
      )}
      <ShortcutHelp
        opened={help}
        enabled={enabled}
        onClose={(): void => setHelp(false)}
        onToggle={preferences.setShortcutsEnabled}
      />
    </>
  )
}
