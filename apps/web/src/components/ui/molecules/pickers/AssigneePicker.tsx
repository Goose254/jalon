// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { EntityPicker } from '@/components/ui/molecules/pickers/EntityPicker'
import type {
  AssigneePickerProps,
  PickerItem,
  PickerStatus,
} from '@/components/ui/molecules/types/picker.types'
import { useDebouncedSearch } from '@/hooks/admin/useDebouncedSearch'
import { useProjectPeople } from '@/hooks/issues/useProjectPeople'
import { userRefOf } from '@/hooks/issues/useSelfAssignee'
import { useAuthStore } from '@/store/useAuthStore'
import type { AuthState, AuthUser } from '@/types/auth/auth.types'
import type { UserRef } from '@/types/issues/issues.types'

/** Identifiant de l'option « personne » : jamais celui d'un compte. */
const UNASSIGNED_ID: string = 'unassigned'

const toItem = (person: UserRef): PickerItem => ({
  id: person.id,
  primary: person.displayName,
  person,
})

/**
 * Choix du responsable d'un ticket : la ligne choisie (avatar et nom, ou « personne »), qu'on change en cherchant parmi
 * les personnes désignables du projet. La recherche interroge le serveur après une pause dans la frappe ; sans texte, la
 * première page. La personne connectée et le choix « personne » passent en tête tant que rien n'est saisi. Le responsable
 * s'affiche par la référence que la donnée porte, même hors de la page chargée.
 */
export const AssigneePicker = ({
  projectId,
  label,
  hideLabel = false,
  value,
  current = null,
  self,
  unassignedLabel,
  onChange,
  startOpen = false,
  error,
  disabled = false,
}: AssigneePickerProps): ReactElement => {
  const { t } = useTranslation()
  const search = useDebouncedSearch()
  const found = useProjectPeople(projectId, search.query)
  const firstPage = useProjectPeople(projectId)
  const user: AuthUser | null = useAuthStore((state: AuthState): AuthUser | null => state.user)
  const [changing, setChanging] = useState<boolean>(startOpen)
  const [picked, setPicked] = useState<UserRef | null>(null)

  const unassigned: PickerItem | null =
    unassignedLabel === undefined
      ? null
      : { id: UNASSIGNED_ID, primary: unassignedLabel, plain: true }
  const pinned: PickerItem[] = [
    ...(self === null ? [] : [{ ...toItem(self), hint: t('pickers.self.hint') }]),
    ...(unassigned === null ? [] : [unassigned]),
  ]
  // Le responsable se lit d'abord dans ce que l'appelant sait de lui, puis dans ce que le sélecteur a vu.
  const known: UserRef | undefined = [
    current,
    picked,
    self,
    user === null ? null : userRefOf(user),
    ...firstPage.people,
    ...found.people,
  ]
    .filter((person: UserRef | null): person is UserRef => person !== null)
    .find((person: UserRef): boolean => person.id === value)
  const chosen: PickerItem | null =
    value === null
      ? unassigned
      : known === undefined
        ? { id: value, primary: '', plain: true }
        : { ...toItem(known), hint: value === user?.id ? t('pickers.self.hint') : undefined }

  const status: PickerStatus = found.failed
    ? 'error'
    : found.searching || search.query !== search.input.trim()
      ? 'loading'
      : 'ready'

  const close = (): void => {
    setChanging(false)
    search.setInput('')
  }

  return (
    <EntityPicker
      label={label}
      hideLabel={hideLabel}
      texts={{
        placeholder: t('pickers.assignee.placeholder'),
        empty: t('pickers.assignee.empty'),
        loading: t('pickers.assignee.loading'),
        error: t('pickers.assignee.error'),
        clear: t('pickers.assignee.change', { field: label }),
      }}
      items={found.people.map(toItem)}
      pinned={pinned}
      status={status}
      value={changing ? null : chosen}
      search={search.input}
      onSearch={search.setInput}
      onSelect={(id: string): void => {
        const person: UserRef | null =
          id === UNASSIGNED_ID
            ? null
            : ([self, ...found.people].find(
                (candidate: UserRef | null): boolean => candidate?.id === id,
              ) ?? null)
        if (id !== UNASSIGNED_ID && person === null) {
          return
        }
        setPicked(person)
        close()
        onChange(person)
      }}
      onClear={(): void => setChanging(true)}
      onDismiss={close}
      clearIcon="chevD"
      error={error}
      disabled={disabled}
      autoFocus={startOpen}
    />
  )
}
