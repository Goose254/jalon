// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Menu } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import classes from '@/components/ui/molecules/navigation/Navigation.module.css'
import type {
  CounterTabItem,
  TabsOverflowMenuProps,
} from '@/components/ui/molecules/types/navigation.types'

/**
 * Menu « Plus » en bout de barre : les onglets qui ne tiennent pas. Le bouton prend l'état actif quand
 * l'onglet courant s'y trouve ; l'entrée courante porte `aria-current`.
 */
export const TabsOverflowMenu = ({
  items,
  value,
  onChange,
}: TabsOverflowMenuProps): ReactElement => {
  const { t } = useTranslation()
  const active: boolean = items.some((item: CounterTabItem): boolean => item.value === value)

  return (
    <Menu
      position="bottom-end"
      offset={6}
      transitionProps={{ duration: 0 }}
      classNames={{ dropdown: classes['overflowDropdown'], item: classes['overflowItem'] }}
    >
      <Menu.Target>
        <Box
          component="button"
          type="button"
          className={classes['tab']}
          data-active={active ? '' : undefined}
        >
          {t('ui.tabsMore')}
        </Box>
      </Menu.Target>
      <Menu.Dropdown>
        {items.map((item: CounterTabItem): ReactElement => (
          <Menu.Item
            key={item.value}
            aria-current={item.value === value ? 'page' : undefined}
            onClick={(): void => onChange(item.value)}
          >
            {item.label}
            {item.count !== undefined && <StatusBadge tone="warn">{item.count}</StatusBadge>}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  )
}
