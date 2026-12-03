// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { EntityPicker } from '@/components/ui/molecules/pickers/EntityPicker'
import type {
  PickerItem,
  PickerStatus,
  UserPickerProps,
} from '@/components/ui/molecules/types/picker.types'
import { useDebouncedSearch } from '@/hooks/admin/useDebouncedSearch'
import { DIRECTORY_MIN_LENGTH, useDirectoryUsers } from '@/hooks/directory/useDirectorySearch'
import type { DirectoryUser } from '@/types/directory/directory.types'

const toItem = (user: DirectoryUser): PickerItem => ({
  id: user.id,
  primary: user.displayName,
  person: { id: user.id, displayName: user.displayName, avatar: user.avatar },
  // L'intitulé de poste, quand il y en a un, précède l'adresse : la ligne a la place.
  secondary: user.jobTitle ? `${user.jobTitle} - ${user.email}` : user.email,
})

/** Sélecteur de personne : recherche différée dans l'annuaire des comptes actifs, utilisable au clavier. */
export const UserPicker = ({
  label,
  value,
  onChange,
  error,
  disabled,
  autoFocus,
}: UserPickerProps): ReactElement => {
  const { t } = useTranslation()
  const search = useDebouncedSearch()
  const enabled: boolean = search.query.length >= DIRECTORY_MIN_LENGTH
  const query = useDirectoryUsers(search.query)
  const users: readonly DirectoryUser[] = query.data ?? []

  const status: PickerStatus = !enabled
    ? 'idle'
    : query.isError
      ? 'error'
      : query.isPending || search.query !== search.input.trim()
        ? 'loading'
        : 'ready'

  return (
    <EntityPicker
      label={label ?? t('pickers.user.label')}
      texts={{
        placeholder: t('pickers.user.placeholder'),
        hint: t('pickers.user.hint'),
        empty: t('pickers.user.empty'),
        loading: t('pickers.user.loading'),
        error: t('pickers.user.error'),
        clear: t('pickers.user.clear'),
      }}
      items={users.map(toItem)}
      status={status}
      value={value === null ? null : toItem(value)}
      search={search.input}
      onSearch={search.setInput}
      onSelect={(id: string): void => {
        const picked: DirectoryUser | undefined = users.find(
          (user: DirectoryUser): boolean => user.id === id,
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
