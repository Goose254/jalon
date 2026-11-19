// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { GitlabError } from '@/pages/gitlab/shared/GitlabError'
import classes from '@/pages/projects/settings/gitlab/Gitlab.module.css'
import { NO_WEBHOOK_OFFERS } from '@/pages/projects/settings/gitlab/links/links.constants'
import type { LinkRefusalProps } from '@/pages/projects/settings/gitlab/links/links.types'
import { gitlabErrorKey } from '@/services/gitlab/gitlabFailure.utils'

/**
 * Refus du lien d'un dépôt. Quand GitLab ne peut pas appeler Jalon (adresse locale ou refusée), le message propose
 * de relier le dépôt sans webhook d'un clic.
 */
export const LinkRefusal = ({ error, busy, onWithoutWebhook }: LinkRefusalProps): ReactElement => {
  const { t } = useTranslation('gitlab')
  const offer: boolean =
    onWithoutWebhook !== undefined && NO_WEBHOOK_OFFERS.includes(gitlabErrorKey(error))

  return (
    <Box className={classes['form']}>
      <GitlabError error={error} />
      {offer && (
        <DefaultButton
          size="sm"
          loading={busy}
          onClick={onWithoutWebhook}
        >
          {t('links.dialog.withoutWebhook')}
        </DefaultButton>
      )}
    </Box>
  )
}
