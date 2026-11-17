// -- Imports bibliothèques --
import { useRef, type ChangeEvent, type FocusEvent, type ReactElement } from 'react'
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

/**
 * Champ de recherche de la barre du haut : un combobox dont la liste de résultats est un listbox à descendant
 * actif. Le focus ne quitte jamais le champ pour naviguer ; Échap ferme la liste, la sortie du bloc aussi.
 */
export const GlobalSearch = (): ReactElement => {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const search: GlobalSearchState = useGlobalSearch(inputRef)
  const expanded: boolean = search.open && search.text.trim().length >= 2

  return (
    <Box
      className={classes['search']}
      role="search"
      onBlur={(event: FocusEvent<HTMLElement>): void => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          search.setOpen(false)
        }
      }}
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
  )
}
