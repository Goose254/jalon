// -- Imports bibliothèques --
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

// -- Imports internes --
import { useCreateProject } from '@/hooks/projects/useProjectMutations'
import { useSession } from '@/hooks/useSession'
import type { CreateFieldErrors, CreateProjectForm } from '@/pages/projects/create/create.types'
import { createProjectFormSchema } from '@/schemas/projects/projects.schemas'
import { reasonOf, statusOf } from '@/services/api/error.utils'
import type { AuthUser } from '@/types/auth/auth.types'
import type { DirectoryUser } from '@/types/directory/directory.types'
import type { CreateProjectInput, Project } from '@/types/projects/projects.types'
import { normalizeProjectKey, suggestProjectKey } from '@/utils/projectKey.utils'

/**
 * Formulaire de création : la clé suit le nom tant qu'elle n'a pas été touchée, puis reste celle de la
 * personne. Le responsable par défaut est la personne connectée.
 */
export const useCreateProjectForm = (onCreated: (project: Project) => void): CreateProjectForm => {
  const { t } = useTranslation('projects')
  const user: AuthUser | undefined = useSession().data
  const me: DirectoryUser | null = user
    ? { id: user.id, displayName: user.displayName, email: user.email }
    : null
  const create = useCreateProject()
  const [name, setNameState] = useState<string>('')
  const [key, setKeyState] = useState<string>('')
  const [keyTouched, setKeyTouched] = useState<boolean>(false)
  const [category, setCategory] = useState<string>('')
  const [description, setDescription] = useState<string>('')
  const [chosenLead, setLead] = useState<DirectoryUser | null | undefined>(undefined)
  const [fieldErrors, setFieldErrors] = useState<CreateFieldErrors>({})
  const [problem, setProblem] = useState<string | null>(null)
  const lead: DirectoryUser | null = chosenLead === undefined ? me : chosenLead

  const setName = (value: string): void => {
    setNameState(value)
    if (!keyTouched) {
      setKeyState(suggestProjectKey(value))
    }
  }

  const setKey = (value: string): void => {
    setKeyTouched(true)
    setKeyState(normalizeProjectKey(value))
    setFieldErrors((current: CreateFieldErrors): CreateFieldErrors => ({
      ...current,
      key: undefined,
    }))
  }

  const reset = (): void => {
    setNameState('')
    setKeyState('')
    setKeyTouched(false)
    setCategory('')
    setDescription('')
    setLead(undefined)
    setFieldErrors({})
    setProblem(null)
    create.reset()
  }

  const fail = (error: Error): void => {
    const reason: string | undefined = reasonOf(error)
    if (reason === 'key_taken') {
      setFieldErrors({ key: t('create.errors.key_taken') })
    } else if (reason === 'inactive_user') {
      setFieldErrors({ lead: t('create.errors.inactive_user') })
    } else {
      setProblem(
        statusOf(error) === 403 ? t('create.errors.forbidden') : t('create.errors.generic'),
      )
    }
  }

  const submit = (): void => {
    if (create.isPending) {
      return
    }
    setProblem(null)
    const parsed = createProjectFormSchema.safeParse({ name, key, category, description })
    if (!parsed.success) {
      const { fieldErrors: invalid } = z.flattenError(parsed.error)
      setFieldErrors({
        ...(invalid.name ? { name: t('create.errors.name') } : {}),
        ...(invalid.key ? { key: t('create.errors.key') } : {}),
      })

      return
    }
    setFieldErrors({})
    const input: CreateProjectInput = {
      key: parsed.data.key,
      name: parsed.data.name,
      ...(parsed.data.category === '' ? {} : { category: parsed.data.category }),
      ...(parsed.data.description.trim() === '' ? {} : { description: parsed.data.description }),
      ...(lead === null ? {} : { leadId: lead.id }),
    }
    create.mutate(input, {
      onSuccess: (project: Project): void => {
        reset()
        onCreated(project)
      },
      onError: fail,
    })
  }

  return {
    name,
    key,
    category,
    description,
    lead,
    fieldErrors,
    problem,
    pending: create.isPending,
    setName,
    setKey,
    setCategory,
    setDescription,
    setLead,
    submit,
    reset,
  }
}
