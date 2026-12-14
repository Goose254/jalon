// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { DEFAULT_LANGUAGE, DEFAULT_PROJECT_ENTRY_PREFERENCE } from '@jalon/shared'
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
  projectEntryTab: DEFAULT_PROJECT_ENTRY_PREFERENCE,
  fontScale: null,
  density: null,
  shortcutsEnabled: null,
  language: DEFAULT_LANGUAGE,
}

/**
 * Préférences : fuseau et format des dates, thème, page de départ, et la langue. Les valeurs viennent de la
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
  // Une préférence que la session ne porte pas encore prend sa valeur d'origine.
  const stored: AccountPreferences = { ...DEFAULTS, ...session.data.preferences }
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
      <LanguageCard
        preferences={preferences}
        onChange={save}
      />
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
