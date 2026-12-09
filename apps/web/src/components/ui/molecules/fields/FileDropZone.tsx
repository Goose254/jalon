// -- Imports bibliothèques --
import { useState, type ChangeEvent, type DragEvent, type ReactElement } from 'react'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/molecules/fields/FileDropZone.module.css'
import type { FileDropZoneProps } from '@/components/ui/molecules/types/fileDrop.types'

/**
 * Zone de dépôt de fichiers : un clic ou un dépôt. Le champ de fichiers natif reste dans l'ordre de tabulation, nommé
 * par `label`, et la zone montre son focus ; Entrée ou Espace ouvre le sélecteur du système.
 */
export const FileDropZone = ({
  label,
  hint,
  accept,
  multiple = false,
  disabled = false,
  onFiles,
}: FileDropZoneProps): ReactElement => {
  const [dragging, setDragging] = useState<boolean>(false)

  const receive = (files: FileList | null): void => {
    if (!disabled && files !== null && files.length > 0) {
      onFiles(Array.from(files))
    }
  }

  return (
    <label
      className={classes['zone']}
      data-dragging={dragging ? '' : undefined}
      data-disabled={disabled ? '' : undefined}
      onDragOver={(event: DragEvent<HTMLLabelElement>): void => {
        if (!disabled) {
          event.preventDefault()
          setDragging(true)
        }
      }}
      onDragLeave={(): void => setDragging(false)}
      onDrop={(event: DragEvent<HTMLLabelElement>): void => {
        event.preventDefault()
        setDragging(false)
        receive(event.dataTransfer.files)
      }}
    >
      <Icon name="download" />
      <span>{hint}</span>
      <input
        type="file"
        className={classes['input']}
        aria-label={label}
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(event: ChangeEvent<HTMLInputElement>): void => {
          receive(event.currentTarget.files)
          event.currentTarget.value = ''
        }}
      />
    </label>
  )
}
