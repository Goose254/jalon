/** Chemin du serveur MCP, sous l'adresse de l'instance. */
export const MCP_PATH: string = '/api/mcp'

/** Nom sous lequel le serveur est déclaré dans les clients. */
const SERVER_NAME: string = 'jalon'

/** La commande qui déclare le serveur dans Claude Code, avec un jeton fictif. */
export const claudeCodeCommand = (address: string, placeholder: string): string =>
  `claude mcp add --transport http ${SERVER_NAME} ${address} --header "Authorization: Bearer ${placeholder}"`

/** Le fichier de configuration `mcpServers` que lisent plusieurs clients, avec un jeton fictif. */
export const mcpServersConfig = (address: string, placeholder: string): string =>
  JSON.stringify(
    {
      mcpServers: {
        [SERVER_NAME]: {
          type: 'http',
          url: address,
          headers: { Authorization: `Bearer ${placeholder}` },
        },
      },
    },
    null,
    2,
  )
