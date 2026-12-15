// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { GUEST_COMMENT_MAX_CHARS } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextAreaField } from '@/components/ui/atoms/fields/TextAreaField'
import { useGuestComment } from '@/hooks/guests/useGuestSpaceQueries'
import classes from '@/pages/guest/Guest.module.css'
import type { GuestCommentFormProps } from '@/pages/guest/types'
import { statusOf } from '@/services/api/error.utils'

/** Commentaire de l'invité, en texte simple : ni mention, ni référence, ni fichier. Envoyé, le champ se vide. */
export const GuestCommentForm = ({ shareId }: GuestCommentFormProps): ReactElement => {
  const { t } = useTranslation('guests')
  const [text, setText] = useState<string>('')
  const send = useGuestComment(shareId)
  const tooLong: boolean = text.length > GUEST_COMMENT_MAX_CHARS
  const failure: string | null = !send.isError
    ? null
    : statusOf(send.error) === 429
      ? t('space.comments.limited')
      : t('space.comments.failed')

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (text.trim() === '' || tooLong) {
      return
    }
    send.mutate(text, { onSuccess: (): void => setText('') })
  }

  return (
    <form
      noValidate
      className={classes['form']}
      onSubmit={handleSubmit}
    >
      {failure !== null && <InlineAlert tone="danger">{failure}</InlineAlert>}
      <TextAreaField
        label={t('space.comments.add')}
        placeholder={t('space.comments.placeholder')}
        value={text}
        error={tooLong ? t('space.comments.tooLong', { max: GUEST_COMMENT_MAX_CHARS }) : undefined}
        onChange={(event: ChangeEvent<HTMLTextAreaElement>): void =>
          setText(event.currentTarget.value)
        }
      />
      <Box className={classes['actions']}>
        <PrimaryButton
          type="submit"
          loading={send.isPending}
          disabled={text.trim() === '' || tooLong}
        >
          {t('space.comments.submit')}
        </PrimaryButton>
      </Box>
    </form>
  )
}
