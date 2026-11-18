// -- Imports bibliothèques --
import { useRef, useState, type ReactElement } from 'react'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/molecules/security/Security.module.css'
import type {
  SecretCopyState,
  SecretRevealProps,
} from '@/components/ui/molecules/types/security.types'

/**
 * Valeur secrète montrée une seule fois (jeton d'API, secret de signature) : champ en lecture seule, avertissement,
 * copie par l'API Presse-papiers et confirmation de conservation. La valeur n'est ni stockée ni journalisée ; elle
 * quitte le DOM quand l'appelant démonte le composant.
 */
export const SecretReveal = ({
  value,
  labels,
  acknowledged,
  onAcknowledge,
}: SecretRevealProps): ReactElement => {
  const valueRef = useRef<HTMLInputElement>(null)
  const [copy, setCopy] = useState<SecretCopyState>('idle')

  // Sans presse-papiers, la valeur est sélectionnée pour que la personne la copie à la main.
  const select = (): void => {
    valueRef.current?.select()
  }

  const copyValue = (): void => {
    if (navigator.clipboard === undefined) {
      setCopy('unavailable')
      select()

      return
    }
    navigator.clipboard.writeText(value).then(
      (): void => setCopy('copied'),
      (): void => {
        setCopy('unavailable')
        select()
      },
    )
  }

  return (
    <Box className={classes['reveal']}>
      <InlineAlert tone="warn">{labels.warning}</InlineAlert>
      <Box className={classes['revealRow']}>
        <input
          ref={valueRef}
          className={classes['revealValue']}
          type="text"
          readOnly
          value={value}
          aria-label={labels.field}
          autoComplete="off"
          spellCheck={false}
          data-testid="secret-value"
          onFocus={select}
        />
        <DefaultButton
          onClick={copyValue}
          leftSection={<Icon name={copy === 'copied' ? 'check' : 'copy'} />}
        >
          {copy === 'copied' ? labels.copied : labels.copy}
        </DefaultButton>
      </Box>
      {copy === 'unavailable' && (
        <p
          className={classes['revealNote']}
          role="status"
        >
          {labels.unavailable}
        </p>
      )}
      <CheckField
        label={labels.acknowledge}
        checked={acknowledged}
        onChange={onAcknowledge}
      />
    </Box>
  )
}
