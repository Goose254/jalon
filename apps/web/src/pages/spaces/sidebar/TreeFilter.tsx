// -- Imports bibliothèques --
import type { ChangeEvent, KeyboardEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { TreeFilterProps } from '@/pages/spaces/sidebar/sidebar.types'

/** Filtre rapide par titre de l'arbre ; Échap l'efface. */
export const TreeFilter = ({ value, onChange }: TreeFilterProps): ReactElement => {
  const { t } = useTranslation('spaces')

  return (
    <TextField
      size="sm"
      type="search"
      autoComplete="off"
      aria-label={t('sidebar.filter.label')}
      placeholder={t('sidebar.filter.placeholder')}
      value={value}
      onChange={(event: ChangeEvent<HTMLInputElement>): void => onChange(event.currentTarget.value)}
      onKeyDown={(event: KeyboardEvent<HTMLInputElement>): void => {
        if (event.key === 'Escape' && value !== '') {
          event.stopPropagation()
          onChange('')
        }
      }}
    />
  )
}
