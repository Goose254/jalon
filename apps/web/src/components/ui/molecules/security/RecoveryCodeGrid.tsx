// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box, CopyButton } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/molecules/security/Security.module.css'
import { downloadTextFile } from '@/components/ui/molecules/security/utils/download.utils'
import type { RecoveryCodeGridProps } from '@/components/ui/molecules/types/security.types'

/** Rang d'un code sur deux chiffres : 01, 02, ... */
const rankOf = (index: number): string => String(index + 1).padStart(2, '0')

/** Grille numérotée de codes de secours, avec la copie dans le presse-papiers et le téléchargement en fichier texte. */
export const RecoveryCodeGrid = ({
  codes,
  labels,
  fileName,
  fileHeader,
}: RecoveryCodeGridProps): ReactElement => {
  const text: string = codes.join('\n')
  const fileContent: string = fileHeader ? `${fileHeader}\n\n${text}\n` : `${text}\n`

  return (
    <Box className={classes['recovery']}>
      <ul
        className={classes['codes']}
        aria-label={labels.list}
      >
        {codes.map((code: string, index: number): ReactElement => (
          <li
            key={code}
            className={classes['code']}
          >
            <span
              className={classes['codeRank']}
              aria-hidden="true"
            >
              {rankOf(index)}
            </span>
            {code}
          </li>
        ))}
      </ul>
      <Box className={classes['actions']}>
        <CopyButton value={text}>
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
        <DefaultButton
          size="sm"
          onClick={(): void => downloadTextFile(fileName, fileContent)}
          leftSection={<Icon name="download" />}
        >
          {labels.download}
        </DefaultButton>
      </Box>
    </Box>
  )
}
