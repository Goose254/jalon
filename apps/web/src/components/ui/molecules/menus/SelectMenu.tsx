// -- Imports bibliothèques --
import { Fragment, type ReactElement } from 'react'
import { Menu } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/molecules/menus/Menus.module.css'
import type {
  SelectMenuGroup,
  SelectMenuItem,
  SelectMenuProps,
} from '@/components/ui/molecules/types/menu.types'

/**
 * Menu de sélection ouvert par un bouton nommé : des groupes de choix avec leur titre, une précision facultative
 * sous chaque choix. Flèches, Entrée et Échap sont ceux du menu ; le focus revient sur le bouton à la fermeture.
 */
export const SelectMenu = ({ label, groups }: SelectMenuProps): ReactElement => {
  return (
    <Menu
      position="bottom-end"
      offset={6}
      transitionProps={{ duration: 0 }}
      classNames={{
        dropdown: `${classes['dropdown']} ${classes['selectDropdown']}`,
        item: classes['item'],
        label: classes['label'],
        divider: classes['divider'],
      }}
    >
      <Menu.Target>
        <DefaultButton
          size="sm"
          rightSection={<Icon name="chevD" />}
        >
          {label}
        </DefaultButton>
      </Menu.Target>
      <Menu.Dropdown>
        {groups.map((group: SelectMenuGroup, index: number): ReactElement => (
          <Fragment key={group.key}>
            {index > 0 && <Menu.Divider />}
            {group.label !== undefined && <Menu.Label>{group.label}</Menu.Label>}
            {group.items.length === 0 && group.emptyText !== undefined && (
              <Menu.Item disabled>{group.emptyText}</Menu.Item>
            )}
            {group.items.map((item: SelectMenuItem): ReactElement => (
              <Menu.Item
                key={item.key}
                disabled={item.disabled}
                onClick={item.onSelect}
              >
                <span className={classes['itemText']}>
                  {item.label}
                  {item.description !== undefined && (
                    <span className={classes['itemDescription']}>{item.description}</span>
                  )}
                </span>
              </Menu.Item>
            ))}
          </Fragment>
        ))}
      </Menu.Dropdown>
    </Menu>
  )
}
