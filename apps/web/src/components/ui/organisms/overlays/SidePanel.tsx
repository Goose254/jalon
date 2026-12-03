// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Drawer } from '@mantine/core'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/components/ui/organisms/overlays/Overlays.module.css'
import type { SidePanelProps } from '@/components/ui/organisms/types/overlay.types'

/**
 * Panneau latéral qui glisse depuis la droite : focus piégé, Échap et clic sur le fond le ferment. Sur un téléphone, il
 * occupe tout l'écran.
 */
export const SidePanel = ({
  opened,
  onClose,
  title,
  header,
  children,
}: SidePanelProps): ReactElement => {
  const { t } = useTranslation()

  return (
    <Drawer.Root
      opened={opened}
      onClose={onClose}
      position="right"
      transitionProps={{ duration: 0 }}
      classNames={{
        overlay: classes['overlay'],
        content: classes['panel'],
        header: classes['panelHeader'],
        title: classes['panelTitle'],
        close: classes['close'],
        body: classes['panelBody'],
      }}
    >
      <Drawer.Overlay backgroundOpacity={1} />
      <Drawer.Content aria-label={title}>
        <Drawer.Header>
          {header ? (
            <Box className={classes['panelHeaderContent']}>{header}</Box>
          ) : (
            <Drawer.Title>{title}</Drawer.Title>
          )}
          <Drawer.CloseButton
            aria-label={t('ui.close')}
            icon={<Icon name="x" />}
          />
        </Drawer.Header>
        <Drawer.Body>{children}</Drawer.Body>
      </Drawer.Content>
    </Drawer.Root>
  )
}
