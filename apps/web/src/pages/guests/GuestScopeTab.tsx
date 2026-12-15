// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useGuestScope, useGuestScopeMutations } from '@/hooks/guests/useGuestScope'
import { GuestMissing } from '@/pages/guest/GuestMissing'
import { GuestScopeTable } from '@/pages/guests/GuestScopeTable'
import classes from '@/pages/guests/GuestShares.module.css'
import { scopeErrorKey } from '@/pages/guests/guestErrors.utils'
import type { GuestScopeTabProps } from '@/pages/guests/types'

/**
 * « Invités » d'un projet ou d'un espace autonome : l'interrupteur et les invités que l'administration de l'instance y
 * a rattachés, avec leurs partages. Inviter et rattacher se font dans l'administration, jamais ici.
 */
export const GuestScopeTab = ({ scope }: GuestScopeTabProps): ReactElement => {
  const { t } = useTranslation('guests')
  const view = useGuestScope(scope)
  const { setSwitch } = useGuestScopeMutations(scope)

  if (view.isPending) {
    return <LoadingState variant="section" />
  }
  if (view.isError) {
    return (
      <GuestMissing
        missing={false}
        onRetry={(): void => void view.refetch()}
      />
    )
  }

  return (
    <Box className={classes['stack']}>
      <Card
        title={t('scope.title')}
        description={t('scope.subtitle')}
      >
        <CardBody>
          {view.data.instanceEnabled ? (
            <Box className={classes['stack']}>
              {setSwitch.isError && (
                <InlineAlert tone="danger">
                  {t(`scope.errors.${scopeErrorKey(setSwitch.error)}`)}
                </InlineAlert>
              )}
              <SwitchField
                label={t('scope.switch')}
                hint={t('scope.switchHint')}
                checked={view.data.enabled}
                disabled={setSwitch.isPending}
                onChange={(enabled: boolean): void => setSwitch.mutate(enabled)}
              />
            </Box>
          ) : (
            <InlineAlert tone="info">{t('scope.instanceOff')}</InlineAlert>
          )}
        </CardBody>
      </Card>
      {view.data.instanceEnabled && (
        <Card
          title={t('scope.caption')}
          description={t('scope.attachedByAdmin')}
        >
          <GuestScopeTable
            scope={scope}
            guests={view.data.guests}
          />
        </Card>
      )}
    </Box>
  )
}
