// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { SetupCheck } from '@jalon/shared'
import { Box, Stack } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { CheckRow } from '@/pages/setup/CheckRow'
import classes from '@/pages/setup/Setup.module.css'
import { allChecks, clockSkewMinutes, hasFailure } from '@/pages/setup/clientChecks.utils'
import type { CheckValues, WelcomeStepProps } from '@/pages/setup/types'

/** Bienvenue : les diagnostics de l'installation, un par ligne ; un échec empêche de continuer. */
export const WelcomeStep = ({
  state,
  receivedAt,
  onRecheck,
  rechecking,
  onNext,
}: WelcomeStepProps): ReactElement => {
  const { t } = useTranslation('settings')
  const checks: SetupCheck[] = allChecks(state, window.location.origin, receivedAt)
  const values: CheckValues = {
    browser: window.location.origin,
    configured: state.appOrigin,
    minutes: String(clockSkewMinutes(state.serverTime, receivedAt)),
  }
  const blocked: boolean = hasFailure(checks)

  return (
    <Stack gap="1rem">
      <ul
        className={classes['checks']}
        aria-busy={rechecking}
      >
        {checks.map((check: SetupCheck): ReactElement => (
          <CheckRow
            key={check.id}
            check={check}
            values={values}
          />
        ))}
      </ul>
      {blocked && <InlineAlert tone="warn">{t('setup.welcome.blocked')}</InlineAlert>}
      <Box className={classes['actions']}>
        <PrimaryButton
          disabled={blocked || rechecking}
          onClick={onNext}
        >
          {t('setup.welcome.next')}
        </PrimaryButton>
        <SecondaryButton
          loading={rechecking}
          onClick={onRecheck}
        >
          {t('setup.welcome.recheck')}
        </SecondaryButton>
      </Box>
    </Stack>
  )
}
