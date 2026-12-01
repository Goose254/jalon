// -- Imports internes --
import { ToolTimeout } from './mcp-errors.js'
import { MCP_TOOL_TIMEOUT_MS } from './mcp.constants.js'

/**
 * Borne la durée d'un appel : passé le délai, l'appelant reçoit `timeout`. Le travail commencé n'est pas interrompu
 * (les services n'ont pas de signal d'annulation) : une écriture peut donc aboutir après la réponse.
 */
export const withTimeout = async <T>(
  work: Promise<T>,
  ms: number = MCP_TOOL_TIMEOUT_MS,
): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const expired = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new ToolTimeout()), ms)
  })
  try {
    return await Promise.race([work, expired])
  } finally {
    clearTimeout(timer)
  }
}
