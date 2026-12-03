// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Box, Menu } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/molecules/menus/Menus.module.css'
import type { ActionMenuItem, ActionMenuProps } from '@/components/ui/molecules/types/menu.types'

/**
 * Menu d'actions déclenché par un bouton à trois points : une liste d'actions, dont une peut être destructive. En petit,
 * le bouton tient dans une ligne de texte sans la grandir.
 */
export const ActionMenu = ({ label, items, size = 'md' }: ActionMenuProps): ReactElement => {
  return (
    <Menu
      position="bottom-end"
      offset={6}
      transitionProps={{ duration: 0 }}
      classNames={{ dropdown: classes['dropdown'], item: classes['item'] }}
    >
      <Menu.Target>
        <Box
          component="button"
          type="button"
          className={classes['trigger']}
          data-size={size}
          aria-label={label}
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M5 12h.01M12 12h.01M19 12h.01" />
          </svg>
        </Box>
      </Menu.Target>
      <Menu.Dropdown>
        {items.map((item: ActionMenuItem): ReactElement => (
          <Menu.Item
            key={item.key}
            data-tone={item.tone}
            onClick={item.onSelect}
          >
            {item.label}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  )
}
