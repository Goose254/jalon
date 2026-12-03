// -- Imports bibliothèques --
import type { KeyboardEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/organisms/command/Command.module.css'
import type { PaletteItem, PaletteListProps } from '@/components/ui/organisms/types/command.types'

/** Liste des résultats : un listbox à descendant actif, une rubrique titrée à chaque changement de famille. */
export const PaletteList = ({
  items,
  active,
  listboxId,
  optionId,
  emptyText,
  onChoose,
  onHover,
}: PaletteListProps): ReactElement => {
  const { t } = useTranslation('overview')

  return (
    <ul
      id={listboxId}
      role="listbox"
      aria-label={t('palette.results')}
      className={classes['list']}
    >
      {items.length === 0 && <li className={classes['empty']}>{emptyText}</li>}
      {items.map((item: PaletteItem, index: number): ReactElement => {
        const heading: boolean = index === 0 || items[index - 1]?.group !== item.group

        return (
          <li
            key={item.id}
            role="presentation"
          >
            {heading && (
              <span
                className={classes['heading']}
                role="presentation"
              >
                {t(`palette.groups.${item.group}`)}
              </span>
            )}
            <span
              id={optionId(index)}
              role="option"
              aria-selected={index === active}
              className={classes['option']}
              data-active={index === active ? '' : undefined}
              tabIndex={-1}
              onPointerMove={(): void => onHover(index)}
              onClick={(): void => onChoose(index)}
              onKeyDown={(event: KeyboardEvent<HTMLSpanElement>): void => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onChoose(index)
                }
              }}
            >
              <Icon name={item.icon} />
              <span className={classes['label']}>{item.label}</span>
              {item.hint !== undefined && <span className={classes['hint']}>{item.hint}</span>}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
