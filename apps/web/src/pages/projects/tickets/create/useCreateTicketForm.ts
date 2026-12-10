// -- Imports bibliothèques --
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'
import { ISSUE_PRIORITIES, type IssuePriority } from '@jalon/shared'

// -- Imports internes --
import { useEpicsQuery } from '@/hooks/issues/useEpicsQuery'
import { useCreateIssue } from '@/hooks/issues/useIssueMutations'
import type {
  CreateTicketFormState,
  TemplateChoiceState,
  TicketForm,
  TicketFormErrors,
} from '@/pages/projects/tickets/create/create.types'
import { useTemplateChoice } from '@/pages/projects/tickets/create/useTemplateChoice'
import type { CreateTicketDialogProps } from '@/pages/projects/tickets/list/list.types'
import {
  applicableFields,
  customBody,
  missingRequired,
} from '@/pages/projects/tickets/shared/custom.utils'
import type { PointsInput } from '@/pages/projects/tickets/shared/planning.types'
import { parsePoints } from '@/pages/projects/tickets/shared/points.utils'
import { ticketPath } from '@/router/constants'
import { parseMissingFields } from '@/schemas/issues/issues.schemas'
import { ApiClientError } from '@/services/api/client'
import { reasonOf } from '@/services/api/error.utils'
import type { FieldDefinition, IssueType } from '@/types/issues/definitions.types'
import type { CreateIssueInput, Issue } from '@/types/issues/issues.types'

/** Type proposé d'emblée : le premier qui n'est pas un epic, sinon le premier. */
const defaultTypeId = (types: readonly IssueType[]): string =>
  (types.find((type: IssueType): boolean => !type.isEpic) ?? types[0])?.id ?? ''

const initialForm = (types: readonly IssueType[]): TicketForm => ({
  typeId: defaultTypeId(types),
  title: '',
  description: { document: null, empty: true },
  priority: 'medium',
  assigneeId: '',
  parentId: '',
  dueDate: '',
  points: '',
  fixVersionId: '',
  sprintId: '',
  epicColor: null,
  labels: [],
  custom: {},
})

/**
 * État du formulaire de création : valeurs, modèle appliqué, contrôles avant envoi (titre, description, champs
 * obligatoires du type choisi) et refus du serveur rangés sous leurs champs. Un envoi réussi ouvre le ticket créé ;
 * le corps envoyé ne dit rien du modèle, qui ne fait que pré-remplir.
 */
export const useCreateTicketForm = ({
  project,
  opened,
  workflow,
  fields,
  onClose,
}: Pick<CreateTicketDialogProps, 'project' | 'opened' | 'workflow' | 'onClose'> & {
  fields: readonly FieldDefinition[]
}): CreateTicketFormState => {
  const { t } = useTranslation('tickets')
  const navigate: NavigateFunction = useNavigate()
  const create = useCreateIssue(project.id)
  const epics = useEpicsQuery(project.id, workflow.types)
  const [form, setForm] = useState<TicketForm>(initialForm(workflow.types))
  const [errors, setErrors] = useState<TicketFormErrors>({})
  const [failure, setFailure] = useState<Error | null>(null)
  const template: TemplateChoiceState = useTemplateChoice({
    projectId: project.id,
    opened,
    form,
    apply: (patch: Partial<TicketForm>): void =>
      setForm((current: TicketForm): TicketForm => ({ ...current, ...patch })),
  })

  const reset = (): void => {
    setForm(initialForm(workflow.types))
    setErrors({})
    setFailure(null)
    create.reset()
    template.reset()
  }

  const change = (patch: Partial<TicketForm>): void => {
    setForm((current: TicketForm): TicketForm => ({ ...current, ...patch }))
    setErrors({})
    if (patch.title !== undefined || patch.description !== undefined) {
      template.markEdited(patch)
    }
    if (patch.typeId !== undefined && patch.typeId !== form.typeId) {
      template.switchType({ ...form, ...patch })
    }
  }

  const submit = (): void => {
    if (create.isPending) {
      return
    }
    const applicable: FieldDefinition[] = applicableFields(fields, form.typeId)
    const found: TicketFormErrors = {}
    if (form.title.trim() === '') {
      found['title'] = t('create.errors.title')
    }
    if (form.description.document === null && !form.description.empty) {
      found['description'] = t('create.errors.description')
    }
    for (const key of missingRequired(applicable, form.custom)) {
      found[key] = t('fields.required')
    }
    const points: PointsInput = parsePoints(form.points)
    if (!points.valid) {
      found['points'] = t('fields.pointsInvalid')
    }
    setFailure(null)
    setErrors(found)
    if (Object.keys(found).length > 0) {
      return
    }

    const isEpic: boolean =
      workflow.types.find((type: IssueType): boolean => type.id === form.typeId)?.isEpic === true
    const input: CreateIssueInput = {
      typeId: form.typeId,
      title: form.title.trim(),
      priority: ISSUE_PRIORITIES.find(
        (priority: IssuePriority): boolean => priority === form.priority,
      ),
      ...(form.description.document === null || form.description.empty
        ? {}
        : { description: form.description.document }),
      ...(form.assigneeId === '' ? {} : { assigneeId: form.assigneeId }),
      ...(form.parentId === '' || isEpic ? {} : { parentId: form.parentId }),
      ...(form.dueDate === '' ? {} : { dueDate: form.dueDate }),
      ...(points.value === null ? {} : { points: points.value }),
      ...(form.fixVersionId === '' ? {} : { fixVersionId: form.fixVersionId }),
      ...(form.sprintId === '' || isEpic ? {} : { sprintId: form.sprintId }),
      ...(isEpic && form.epicColor !== null ? { epicColor: form.epicColor } : {}),
      ...(form.labels.length === 0 ? {} : { labels: form.labels }),
      custom: customBody(applicable, form.custom),
    }
    create.mutate(input, {
      onSuccess: (issue: Issue): void => {
        reset()
        onClose()
        void navigate(ticketPath(project.id, issue.number))
      },
      onError: (error: Error): void => {
        // Les champs obligatoires que le serveur cite se marquent sous leur champ ; le reste s'affiche en bandeau.
        if (reasonOf(error) === 'required_field_missing' && error instanceof ApiClientError) {
          const missing: string[] = parseMissingFields(error.payload)
          if (missing.length > 0) {
            setErrors(
              Object.fromEntries(
                missing.map((key: string): [string, string] => [key, t('fields.required')]),
              ),
            )

            return
          }
        }
        setFailure(error)
      },
    })
  }

  return {
    form,
    errors,
    failure,
    pending: create.isPending,
    epics: epics.data ?? [],
    change,
    submit,
    reset,
    template,
  }
}
