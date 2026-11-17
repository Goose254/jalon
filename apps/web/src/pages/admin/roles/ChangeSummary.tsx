// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import classes from '@/pages/admin/roles/Roles.module.css'
import type { ChangeSummaryProps } from '@/pages/admin/roles/roles.types'
import { usePermissionText } from '@/pages/admin/roles/usePermissionText'

/** Ce qui change avant l'enregistrement : les clés ajoutées et retirées, en toutes lettres (jamais par la seule couleur). */
export const ChangeSummary = ({ diff }: ChangeSummaryProps): ReactElement => {
  const { t } = useTranslation('admin')
  const text = usePermissionText()
  const names = (keys: readonly string[]): string => keys.map(text.keyLabel).join(', ')

  return (
    <section
      className={classes['summary']}
      aria-label={t('roleEditor.summary.title')}
    >
      <SectionTitle level={3}>{t('roleEditor.summary.title')}</SectionTitle>
      {diff.added.length === 0 && diff.removed.length === 0 ? (
        <p className={classes['note']}>{t('roleEditor.summary.keysUnchanged')}</p>
      ) : (
        <dl className={classes['changes']}>
          {diff.added.length > 0 && (
            <>
              <dt>{t('roleEditor.summary.added', { count: diff.added.length })}</dt>
              <dd>{names(diff.added)}</dd>
            </>
          )}
          {diff.removed.length > 0 && (
            <>
              <dt>{t('roleEditor.summary.removed', { count: diff.removed.length })}</dt>
              <dd>{names(diff.removed)}</dd>
            </>
          )}
        </dl>
      )}
    </section>
  )
}
