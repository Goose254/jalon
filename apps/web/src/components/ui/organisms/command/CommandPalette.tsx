// -- Imports bibliothèques --
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactElement,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Modal } from '@mantine/core'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/organisms/command/Command.module.css'
import { PaletteList } from '@/components/ui/organisms/command/PaletteList'
import { usePaletteItems } from '@/components/ui/organisms/command/usePaletteItems'
import type {
  CommandPaletteProps,
  PaletteItem,
  PaletteMode,
} from '@/components/ui/organisms/types/command.types'

/**
 * Palette de commandes : un champ de saisie et la liste de ses résultats (consultations récentes, actions du contexte,
 * sections, projets, tickets et pages). Entièrement au clavier : les flèches parcourent la liste sans quitter le
 * champ, Entrée choisit, Échap ferme. Le focus est piégé dans la boîte et revient à l'élément qui l'avait quand elle se
 * ferme. Un choix peut faire passer la palette en mode « projet » ou « statut ».
 */
export const CommandPalette = ({ initialMode, onClose }: CommandPaletteProps): ReactElement => {
  const { t } = useTranslation('overview')
  const baseId: string = useId()
  const [mode, setMode] = useState<PaletteMode>(initialMode)
  const [query, setQuery] = useState<string>('')
  const [active, setActive] = useState<number>(0)
  const input = useRef<HTMLInputElement>(null)
  // La palette est montée à l'ouverture et démontée à la fermeture : le focus revient à ce qui le tenait avant.
  const [opener] = useState<Element | null>((): Element | null => document.activeElement)
  useEffect(
    (): (() => void) => (): void => {
      window.setTimeout((): void => {
        if (opener instanceof HTMLElement && opener.isConnected) {
          opener.focus()
        }
      }, 0)
    },
    [opener],
  )
  const { items, loading } = usePaletteItems(
    query,
    mode,
    (next: PaletteMode): void => {
      setMode(next)
      setQuery('')
      setActive(0)
    },
    onClose,
  )
  const index: number = Math.min(active, Math.max(0, items.length - 1))
  const optionId = (position: number): string => `${baseId}-option-${position}`

  // L'élément actif reste visible quand la liste défile.
  useEffect((): void => {
    document.getElementById(optionId(index))?.scrollIntoView({ block: 'nearest' })
  })

  const choose = (position: number): void => {
    const item: PaletteItem | undefined = items[position]
    if (item !== undefined) {
      item.run()
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (items.length > 0) {
        setActive((index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length)
      }
    } else if (event.key === 'Home' && event.ctrlKey) {
      event.preventDefault()
      setActive(0)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      choose(index)
    } else if (event.key === 'Backspace' && query === '' && mode !== 'all') {
      event.preventDefault()
      setMode('all')
    }
  }

  return (
    <Modal.Root
      opened
      onClose={onClose}
      centered={false}
      transitionProps={{ duration: 0 }}
      classNames={{
        overlay: classes['overlay'],
        content: classes['dialog'],
        body: classes['body'],
      }}
    >
      <Modal.Overlay backgroundOpacity={1} />
      <Modal.Content aria-label={t('palette.title')}>
        <Modal.Body>
          <Box className={classes['bar']}>
            <Icon name="search" />
            <input
              ref={input}
              className={classes['input']}
              type="text"
              role="combobox"
              autoComplete="off"
              spellCheck={false}
              data-autofocus
              aria-label={t(`palette.input.${mode}`)}
              placeholder={t(`palette.input.${mode}`)}
              aria-expanded
              aria-controls={`${baseId}-list`}
              aria-activedescendant={items.length > 0 ? optionId(index) : undefined}
              aria-autocomplete="list"
              value={query}
              onChange={(event: ChangeEvent<HTMLInputElement>): void => {
                setQuery(event.currentTarget.value)
                setActive(0)
              }}
              onKeyDown={onKeyDown}
            />
            <kbd className={classes['kbd']}>{t('palette.escape')}</kbd>
          </Box>
          <PaletteList
            items={items}
            active={index}
            listboxId={`${baseId}-list`}
            optionId={optionId}
            emptyText={loading ? t('palette.searching') : t('palette.empty')}
            onChoose={choose}
            onHover={setActive}
          />
        </Modal.Body>
      </Modal.Content>
    </Modal.Root>
  )
}
