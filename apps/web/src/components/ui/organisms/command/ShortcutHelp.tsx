// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import classes from '@/components/ui/organisms/command/Command.module.css'
import { SHORTCUTS } from '@/components/ui/organisms/command/shortcuts.constants'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import type {
  ShortcutDefinition,
  ShortcutHelpProps,
} from '@/components/ui/organisms/types/command.types'

/** Aide des raccourcis : la liste documentée et l'interrupteur des raccourcis d'une touche, gardé sur ce navigateur. */
export const ShortcutHelp = ({
  opened,
  onClose,
  enabled,
  onToggle,
}: ShortcutHelpProps): ReactElement => {
  const { t } = useTranslation('overview')

  return (
    <ConfirmDialog
      opened={opened}
      title={t('shortcuts.title')}
      confirmLabel={t('shortcuts.close')}
      hideConfirm
      cancelLabel={t('shortcuts.close')}
      onConfirm={onClose}
      onCancel={onClose}
    >
      <ul className={classes['shortcuts']}>
        {SHORTCUTS.map((shortcut: ShortcutDefinition): ReactElement => (
          <li
            key={shortcut.id}
            className={classes['shortcut']}
          >
            <span>{t(`shortcuts.items.${shortcut.id}`)}</span>
            <span className={classes['keys']}>
              {shortcut.keys.map((key: string, index: number): ReactElement => (
                <span
                  key={`${key}-${index}`}
                  className={classes['keys']}
                >
                  {index > 0 && shortcut.sequence && <span>{t('shortcuts.then')}</span>}
                  <kbd className={classes['kbd']}>{key}</kbd>
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <SwitchField
        label={t('shortcuts.toggle')}
        hint={t('shortcuts.toggleHint')}
        checked={enabled}
        onChange={onToggle}
      />
    </ConfirmDialog>
  )
}
