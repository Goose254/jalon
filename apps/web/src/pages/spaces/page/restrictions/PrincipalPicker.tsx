// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { EntityPicker } from '@/components/ui/molecules/pickers/EntityPicker'
import type { PickerItem } from '@/components/ui/molecules/types/picker.types'
import { normalizeSearch } from '@/components/ui/organisms/editor/editor.utils'
import classes from '@/pages/spaces/page/Page.module.css'
import type { PrincipalPickerProps } from '@/pages/spaces/page/restrictions/restrictions.types'
import type { ProjectMember } from '@/types/projects/projects.types'

const keyOf = (member: ProjectMember): string => `${member.principalType}:${member.principalId}`

/** Sélecteur limité aux membres de l'espace : les comptes et les groupes qui y détiennent un rôle. */
export const PrincipalPicker = ({
  members,
  taken,
  pending,
  onAdd,
}: PrincipalPickerProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const [search, setSearch] = useState<string>('')
  const [chosen, setChosen] = useState<ProjectMember | null>(null)
  const needle: string = normalizeSearch(search.trim())

  const items: PickerItem[] = members
    .filter(
      (member: ProjectMember): boolean =>
        !taken.has(keyOf(member)) &&
        member.principalType !== 'service_account' &&
        member.active &&
        (needle === '' || normalizeSearch(member.name).includes(needle)),
    )
    .slice(0, 20)
    .map((member: ProjectMember): PickerItem => ({
      id: keyOf(member),
      primary: member.name,
      secondary:
        member.principalType === 'group'
          ? t('restrictions.group')
          : (member.email ?? t('restrictions.user')),
    }))

  return (
    <Box className={classes['pickerRow']}>
      <Box className={classes['pickerField']}>
        <EntityPicker
          label={t('restrictions.add')}
          texts={{
            placeholder: t('restrictions.pickerPlaceholder'),
            hint: t('restrictions.pickerHint'),
            empty: t('restrictions.pickerEmpty'),
            loading: t('restrictions.pickerLoading'),
            error: t('restrictions.pickerError'),
            clear: t('restrictions.pickerClear'),
          }}
          items={items}
          status="ready"
          value={
            chosen === null
              ? null
              : {
                  id: keyOf(chosen),
                  primary: chosen.name,
                  secondary:
                    chosen.principalType === 'group'
                      ? t('restrictions.group')
                      : (chosen.email ?? undefined),
                }
          }
          search={search}
          onSearch={setSearch}
          onSelect={(id: string): void =>
            setChosen(
              members.find((member: ProjectMember): boolean => keyOf(member) === id) ?? null,
            )
          }
          onClear={(): void => setChosen(null)}
        />
      </Box>
      <Box className="jl-field-row-end">
        <SecondaryButton
          size="sm"
          disabled={chosen === null}
          loading={pending}
          onClick={(): void => {
            if (chosen !== null && chosen.principalType !== 'service_account') {
              onAdd(chosen.principalType, chosen.principalId)
              setChosen(null)
              setSearch('')
            }
          }}
        >
          {t('restrictions.addAction')}
        </SecondaryButton>
      </Box>
    </Box>
  )
}
