// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { EntityPicker } from '@/components/ui/molecules/pickers/EntityPicker'
import type {
  PickerItem,
  PickerStatus,
  GroupPickerProps,
} from '@/components/ui/molecules/types/picker.types'
import { useDebouncedSearch } from '@/hooks/admin/useDebouncedSearch'
import { DIRECTORY_MIN_LENGTH, useDirectoryGroups } from '@/hooks/directory/useDirectorySearch'
import i18n from '@/i18n'
import type { DirectoryGroup } from '@/types/directory/directory.types'

const toItem = (group: DirectoryGroup): PickerItem => ({
  id: group.id,
  primary: group.name,
  secondary: i18n.t('pickers.group.members', { count: group.memberCount }),
})

/** Sélecteur de groupe : recherche différée dans l'annuaire des groupes, utilisable au clavier. */
export const GroupPicker = ({
  label,
  value,
  onChange,
  error,
  disabled,
  autoFocus,
}: GroupPickerProps): ReactElement => {
  const { t } = useTranslation()
  const search = useDebouncedSearch()
  const enabled: boolean = search.query.length >= DIRECTORY_MIN_LENGTH
  const query = useDirectoryGroups(search.query)
  const groups: readonly DirectoryGroup[] = query.data ?? []

  const status: PickerStatus = !enabled
    ? 'idle'
    : query.isError
      ? 'error'
      : query.isPending || search.query !== search.input.trim()
        ? 'loading'
        : 'ready'

  return (
    <EntityPicker
      label={label ?? t('pickers.group.label')}
      texts={{
        placeholder: t('pickers.group.placeholder'),
        hint: t('pickers.group.hint'),
        empty: t('pickers.group.empty'),
        loading: t('pickers.group.loading'),
        error: t('pickers.group.error'),
        clear: t('pickers.group.clear'),
      }}
      items={groups.map(toItem)}
      status={status}
      value={value === null ? null : toItem(value)}
      search={search.input}
      onSearch={search.setInput}
      onSelect={(id: string): void => {
        const picked: DirectoryGroup | undefined = groups.find(
          (group: DirectoryGroup): boolean => group.id === id,
        )
        if (picked) {
          onChange(picked)
          search.setInput('')
        }
      }}
      onClear={(): void => onChange(null)}
      error={error}
      disabled={disabled}
      autoFocus={autoFocus}
    />
  )
}
