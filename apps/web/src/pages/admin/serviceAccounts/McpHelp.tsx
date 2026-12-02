// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { CopyField } from '@/components/ui/molecules/fields/CopyField'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import {
  claudeCodeCommand,
  MCP_PATH,
  mcpServersConfig,
} from '@/pages/admin/serviceAccounts/mcpHelp.utils'

/**
 * Aide de connexion d'un assistant MCP : l'adresse de cette instance et une configuration à copier, avec un jeton fictif,
 * et le rappel qu'une personne connecte son propre assistant sans jeton, sous son compte.
 */
export const McpHelp = (): ReactElement => {
  const { t } = useTranslation('integrations')
  const address: string = `${window.location.origin}${MCP_PATH}`
  const placeholder: string = t('api.placeholder')

  return (
    <Box className={classes['form']}>
      <SectionTitle level={3}>{t('api.mcp.title')}</SectionTitle>
      <p className={classes['note']}>{t('api.mcp.description')}</p>
      <p className={classes['note']}>{t('api.mcp.personal')}</p>
      <CopyField
        label={t('api.mcp.address')}
        value={address}
      />
      <CopyField
        label={t('api.mcp.command')}
        value={claudeCodeCommand(address, placeholder)}
      />
      <Box className={classes['form']}>
        <span className={classes['note']}>{t('api.mcp.config')}</span>
        <pre className={classes['pre']}>{mcpServersConfig(address, placeholder)}</pre>
      </Box>
      <p className={classes['note']}>{t('api.mcp.docs')}</p>
    </Box>
  )
}
