// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import classes from '@/pages/projects/backlog/Backlog.module.css'
import type { SprintsBarProps } from '@/pages/projects/backlog/backlog.types'
import { ClosedSprints } from '@/pages/projects/backlog/sprints/ClosedSprints'

/** Section « Sprints » du backlog : l'option du projet, la création d'un sprint et la liste des sprints clos. */
export const SprintsBar = ({
  enabled,
  canManage,
  closed,
  onCreate,
  onToggle,
  onReport,
}: SprintsBarProps): ReactElement => {
  const { t } = useTranslation('planning')

  if (!enabled && !canManage) {
    return (
      <SectionTitle
        level={2}
        hidden
      >
        {t('tabs.backlog')}
      </SectionTitle>
    )
  }

  return (
    <section
      className={classes['sprintsBar']}
      aria-labelledby="sprints-title"
    >
      <Box className={classes['sprintsHead']}>
        <Box className={classes['sprintsIntro']}>
          <SectionTitle
            level={2}
            id="sprints-title"
          >
            {t('sprints.title')}
          </SectionTitle>
          <p className={classes['hint']}>{enabled ? t('sprints.onText') : t('sprints.offText')}</p>
        </Box>
        {canManage && (
          <Box className={classes['toolbarGroup']}>
            {enabled && (
              <DefaultButton
                size="sm"
                leftSection={<Icon name="plus" />}
                onClick={onCreate}
              >
                {t('sprints.create')}
              </DefaultButton>
            )}
            <DefaultButton
              size="sm"
              onClick={(): void => onToggle(!enabled)}
            >
              {enabled ? t('sprints.disable') : t('sprints.enable')}
            </DefaultButton>
          </Box>
        )}
      </Box>
      {enabled && (
        <ClosedSprints
          sprints={closed}
          onReport={onReport}
        />
      )}
    </section>
  )
}
