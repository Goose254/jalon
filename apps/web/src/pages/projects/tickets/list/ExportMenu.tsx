// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { ISSUE_EXPORT_FORMATS, ISSUE_EXPORT_MAX, type IssueExportFormat } from '@jalon/shared'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SelectMenu } from '@/components/ui/molecules/menus/SelectMenu'
import type { SelectMenuItem } from '@/components/ui/molecules/types/menu.types'
import type { ExportMenuProps } from '@/pages/projects/tickets/list/list.types'
import { reasonOf } from '@/services/api/error.utils'
import { downloadExport } from '@/services/issues/actions.service'

/**
 * « Exporter » la liste telle qu'elle est filtrée et triée, en CSV ou en JSON. Un refus (trop de lignes) se dit sous
 * le bouton, avec le plafond.
 */
export const ExportMenu = ({ projectId, filters }: ExportMenuProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const [failure, setFailure] = useState<Error | null>(null)

  const run = (format: IssueExportFormat): void => {
    setFailure(null)
    void downloadExport({ projectId, filters, format }).catch((error: unknown): void =>
      setFailure(error instanceof Error ? error : new Error('export')),
    )
  }

  return (
    <>
      <SelectMenu
        label={t('export.menu')}
        groups={[
          {
            key: 'formats',
            label: t('export.hint'),
            items: ISSUE_EXPORT_FORMATS.map((format: IssueExportFormat): SelectMenuItem => ({
              key: format,
              label: t(`export.${format}`),
              onSelect: (): void => run(format),
            })),
          },
        ]}
      />
      {failure !== null && (
        <InlineAlert tone="danger">
          {reasonOf(failure) === 'export_too_large'
            ? t('errors.export_too_large', { max: ISSUE_EXPORT_MAX })
            : t('errors.generic')}
        </InlineAlert>
      )}
    </>
  )
}
