// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import classes from '@/pages/projects/settings/gitlab/Gitlab.module.css'
import type { SyncCellProps } from '@/pages/projects/settings/gitlab/links/links.types'

/** Les deux réglages de release d'un lien : lire celles de GitLab, créer celles de Jalon. */
export const SyncCell = ({ link, busy, onSync }: SyncCellProps): ReactElement => {
  const { t } = useTranslation('gitlab')

  return (
    <span className={classes['switches']}>
      <SwitchField
        label={t('links.sync.in')}
        checked={link.syncReleasesIn}
        disabled={busy}
        onChange={(checked: boolean): void => onSync(link, { syncReleasesIn: checked })}
      />
      <SwitchField
        label={t('links.sync.out')}
        checked={link.syncReleasesOut}
        disabled={busy}
        onChange={(checked: boolean): void => onSync(link, { syncReleasesOut: checked })}
      />
    </span>
  )
}
