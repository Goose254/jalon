// -- Imports bibliothèques --
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

// -- Imports internes --
import { useCreateSpace } from '@/hooks/spaces/useSpaceMutations'
import type { CreateSpaceForm, SpaceFieldErrors } from '@/pages/spaces/list/list.types'
import { createProjectFormSchema } from '@/schemas/projects/projects.schemas'
import { reasonOf, statusOf } from '@/services/api/error.utils'
import type { CreateSpaceInput, SpaceView } from '@/types/spaces/spaces.types'
import { normalizeProjectKey, suggestProjectKey } from '@/utils/projectKey.utils'

/** Formulaire de création : la clé suit le nom tant qu'elle n'a pas été touchée, puis reste celle de la personne. */
export const useCreateSpaceForm = (onCreated: (space: SpaceView) => void): CreateSpaceForm => {
  const { t } = useTranslation('spaces')
  const create = useCreateSpace()
  const [name, setNameState] = useState<string>('')
  const [key, setKeyState] = useState<string>('')
  const [keyTouched, setKeyTouched] = useState<boolean>(false)
  const [description, setDescription] = useState<string>('')
  const [fieldErrors, setFieldErrors] = useState<SpaceFieldErrors>({})
  const [problem, setProblem] = useState<string | null>(null)

  const setName = (value: string): void => {
    setNameState(value)
    if (!keyTouched) {
      setKeyState(suggestProjectKey(value))
    }
  }

  const setKey = (value: string): void => {
    setKeyTouched(true)
    setKeyState(normalizeProjectKey(value))
    setFieldErrors((current: SpaceFieldErrors): SpaceFieldErrors => ({
      ...current,
      key: undefined,
    }))
  }

  const reset = (): void => {
    setNameState('')
    setKeyState('')
    setKeyTouched(false)
    setDescription('')
    setFieldErrors({})
    setProblem(null)
    create.reset()
  }

  const fail = (error: Error): void => {
    if (reasonOf(error) === 'key_taken') {
      setFieldErrors({ key: t('create.errors.key_taken') })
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
    const parsed = createProjectFormSchema
      .pick({ name: true, key: true, description: true })
      .safeParse({ name, key, description })
    if (!parsed.success) {
      const { fieldErrors: invalid } = z.flattenError(parsed.error)
      setFieldErrors({
        ...(invalid.name ? { name: t('create.errors.name') } : {}),
        ...(invalid.key ? { key: t('create.errors.key') } : {}),
      })

      return
    }
    setFieldErrors({})
    const input: CreateSpaceInput = {
      key: parsed.data.key,
      name: parsed.data.name,
      ...(parsed.data.description.trim() === '' ? {} : { description: parsed.data.description }),
    }
    create.mutate(input, {
      onSuccess: (space: SpaceView): void => {
        reset()
        onCreated(space)
      },
      onError: fail,
    })
  }

  return {
    name,
    key,
    description,
    fieldErrors,
    problem,
    pending: create.isPending,
    setName,
    setKey,
    setDescription,
    submit,
    reset,
  }
}
