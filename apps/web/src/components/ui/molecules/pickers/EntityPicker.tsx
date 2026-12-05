// -- Imports bibliothèques --
import { useEffect, useId, useRef, type ChangeEvent, type ReactElement } from 'react'
import { Box, Combobox, useCombobox, type ComboboxDropdownEventSource } from '@mantine/core'

// -- Imports internes --
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/molecules/pickers/Pickers.module.css'
import type {
  EntityPickerProps,
  PickerItem,
  PickerItemPartProps,
} from '@/components/ui/molecules/types/picker.types'

/**
 * Avatar d'une ligne : celui du compte ; sans compte, les initiales du texte principal sur la ligne choisie seulement.
 * Une ligne nue n'en a pas.
 */
const ItemAvatar = ({ item, initials = false }: PickerItemPartProps): ReactElement | null => {
  if (item.plain === true || (item.person === undefined && !initials)) {
    return null
  }

  return <UserAvatar person={item.person ?? { displayName: item.primary }} />
}

/** Texte d'une ligne : le nom, la mention qui le suit, puis le texte secondaire. */
const ItemText = ({ item }: PickerItemPartProps): ReactElement => {
  return (
    <span className={classes['optionText']}>
      <span className={classes['primary']}>
        {item.primary}
        {item.hint && <span className={classes['hint']}> {item.hint}</span>}
      </span>
      {item.secondary && <span className={classes['secondary']}>{item.secondary}</span>}
    </span>
  )
}

/**
 * Sélecteur à recherche : un champ, une liste d'options au clavier (flèches, Entrée, Échap), puis une ligne
 * « choix fait » qu'on retire pour chercher à nouveau. Les résultats viennent de l'appelant ; les lignes épinglées
 * passent devant eux tant que rien n'est saisi. Après un choix, ou une liste fermée au clavier, le focus va sur le
 * bouton de la ligne choisie.
 */
export const EntityPicker = ({
  label,
  hideLabel = false,
  texts,
  items,
  pinned = [],
  status,
  value,
  search,
  onSearch,
  onSelect,
  onClear,
  onDismiss,
  clearIcon = 'x',
  error,
  disabled = false,
  autoFocus = false,
}: EntityPickerProps): ReactElement => {
  const chose = useRef<boolean>(false)
  const focusChosen = useRef<boolean>(false)
  const combobox = useCombobox({
    onDropdownClose: (source: ComboboxDropdownEventSource): void => {
      combobox.resetSelectedOption()
      if (chose.current) {
        chose.current = false

        return
      }
      focusChosen.current = source === 'keyboard'
      onDismiss?.()
    },
  })
  const inputRef = useRef<HTMLInputElement>(null)
  const clearRef = useRef<HTMLButtonElement>(null)
  const labelId: string = useId()

  useEffect((): void => {
    if (value !== null && focusChosen.current) {
      clearRef.current?.focus()
    }
    focusChosen.current = false
  }, [value])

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
          className={hideLabel ? 'jl-sr-only' : classes['label']}
        >
          {label}
        </span>
        <Box
          className={classes['chosen']}
          role="group"
          aria-labelledby={labelId}
          data-error={error ? '' : undefined}
        >
          <ItemAvatar
            item={value}
            initials
          />
          <ItemText item={value} />
          <button
            ref={clearRef}
            type="button"
            className={classes['clear']}
            aria-label={texts.clear}
            disabled={disabled}
            onClick={clear}
          >
            <Icon name={clearIcon} />
          </button>
        </Box>
        {error && <p className={classes['error']}>{error}</p>}
      </Box>
    )
  }

  const shownPinned: readonly PickerItem[] = search.trim() === '' ? pinned : []
  const results: readonly PickerItem[] =
    status === 'ready'
      ? items.filter(
          (item: PickerItem): boolean =>
            !shownPinned.some((pin: PickerItem): boolean => pin.id === item.id),
        )
      : []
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
        chose.current = true
        focusChosen.current = true
        onSelect(id)
        combobox.closeDropdown()
      }}
    >
      <Combobox.Target>
        <TextField
          ref={inputRef}
          label={hideLabel ? undefined : label}
          aria-label={hideLabel ? label : undefined}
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
        hidden={status === 'idle' && shownPinned.length === 0}
      >
        <Combobox.Options className={classes['options']}>
          {[...shownPinned, ...results].map((item: PickerItem): ReactElement => (
            <Combobox.Option
              key={item.id}
              value={item.id}
              className={classes['option']}
            >
              <ItemAvatar item={item} />
              <ItemText item={item} />
            </Combobox.Option>
          ))}
          {message !== null && (
            <Combobox.Empty
              className={classes['status']}
              role="status"
            >
              {message}
            </Combobox.Empty>
          )}
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  )
}
