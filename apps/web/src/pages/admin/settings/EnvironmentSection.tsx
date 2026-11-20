// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { EnvironmentItem } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardRow } from '@/components/ui/molecules/cards/CardRow'
import classes from '@/pages/admin/settings/Settings.module.css'
import { formatItem } from '@/pages/admin/settings/format.utils'
import type { EnvironmentSectionProps } from '@/pages/admin/settings/types'

/** Environnement : l'adresse publique (comparée à celle du navigateur) et les valeurs que seul le serveur règle. */
export const EnvironmentSection = ({ view }: EnvironmentSectionProps): ReactElement => {
  const { t } = useTranslation('settings')
  const matches: boolean = window.location.origin === view.appOrigin

  return (
    <Card
      title={t('page.environment.title')}
      description={t('page.environment.description')}
    >
      <CardRow
        label={t('page.environment.appOrigin')}
        sublabel={
          matches
            ? t('page.environment.originOk')
            : t('page.environment.originDifferent', { browser: window.location.origin })
        }
        action={<span className={classes['value']}>{view.appOrigin}</span>}
      />
      {!matches && (
        <Box className={classes['form']}>
          <InlineAlert tone="warn">
            {t('page.environment.originDifferent', { browser: window.location.origin })}
          </InlineAlert>
        </Box>
      )}
      <CardRow
        label={t('page.environment.nodeEnv')}
        action={<span className={classes['value']}>{view.nodeEnv}</span>}
      />
      {view.items.map((item: EnvironmentItem): ReactElement => (
        <CardRow
          key={item.name}
          label={t(
            `page.environment.labels.${item.name}` as 'page.environment.labels.SESSION_IDLE',
          )}
          sublabel={item.name}
          action={<span className={classes['value']}>{formatItem(item)}</span>}
        />
      ))}
    </Card>
  )
}
