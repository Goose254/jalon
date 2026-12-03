// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { Card } from '@/components/ui/molecules/cards/Card'
import { useUpdateDisplayPreferences } from '@/hooks/account/useProfileMutations'
import { useSession } from '@/hooks/useSession'
import classes from '@/pages/account/Account.module.css'
import { AppearanceCard } from '@/pages/account/preferences/AppearanceCard'
import { DisplayCard } from '@/pages/account/preferences/DisplayCard'
import { DisplayScaleCard } from '@/pages/account/preferences/DisplayScaleCard'
import { LanguageCard } from '@/pages/account/preferences/LanguageCard'
import pageClasses from '@/pages/account/preferences/Preferences.module.css'
import { CardState } from '@/pages/account/security/CardState'
import type { AccountPreferences } from '@/types/account/profile.types'

/** Valeurs d'origine d'un compte qui n'a encore rien enregistré. */
const DEFAULTS: AccountPreferences = {
  timeZone: null,
  dateFormat: null,
  theme: null,
  startPage: 'home',
  fontScale: null,
  density: null,
  shortcutsEnabled: null,
}

/**
 * Préférences : fuseau et format des dates, thème, page de départ, et la langue (fixe). Les valeurs viennent de la
 * session, que chaque enregistrement relit : la coque les applique aussitôt. Chaque choix part dès qu'il est fait.
 */
export const PreferencesPage = (): ReactElement => {
  const { t } = useTranslation('account')
  const session = useSession()
  const update = useUpdateDisplayPreferences()

  if (session.isPending || session.isError) {
    return (
      <Box className={classes['stack']}>
        <Card>
          <CardState
            failed={session.isError}
            onRetry={(): void => void session.refetch()}
          />
        </Card>
      </Box>
    )
  }
  const stored: AccountPreferences = session.data.preferences ?? DEFAULTS
  const preferences: AccountPreferences = {
    ...stored,
    ...(update.isPending ? update.variables : {}),
  }
  const save = (change: Partial<AccountPreferences>): void => update.mutate(change)

  return (
    <Box className={classes['stack']}>
      <DisplayCard
        preferences={preferences}
        onChange={save}
      />
      <AppearanceCard
        preferences={preferences}
        onChange={save}
      />
      <DisplayScaleCard
        preferences={preferences}
        onChange={save}
      />
      <LanguageCard />
      <Box
        role="status"
        className={pageClasses['status']}
      >
        {update.isSuccess && <span className={pageClasses['note']}>{t('preferences.saved')}</span>}
      </Box>
      {update.isError && <InlineAlert tone="danger">{t('preferences.failed')}</InlineAlert>}
    </Box>
  )
}
