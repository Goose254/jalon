// -- Imports bibliothèques --
import { useEffect, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'

/** Durée d'affichage de l'avis de reprise, en millisecondes. */
const NOTICE_MS: number = 8_000

/** Avis bref : la page vient d'être remise à une version antérieure ; il disparaît seul. */
export const RestoredNotice = (): ReactElement | null => {
  const { t } = useTranslation('spaces')
  const [visible, setVisible] = useState<boolean>(true)

  useEffect((): (() => void) => {
    const timer: ReturnType<typeof setTimeout> = setTimeout(
      (): void => setVisible(false),
      NOTICE_MS,
    )

    return (): void => clearTimeout(timer)
  }, [])

  return visible ? (
    <InlineAlert tone="info">
      <span role="status">{t('page.banner.restored')}</span>
    </InlineAlert>
  ) : null
}
