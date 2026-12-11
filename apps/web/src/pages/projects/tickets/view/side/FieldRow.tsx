// -- Imports bibliothèques --
import { useEffect, useRef, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import classes from '@/pages/projects/tickets/view/View.module.css'
import type { FieldRowProps } from '@/pages/projects/tickets/view/view.types'

/**
 * Ligne de la colonne latérale : le libellé, la valeur, et pour qui peut modifier un bouton « Modifier » qui
 * la remplace par son éditeur. À la fermeture le focus revient sur ce bouton. Une action directe facultative
 * (« M'assigner ») reste visible à côté.
 */
export const FieldRow = ({
  label,
  editable,
  display,
  renderEditor,
  editLabel,
  action,
}: FieldRowProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const [open, setOpen] = useState<boolean>(false)
  const trigger = useRef<HTMLButtonElement>(null)

  const wasOpen = useRef<boolean>(false)
  useEffect((): void => {
    // À la fermeture de l'éditeur, le focus revient sur le bouton qui l'avait ouvert.
    if (wasOpen.current && !open) {
      trigger.current?.focus()
    }
    wasOpen.current = open
  }, [open])

  const close = (): void => setOpen(false)

  return (
    <>
      <dt className={classes['fieldLabel']}>{label}</dt>
      <dd
        className={classes['fieldValue']}
        data-action={action !== undefined && !open ? '' : undefined}
      >
        {open ? (
          renderEditor(close)
        ) : (
          <>
            <span className={classes['fieldDisplay']}>{display}</span>
            <span className={classes['fieldActions']}>
              {action !== undefined && (
                <button
                  type="button"
                  className={classes['fieldAction']}
                  disabled={action.disabled}
                  onClick={action.onClick}
                >
                  {action.label}
                </button>
              )}
              {editable && (
                <button
                  ref={trigger}
                  type="button"
                  className={classes['fieldEdit']}
                  aria-label={editLabel}
                  onClick={(): void => setOpen(true)}
                >
                  {t('view.edit')}
                </button>
              )}
            </span>
          </>
        )}
      </dd>
    </>
  )
}
