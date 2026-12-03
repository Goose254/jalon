// -- Imports bibliothèques --
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
  type ReactElement,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/organisms/layouts/shell/search/Search.module.css'
import { SearchPanel } from '@/components/ui/organisms/layouts/shell/search/SearchPanel'
import {
  useGlobalSearch,
  type GlobalSearch as GlobalSearchState,
} from '@/components/ui/organisms/layouts/shell/search/useGlobalSearch'
import type { GlobalSearchProps } from '@/components/ui/organisms/types/shell.types'
import { isSearchable } from '@/services/search/search.service'

/**
 * Champ de recherche de la barre du haut : un combobox dont la liste de résultats est un listbox à descendant
 * actif. Le focus ne quitte jamais le champ pour naviguer ; Échap ferme la liste, la sortie du bloc aussi.
 * Replié, un bouton prend sa place : il ouvre le même champ par-dessus la barre, avec le focus dedans ; Échap ou
 * la sortie du bloc le referme et Échap rend le focus au bouton. `/` ouvre la recherche dans les deux états.
 */
export const GlobalSearch = ({ collapsed = false }: GlobalSearchProps): ReactElement => {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef<boolean>(false)
  const [opened, setOpened] = useState<boolean>(false)
  const summon = useCallback((): void => {
    if (collapsed) {
      setOpened(true)
    } else {
      inputRef.current?.focus()
    }
  }, [collapsed])
  const search: GlobalSearchState = useGlobalSearch(inputRef, summon)
  const expanded: boolean = search.open && isSearchable(search.text.trim())
  const overlay: boolean = collapsed && opened

  useEffect((): void => {
    if (overlay) {
      inputRef.current?.focus()
    } else if (restoreFocus.current) {
      restoreFocus.current = false
      buttonRef.current?.focus()
    }
  }, [overlay])

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === 'Escape' && overlay) {
      event.preventDefault()
      search.setOpen(false)
      restoreFocus.current = true
      setOpened(false)
    }
  }

  return (
    <Box
      className={classes['search']}
      role="search"
      data-topbar="search"
      data-collapsed={collapsed ? '' : undefined}
      onKeyDown={onKeyDown}
      onBlur={(event: FocusEvent<HTMLElement>): void => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          search.setOpen(false)
          setOpened(false)
        }
      }}
    >
      {collapsed && (
        <Box
          ref={buttonRef}
          component="button"
          type="button"
          className={classes['trigger']}
          aria-label={t('shell.topbar.searchLabel')}
          aria-keyshortcuts="/"
          aria-expanded={overlay}
          title={t('shell.topbar.search')}
          data-open={overlay ? '' : undefined}
          onClick={(): void => setOpened(true)}
        >
          <Icon name="search" />
        </Box>
      )}
      <Box
        className={classes['field']}
        hidden={collapsed && !opened}
      >
        <TextField
          ref={inputRef}
          size="sm"
          type="search"
          role="combobox"
          autoComplete="off"
          leftSection={<Icon name="search" />}
          placeholder={t('shell.topbar.search')}
          aria-label={t('shell.topbar.searchLabel')}
          aria-keyshortcuts="/"
          aria-expanded={expanded}
          aria-controls={search.panel.listboxId}
          aria-activedescendant={search.activeId}
          aria-autocomplete="list"
          value={search.text}
          onFocus={(): void => search.setOpen(true)}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            search.setText(event.currentTarget.value)
          }
          onKeyDown={search.onKeyDown}
        />
        {expanded && <SearchPanel {...search.panel} />}
      </Box>
    </Box>
  )
}
