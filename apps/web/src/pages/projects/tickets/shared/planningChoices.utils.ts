// -- Imports bibliothèques --
import type { TFunction } from 'i18next'

// -- Imports internes --
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import type {
  PlanningChoices,
  PlanningChoicesInput,
} from '@/pages/projects/tickets/shared/planning.types'
import type { SprintChoice, Version } from '@/types/releases/releases.types'

/**
 * Versions et sprints qu'un ticket peut recevoir. Versions : celles à venir, plus l'actuelle si elle est publiée ou
 * archivée. Sprints : les actifs et les planifiés, plus l'actuel s'il est clos ; rien quand le projet n'a pas de
 * sprints, que la personne ne les gère pas ou que le ticket est un epic.
 */
export const planningChoices = (
  t: TFunction<'tickets'>,
  input: PlanningChoicesInput,
  versions: readonly Version[],
  sprints: readonly SprintChoice[],
): PlanningChoices => {
  const { currentVersion, currentSprint } = input
  const versionOptions: SelectOption[] = [{ value: '', label: t('fields.noVersion') }]
  for (const version of versions) {
    if (version.state === 'unreleased') {
      versionOptions.push({ value: version.id, label: version.name })
    }
  }
  if (currentVersion !== null && currentVersion.state !== 'unreleased') {
    versionOptions.push({
      value: currentVersion.id,
      label: t(
        currentVersion.state === 'released' ? 'fields.versionReleased' : 'fields.versionArchived',
        { name: currentVersion.name },
      ),
    })
  }

  if (!input.project.sprintsEnabled || !input.canSprint || input.isEpic) {
    return { versions: versionOptions, sprints: null }
  }
  const sprintOptions: SelectOption[] = [{ value: '', label: t('fields.noSprint') }]
  for (const sprint of sprints) {
    if (sprint.state === 'active' || sprint.state === 'planned') {
      sprintOptions.push({
        value: sprint.id,
        label: t(sprint.state === 'active' ? 'fields.sprintActive' : 'fields.sprintPlanned', {
          name: sprint.name,
        }),
      })
    }
  }
  if (currentSprint !== null && currentSprint.state === 'closed') {
    sprintOptions.push({
      value: currentSprint.id,
      label: t('fields.sprintClosed', { name: currentSprint.name }),
    })
  }

  return { versions: versionOptions, sprints: sprintOptions }
}
