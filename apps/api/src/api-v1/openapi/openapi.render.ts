// -- Imports internes --
import { V1_CONTROLLERS } from '../api-v1.controllers.js'
import { buildOpenApi } from './openapi.builder.js'
import { API_VERSION } from './openapi.version.js'

/**
 * Le texte de `docs/api/openapi.json` : la description de l'API publique, mise en forme comme le reste du dépôt
 * (Prettier est un outil de développement, il n'est chargé qu'ici, à l'appel).
 */
export const renderOpenApi = async (): Promise<string> => {
  const { format } = await import('prettier')
  const text = JSON.stringify(buildOpenApi(V1_CONTROLLERS, API_VERSION), null, 2)

  return format(text, { parser: 'json', printWidth: 100 })
}
