// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { createTicketPath } from '@/components/ui/organisms/command/usePaletteItems'
import { useProjectsQuery } from '@/hooks/projects/useProjectQueries'
import classes from '@/pages/home/Home.module.css'
import type { Project } from '@/types/projects/projects.types'

/**
 * Action rapide « Créer un ticket » : le projet se choisit dans la liste de ceux où la personne peut créer, puis le
 * formulaire de création s'ouvre dans l'onglet des tickets de ce projet. Sans projet possible, rien n'est proposé.
 */
export const QuickCreate = (): ReactElement | null => {
  const { t } = useTranslation('overview')
  const navigate: NavigateFunction = useNavigate()
  const projects = useProjectsQuery('active')
  const [chosen, setChosen] = useState<string>('')
  const creatable: Project[] = (projects.data ?? []).filter((project: Project): boolean =>
    project.permissions.includes('issue.create'),
  )
  const selected: string = chosen !== '' ? chosen : (creatable[0]?.id ?? '')

  if (creatable.length === 0) {
    return null
  }

  return (
    <Box className={classes['create']}>
      <SelectField
        label={t('home.create.project')}
        value={selected}
        options={creatable.map((project: Project): SelectOption => ({
          value: project.id,
          label: `${project.key} - ${project.name}`,
        }))}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          setChosen(event.currentTarget.value)
        }
      />
      <Box className="jl-field-row-end">
        <PrimaryButton
          size="sm"
          onClick={(): void => void navigate(createTicketPath(selected))}
        >
          {t('home.create.action')}
        </PrimaryButton>
      </Box>
    </Box>
  )
}
