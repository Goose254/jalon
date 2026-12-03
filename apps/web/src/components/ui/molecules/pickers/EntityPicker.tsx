// -- Imports bibliothèques --
import { useId, useRef, type ChangeEvent, type ReactElement } from 'react'
import { Box, Combobox, useCombobox } from '@mantine/core'

// -- Imports internes --
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/molecules/pickers/Pickers.module.css'
import type { EntityPickerProps, PickerItem } from '@/components/ui/molecules/types/picker.types'

/**
 * Sélecteur à recherche : un champ, une liste d'options au clavier (flèches, Entrée, Échap), puis une ligne
 * « choix fait » qu'on retire pour chercher à nouveau. Les résultats viennent de l'appelant.
 */
export const EntityPicker = ({
  label,
  texts,
  items,
  status,
  value,
  search,
  onSearch,
  onSelect,
  onClear,
  error,
  disabled = false,
  autoFocus = false,
}: EntityPickerProps): ReactElement => {
  const combobox = useCombobox({ onDropdownClose: (): void => combobox.resetSelectedOption() })
  const inputRef = useRef<HTMLInputElement>(null)
  const labelId: string = useId()

  const clear = (): void => {
    onClear()
    // Le champ revient à la place de la ligne retirée : le focus le suit.
    window.setTimeout((): void => inputRef.current?.focus(), 0)
  }

  if (value !== null) {
    return (
      <Box className={classes['root']}>
        <span
          id={labelId}
          className={classes['label']}
        >
          {label}
        </span>
        <Box
          className={classes['chosen']}
          role="group"
          aria-labelledby={labelId}
          data-error={error ? '' : undefined}
        >
          <UserAvatar person={value.person ?? { displayName: value.primary }} />
          <Box className={classes['item']}>
            <span className={classes['primary']}>{value.primary}</span>
            {value.secondary && <span className={classes['secondary']}>{value.secondary}</span>}
          </Box>
          <button
            type="button"
            className={classes['clear']}
            aria-label={texts.clear}
            disabled={disabled}
            onClick={clear}
          >
            <Icon name="x" />
          </button>
        </Box>
        {error && <p className={classes['error']}>{error}</p>}
      </Box>
    )
  }

  const message: string | null =
    status === 'loading'
      ? texts.loading
      : status === 'error'
        ? texts.error
        : status === 'ready' && items.length === 0
          ? texts.empty
          : null

  return (
    <Combobox
      store={combobox}
      withinPortal
      onOptionSubmit={(id: string): void => {
        onSelect(id)
        combobox.closeDropdown()
      }}
    >
      <Combobox.Target>
        <TextField
          ref={inputRef}
          label={label}
          hint={texts.hint}
          placeholder={texts.placeholder}
          value={search}
          error={error}
          disabled={disabled}
          autoFocus={autoFocus}
          autoComplete="off"
          leftSection={<Icon name="search" />}
          onChange={(event: ChangeEvent<HTMLInputElement>): void => {
            onSearch(event.currentTarget.value)
            combobox.openDropdown()
            combobox.updateSelectedOptionIndex()
          }}
          onFocus={(): void => combobox.openDropdown()}
          onBlur={(): void => combobox.closeDropdown()}
        />
      </Combobox.Target>
      <Combobox.Dropdown
        className={classes['dropdown']}
        hidden={status === 'idle'}
      >
        <Combobox.Options>
          {message !== null && (
            <Combobox.Empty
              className={classes['status']}
              role="status"
            >
              {message}
            </Combobox.Empty>
          )}
          {status === 'ready' &&
            items.map((item: PickerItem): ReactElement => (
              <Combobox.Option
                key={item.id}
                value={item.id}
                className={classes['option']}
              >
                {item.person && <UserAvatar person={item.person} />}
                <span className={classes['optionText']}>
                  <span className={classes['primary']}>{item.primary}</span>
                  {item.secondary && <span className={classes['secondary']}>{item.secondary}</span>}
                </span>
              </Combobox.Option>
            ))}
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  )
}
