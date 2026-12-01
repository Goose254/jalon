// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { CopyField } from '@/components/ui/molecules/fields/CopyField'
import { McpHelp } from '@/pages/admin/serviceAccounts/McpHelp'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'

/** Chemin des routes publiques de l'API, sous l'adresse de l'instance. */
const API_PATH: string = '/api/v1'

/** Aide d'emploi de l'API : adresse de base de cette instance, exemple d'appel avec un jeton fictif, description OpenAPI, connexion d'un assistant MCP. */
export const ApiHelpCard = (): ReactElement => {
  const { t } = useTranslation('integrations')
  const base: string = `${window.location.origin}${API_PATH}`
  const example: string = `curl -H "Authorization: Bearer ${t('api.placeholder')}" \\\n  ${base}/projects`

  return (
    <Card
      title={t('api.title')}
      description={t('api.description')}
    >
      <CardBody>
        <Box className={classes['form']}>
          <CopyField
            label={t('api.base')}
            value={base}
          />
          <Box className={classes['form']}>
            <span className={classes['note']}>{t('api.example')}</span>
            <pre className={classes['pre']}>{example}</pre>
          </Box>
          <p className={classes['note']}>
            {t('api.openapi', { path: `${API_PATH}/openapi.json` })}
          </p>
          <McpHelp />
        </Box>
      </CardBody>
    </Card>
  )
}
