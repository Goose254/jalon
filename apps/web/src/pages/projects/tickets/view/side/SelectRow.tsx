// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { FieldRow } from '@/pages/projects/tickets/view/side/FieldRow'
import { InlineForm } from '@/pages/projects/tickets/view/side/InlineForm'
import type { SelectRowProps } from '@/pages/projects/tickets/view/view.types'

/** Éditeur interne : le brouillon vit ici, il disparaît à la fermeture. */
const SelectEditor = ({
  label,
  options,
  value,
  saving,
  onSave,
  close,
}: Pick<SelectRowProps, 'label' | 'options' | 'value' | 'onSave'> & {
  saving: boolean
  close: () => void
}): ReactElement => {
  const [draft, setDraft] = useState<string>(value)

  return (
    <InlineForm
      pending={saving}
      onSave={(): void => {
        if (draft === value) {
          close()

          return
        }
        void onSave(draft).then((saved: boolean): void => {
          if (saved) {
            close()
          }
        })
      }}
      onCancel={close}
    >
      <SelectField
        aria-label={label}
        options={options}
        value={draft}
        autoFocus
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          setDraft(event.currentTarget.value)
        }
      />
    </InlineForm>
  )
}

/** Ligne à choix unique : la valeur affichée, puis une liste de choix à enregistrer. */
export const SelectRow = ({
  label,
  editLabel,
  editable,
  display,
  options,
  value,
  saving,
  onSave,
  action,
}: SelectRowProps): ReactElement => (
  <FieldRow
    label={label}
    editLabel={editLabel}
    editable={editable}
    display={display}
    action={action}
    renderEditor={(close: () => void): ReactElement => (
      <SelectEditor
        label={label}
        options={options}
        value={value}
        saving={saving}
        onSave={onSave}
        close={close}
      />
    )}
  />
)
