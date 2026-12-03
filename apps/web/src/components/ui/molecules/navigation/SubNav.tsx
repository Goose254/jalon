// -- Imports bibliothèques --
import { useRef, type ReactElement } from 'react'
import { NavLink, useLocation } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/molecules/navigation/Navigation.module.css'
import type { SubNavItem, SubNavProps } from '@/components/ui/molecules/types/navigation.types'
import { useSlidingMarker } from '@/hooks/useSlidingMarker'

/**
 * Navigation verticale d'une zone (réglages d'un projet) : une entrée par adresse, `aria-current` sur l'entrée
 * active, et un repère unique qui glisse de l'une à l'autre. En fenêtre étroite, elle devient une bande horizontale
 * qui défile au-dessus de la section.
 */
export const SubNav = ({ label, items }: SubNavProps): ReactElement => {
  const { pathname } = useLocation()
  const nav = useRef<HTMLElement>(null)
  useSlidingMarker({
    container: nav,
    target: '[aria-current="page"]',
    items: 'a',
    watch: `${pathname}|${items.map((item: SubNavItem): string => item.value).join(',')}`,
  })

  return (
    <Box
      ref={nav}
      component="nav"
      aria-label={label}
      className={`${classes['subNav']} jl-scroll-x`}
    >
      {items.map((item: SubNavItem): ReactElement => (
        <NavLink
          key={item.value}
          to={item.to}
          className={classes['subNavItem']}
        >
          {item.label}
        </NavLink>
      ))}
      <span
        className={classes['subNavMarker']}
        aria-hidden="true"
      />
    </Box>
  )
}
