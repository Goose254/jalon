// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box, CopyButton } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/molecules/security/Security.module.css'
import type { SecretKeyBoxProps } from '@/components/ui/molecules/types/security.types'

/** Nombre de caractères par groupe : la clé se lit et se recopie plus facilement ainsi. */
const GROUP_SIZE: number = 4

/** Clé à saisir à la main (secret d'une application d'authentification), groupée par quatre, avec son bouton de copie. */
export const SecretKeyBox = ({ value, labels }: SecretKeyBoxProps): ReactElement => {
  const groups: string[] = value.match(new RegExp(`.{1,${GROUP_SIZE}}`, 'g')) ?? []

  return (
    <Box className={classes['secretKey']}>
      <p className={classes['keyBox']}>{groups.join(' ')}</p>
      <CopyButton value={value}>
        {({ copied, copy }: { copied: boolean; copy: () => void }): ReactElement => (
          <DefaultButton
            size="sm"
            onClick={copy}
            leftSection={<Icon name={copied ? 'check' : 'copy'} />}
          >
            {copied ? labels.copied : labels.copy}
          </DefaultButton>
        )}
      </CopyButton>
    </Box>
  )
}
