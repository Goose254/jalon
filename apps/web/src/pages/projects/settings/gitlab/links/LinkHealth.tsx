// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { useLinkHealthQuery } from '@/hooks/gitlab/useLinks'
import classes from '@/pages/projects/settings/gitlab/Gitlab.module.css'
import { HEALTH_TONES } from '@/pages/projects/settings/gitlab/links/links.constants'
import type { LinkHealthProps } from '@/pages/projects/settings/gitlab/links/links.types'

/**
 * Santé d'un lien, lue sur GitLab à l'affichage : une pastille et, quand tout ne va pas bien, une phrase qui dit
 * quoi faire. Les deux parties partagent la même lecture et se posent dans des cellules différentes.
 */
export const LinkHealth = ({ projectId, linkId, part }: LinkHealthProps): ReactElement | null => {
  const { t } = useTranslation('gitlab')
  const query = useLinkHealthQuery(projectId, linkId)

  if (query.isPending) {
    return part === 'badge' ? (
      <span
        className={classes['muted']}
        role="status"
      >
        {t('links.health.checking')}
      </span>
    ) : null
  }
  if (query.isError) {
    return part === 'badge' ? (
      <StatusBadge tone="neutral">{t('links.health.failed.label')}</StatusBadge>
    ) : (
      <span className={classes['explain']}>{t('links.health.failed.text')}</span>
    )
  }
  if (part === 'badge') {
    // Le mode manuel a sa pastille propre dans la ligne : l'état de santé n'y ajoute rien.
    if (query.data === 'no_webhook') {
      return null
    }

    return (
      <StatusBadge tone={HEALTH_TONES[query.data]}>
        {t(`links.health.${query.data}.label`)}
      </StatusBadge>
    )
  }

  return query.data === 'ok' ? null : (
    <span className={classes['explain']}>{t(`links.health.${query.data}.text`)}</span>
  )
}
