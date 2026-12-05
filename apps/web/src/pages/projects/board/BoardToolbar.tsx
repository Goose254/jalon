// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import type { SegmentedFilterOption } from '@/components/ui/molecules/types/navigation.types'
import { useDebouncedText } from '@/hooks/useDebouncedText'
import classes from '@/pages/projects/board/Board.module.css'
import { BoardFiltersSheet } from '@/pages/projects/board/BoardFiltersSheet'
import type { BoardToolbarProps } from '@/pages/projects/board/board.types'
import { PHONE_QUERY } from '@/theme/breakpoints'
import type { IssueType } from '@/types/issues/definitions.types'
import type { UserRef } from '@/types/issues/issues.types'
import type { BoardFilters, BoardLaneMode } from '@/types/planning/board.types'

const LANE_MODES: readonly BoardLaneMode[] = ['none', 'epic', 'assignee']

/**
 * Filtres du tableau (responsable, epic, type, étiquette, texte) et choix des lignes ; tout vit dans l'adresse. Sur un
 * téléphone, seule la recherche reste dans la barre : le reste passe dans le panneau du bouton « Filtres ».
 */
export const BoardToolbar = ({ state, types, people, epics }: BoardToolbarProps): ReactElement => {
  const { t } = useTranslation('planning')
  const { filters, set } = state
  const phone: boolean =
    useMediaQuery(PHONE_QUERY, undefined, { getInitialValueInEffect: false }) === true
  const [text, setText] = useDebouncedText(filters.q ?? '', (q: string): void => set('q', q))
  const [label, setLabel] = useDebouncedText(state.labelText, (value: string): void =>
    set('label', value),
  )

  const assignees: SelectOption[] = [
    { value: '', label: t('board.filters.anyone') },
    { value: 'me', label: t('board.filters.me') },
    { value: 'none', label: t('board.filters.unassigned') },
    ...people.map((person: UserRef): SelectOption => ({
      value: person.id,
      label: person.displayName,
    })),
  ]
  const epicOptions: SelectOption[] = [
    { value: '', label: t('board.filters.anyEpic') },
    { value: 'none', label: t('board.filters.noEpic') },
    ...epics.map((epic: BoardToolbarProps['epics'][number]): SelectOption => ({
      value: epic.id,
      label: `${epic.key} ${epic.title}`,
    })),
  ]
  const typeOptions: SelectOption[] = [
    { value: '', label: t('board.filters.anyType') },
    ...types
      .filter((type: IssueType): boolean => !type.isEpic)
      .map((type: IssueType): SelectOption => ({ value: type.id, label: type.name })),
  ]
  const choose =
    (name: 'assignee' | 'epic' | 'type'): ((event: ChangeEvent<HTMLSelectElement>) => void) =>
    (event: ChangeEvent<HTMLSelectElement>): void =>
      set(name, event.currentTarget.value)

  const fields: ReactElement = (
    <>
      <SelectField
        label={t('board.filters.assignee')}
        options={assignees}
        value={filters.assignee ?? ''}
        onChange={choose('assignee')}
      />
      <SelectField
        label={t('board.filters.epic')}
        options={epicOptions}
        value={filters.epic ?? ''}
        onChange={choose('epic')}
      />
      <SelectField
        label={t('board.filters.type')}
        options={typeOptions}
        value={filters.type ?? ''}
        onChange={choose('type')}
      />
      <TextField
        label={t('board.filters.labelField')}
        placeholder={t('board.filters.labelPlaceholder')}
        description={t('board.filters.labelHint')}
        value={label}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          setLabel(event.currentTarget.value)
        }
      />
    </>
  )
  const search: ReactElement = (
    <TextField
      type="search"
      label={t('board.filters.search')}
      placeholder={t('board.filters.searchPlaceholder')}
      leftSection={<Icon name="search" />}
      value={text}
      onChange={(event: ChangeEvent<HTMLInputElement>): void => setText(event.currentTarget.value)}
    />
  )
  const lanes: ReactElement = (
    <SegmentedFilter
      label={t('board.lanes.label')}
      value={state.lanes}
      options={LANE_MODES.map((mode: BoardLaneMode): SegmentedFilterOption => ({
        value: mode,
        label: t(`board.lanes.${mode}`),
      }))}
      onChange={(value: string): void => state.setLanes(value as BoardLaneMode)}
    />
  )
  const clear: ReactElement = (
    <DefaultButton
      size="sm"
      onClick={state.clear}
    >
      {t('board.filters.clear')}
    </DefaultButton>
  )

  if (phone) {
    const count: number = (Object.keys(filters) as (keyof BoardFilters)[]).filter(
      (name: keyof BoardFilters): boolean => name !== 'q',
    ).length

    return (
      <Box
        className={classes['phoneToolbar']}
        role="search"
        aria-label={t('board.filters.label')}
      >
        <Box className={classes['phoneSearch']}>{search}</Box>
        <BoardFiltersSheet count={count}>
          {fields}
          {lanes}
          {state.active && <Box>{clear}</Box>}
        </BoardFiltersSheet>
      </Box>
    )
  }

  return (
    <Box
      className={classes['toolbar']}
      role="search"
      aria-label={t('board.filters.label')}
    >
      <Box className={classes['filters']}>
        {fields}
        {search}
      </Box>
      <Box className={`jl-field-row-end ${classes['lanesChoice']}`}>{lanes}</Box>
      {state.active && <Box className="jl-field-row-end">{clear}</Box>}
    </Box>
  )
}
