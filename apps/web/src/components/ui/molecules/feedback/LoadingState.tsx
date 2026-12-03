// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PathLoader } from '@/components/ui/atoms/brand/loaders/PathLoader'
import { PoleLoader } from '@/components/ui/atoms/brand/loaders/PoleLoader'
import { WordmarkLoader } from '@/components/ui/atoms/brand/loaders/WordmarkLoader'
import classes from '@/components/ui/molecules/feedback/Feedback.module.css'
import type {
  LoadingStateProps,
  LoadingVariant,
} from '@/components/ui/molecules/types/feedback.types'

/** Mouvement de la marque propre à chaque place. */
const GRAPHICS: Record<LoadingVariant, ReactElement> = {
  inline: (
    <PoleLoader
      variant="run"
      size={18}
    />
  ),
  section: (
    <PoleLoader
      variant="gauge"
      size={40}
    />
  ),
  page: (
    <PoleLoader
      variant="plant"
      size={64}
    />
  ),
  screen: <WordmarkLoader />,
  long: <PathLoader />,
}

/** Variantes dont le texte reste visible ; les autres ne le donnent qu'aux lecteurs d'écran. */
const VISIBLE_LABEL: readonly LoadingVariant[] = ['inline', 'section', 'long']

/** État de chargement : la marque en mouvement selon la place, et un texte annoncé aux lecteurs d'écran. */
export const LoadingState = ({ variant, label }: LoadingStateProps): ReactElement => {
  const { t } = useTranslation()

  return (
    <Box
      component={variant === 'inline' ? 'span' : 'div'}
      className={[classes['state'], classes[variant]].join(' ')}
      role="status"
      data-loading-state={variant}
    >
      {GRAPHICS[variant]}
      <span className={VISIBLE_LABEL.includes(variant) ? undefined : 'jl-sr-only'}>
        {label ?? t('ui.loading')}
      </span>
    </Box>
  )
}
