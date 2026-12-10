// -- Imports bibliothèques --
import { useState } from 'react'

// -- Imports internes --
import { useTemplatesQuery } from '@/hooks/templates/useTemplatesQuery'
import type {
  TemplateApplication,
  TemplateChoiceOptions,
  TemplateChoiceState,
  TemplateTrace,
  TicketForm,
} from '@/pages/projects/tickets/create/create.types'
import {
  EMPTY_TRACE,
  applyTemplate,
  defaultTemplateOf,
  replacesTypedContent,
  templatesOfType,
} from '@/pages/projects/tickets/create/template.utils'
import type { IssueTemplate } from '@/types/templates/templates.types'

type PendingSwitch = { form: TicketForm; next: IssueTemplate | null }

/**
 * Modèles du formulaire de création. À l'ouverture, une fois la liste lue, le modèle par défaut du type proposé
 * s'applique ; changer de type applique celui du nouveau type, ou aucun. Remplacer un titre ou une description
 * saisis à la main passe par une confirmation ; la refuser garde la saisie et applique le reste du modèle. Une liste
 * en échec ou en cours de lecture ne propose aucun modèle et ne gêne pas la création.
 */
export const useTemplateChoice = ({
  projectId,
  opened,
  form,
  apply,
}: TemplateChoiceOptions): TemplateChoiceState => {
  const query = useTemplatesQuery(projectId, opened)
  const all: IssueTemplate[] = query.data ?? []
  const [trace, setTrace] = useState<TemplateTrace>(EMPTY_TRACE)
  const [started, setStarted] = useState<boolean>(false)
  const [pending, setPending] = useState<PendingSwitch | null>(null)
  const [descriptionKey, setDescriptionKey] = useState<number>(0)

  const commit = (base: TicketForm, next: IssueTemplate | null, keepTyped: boolean): void => {
    const result: TemplateApplication = applyTemplate(base, trace, next, keepTyped)
    apply(result.patch)
    setTrace(result.trace)
    if (result.descriptionReplaced) {
      setDescriptionKey((key: number): number => key + 1)
    }
  }

  // Première lecture de la liste, formulaire ouvert : le défaut du type proposé s'applique sans rien demander.
  if (opened && !started && query.data !== undefined) {
    setStarted(true)
    commit(form, defaultTemplateOf(query.data, form.typeId), true)
  }

  const choose = (base: TicketForm, next: IssueTemplate | null): void => {
    if (replacesTypedContent(base, trace, next)) {
      setPending({ form: base, next })

      return
    }
    commit(base, next, false)
  }

  const settle = (keepTyped: boolean): void => {
    if (pending !== null) {
      commit(pending.form, pending.next, keepTyped)
      setPending(null)
    }
  }

  return {
    templates: templatesOfType(all, form.typeId),
    templateId: trace.templateId,
    descriptionKey,
    confirming: pending !== null,
    select: (templateId: string | null): void =>
      choose(
        form,
        all.find((template: IssueTemplate): boolean => template.id === templateId) ?? null,
      ),
    replace: (): void => settle(false),
    keep: (): void => settle(true),
    markEdited: (patch: Partial<TicketForm>): void =>
      setTrace((current: TemplateTrace): TemplateTrace => ({
        ...current,
        titleEdited: current.titleEdited || patch.title !== undefined,
        descriptionEdited: current.descriptionEdited || patch.description !== undefined,
      })),
    switchType: (next: TicketForm): void => {
      if (started) {
        choose(next, defaultTemplateOf(all, next.typeId))
      }
    },
    reset: (): void => {
      setTrace(EMPTY_TRACE)
      setStarted(false)
      setPending(null)
      setDescriptionKey((key: number): number => key + 1)
    },
  }
}
