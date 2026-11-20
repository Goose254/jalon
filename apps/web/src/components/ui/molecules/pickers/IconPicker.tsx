// -- Imports bibliothèques --
import { useEffect, useRef, useState, type KeyboardEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { PAGE_ICON_COLORS, PAGE_ICONS } from '@jalon/shared'
import type { PageIcon as PageIconName, PageIconColor } from '@jalon/shared'
import { Box, Popover } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { PageIcon } from '@/components/ui/atoms/icons/PageIcon'
import classes from '@/components/ui/molecules/pickers/IconPicker.module.css'
import type { IconPickerProps } from '@/components/ui/molecules/types/picker.types'

/** Nombre d'icônes par ligne de la grille, pour les flèches haut et bas. */
const COLUMNS: number = 8

/**
 * Sélecteur d'icône et de couleur d'une page ou d'un dossier : un bouton qui montre l'icône courante et ouvre une grille
 * cherchable par libellé français. Les flèches se déplacent dans la grille, Entrée ou espace choisit, Échap ferme.
 * Les couleurs nomment des jetons du thème ; « Par défaut » rend l'icône du genre.
 */
export const IconPicker = ({
  kind,
  value,
  onChange,
  label,
  disabled = false,
}: IconPickerProps): ReactElement => {
  const { t } = useTranslation()
  const [opened, setOpened] = useState<boolean>(false)
  const [query, setQuery] = useState<string>('')
  const grid = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const dropdown = useRef<HTMLDivElement>(null)
  const needle: string = query.trim().toLocaleLowerCase('fr')
  const shown: readonly PageIconName[] = PAGE_ICONS.filter(
    (name: PageIconName): boolean =>
      needle === '' || t(`ui.pageIcons.${name}`).toLocaleLowerCase('fr').includes(needle),
  )

  // Tant que le sélecteur est ouvert, le focus reste dans sa fenêtre : si un autre élément le prend (l'éditeur qui se
  // monte sous la fenêtre), il revient au champ de recherche.
  useEffect((): (() => void) | undefined => {
    if (!opened) {
      return undefined
    }
    const keepFocus = (event: FocusEvent): void => {
      const target: EventTarget | null = event.target
      if (
        target instanceof Node &&
        dropdown.current !== null &&
        !dropdown.current.contains(target) &&
        trigger.current?.contains(target) !== true
      ) {
        dropdown.current.querySelector<HTMLElement>('[data-autofocus]')?.focus()
      }
    }
    document.addEventListener('focusin', keepFocus)

    return (): void => document.removeEventListener('focusin', keepFocus)
  }, [opened])

  const focusCell = (index: number): void => {
    const cells: NodeListOf<HTMLElement> | undefined =
      grid.current?.querySelectorAll<HTMLElement>('[role="option"]')
    cells?.[Math.max(0, Math.min(index, (cells?.length ?? 1) - 1))]?.focus()
  }

  const onGridKey = (event: KeyboardEvent<HTMLElement>, index: number): void => {
    const delta: number | undefined = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: COLUMNS,
      ArrowUp: -COLUMNS,
    }[event.key]
    if (delta !== undefined) {
      event.preventDefault()
      focusCell(index + delta)
    } else if (event.key === 'Home') {
      event.preventDefault()
      focusCell(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      focusCell(shown.length - 1)
    }
  }

  const pick = (icon: PageIconName | null): void => {
    onChange({ icon, color: value.color })
    setOpened(false)
  }

  return (
    <Popover
      opened={opened && !disabled}
      onChange={setOpened}
      position="bottom-start"
      offset={6}
      trapFocus
      returnFocus
      transitionProps={{ duration: 0 }}
      classNames={{ dropdown: classes['dropdown'] }}
    >
      <Popover.Target>
        <button
          ref={trigger}
          type="button"
          className={classes['trigger']}
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={opened}
          disabled={disabled}
          onClick={(): void => {
            setQuery('')
            setOpened((current: boolean): boolean => !current)
          }}
        >
          <PageIcon
            kind={kind}
            icon={value.icon}
            color={value.color}
          />
        </button>
      </Popover.Target>
      <Popover.Dropdown
        ref={dropdown}
        aria-label={label}
      >
        <TextField
          size="sm"
          data-autofocus
          aria-label={t('ui.iconPicker.search')}
          placeholder={t('ui.iconPicker.search')}
          value={query}
          onChange={(event: React.ChangeEvent<HTMLInputElement>): void =>
            setQuery(event.currentTarget.value)
          }
          onKeyDown={(event: KeyboardEvent<HTMLInputElement>): void => {
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              focusCell(0)
            }
          }}
        />
        <Box
          ref={grid}
          role="listbox"
          aria-label={t('ui.iconPicker.icons')}
          className={classes['grid']}
        >
          {shown.map((name: PageIconName, index: number): ReactElement => (
            <button
              key={name}
              type="button"
              role="option"
              aria-selected={value.icon === name}
              aria-label={t(`ui.pageIcons.${name}`)}
              title={t(`ui.pageIcons.${name}`)}
              tabIndex={index === 0 ? 0 : -1}
              className={classes['cell']}
              onClick={(): void => pick(name)}
              onKeyDown={(event: KeyboardEvent<HTMLElement>): void => onGridKey(event, index)}
            >
              <PageIcon
                kind={kind}
                icon={name}
                color={value.color}
              />
            </button>
          ))}
        </Box>
        {shown.length === 0 && <p className={classes['none']}>{t('ui.iconPicker.none')}</p>}
        <Box
          role="radiogroup"
          aria-label={t('ui.iconPicker.colors')}
          className={classes['colors']}
        >
          <button
            type="button"
            role="radio"
            aria-checked={value.color === null}
            aria-label={t('ui.pageIconColors.none')}
            title={t('ui.pageIconColors.none')}
            className={classes['swatch']}
            data-tone="none"
            onClick={(): void => onChange({ icon: value.icon, color: null })}
          />
          {PAGE_ICON_COLORS.map((color: PageIconColor): ReactElement => (
            <button
              key={color}
              type="button"
              role="radio"
              aria-checked={value.color === color}
              aria-label={t(`ui.pageIconColors.${color}`)}
              title={t(`ui.pageIconColors.${color}`)}
              className={classes['swatch']}
              data-tone={color}
              onClick={(): void => onChange({ icon: value.icon, color })}
            />
          ))}
        </Box>
        <DefaultButton
          size="sm"
          onClick={(): void => {
            onChange({ icon: null, color: null })
            setOpened(false)
          }}
        >
          {t('ui.iconPicker.reset')}
        </DefaultButton>
      </Popover.Dropdown>
    </Popover>
  )
}
