// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { CopyField } from '@/components/ui/molecules/fields/CopyField'
import classes from '@/pages/admin/users/Users.module.css'
import type { SecretLinkProps } from '@/pages/admin/users/users.types'

/** Lien à transmettre (invitation, réinitialisation) : champ de copie et, si l'e-mail n'est pas parti, l'avertissement. */
export const SecretLink = ({
  label,
  hint,
  link,
  mailSent,
  mailFailedText,
  intro,
}: SecretLinkProps): ReactElement => {
  return (
    <Box className={classes['linkBlock']}>
      {intro && <InlineAlert tone="ok">{intro}</InlineAlert>}
      {!mailSent && <InlineAlert tone="warn">{mailFailedText}</InlineAlert>}
      <CopyField
        label={label}
        value={link}
        hint={hint}
      />
    </Box>
  )
}
