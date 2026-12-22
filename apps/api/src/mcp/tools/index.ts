// -- Imports internes --
import { discoveryTools } from './discovery.tools.js'
import { pageReadTools } from './page-read.tools.js'
import { pageWriteTools } from './page-write.tools.js'
import { peopleTools } from './people.tools.js'
import { templateTools } from './template.tools.js'
import { ticketBulkTools } from './ticket-bulk.tool.js'
import { ticketReadTools } from './ticket-read.tools.js'
import { ticketWriteTools } from './ticket-write.tools.js'
import { timeTools } from './time.tools.js'
import type { McpTool } from '../tool.types.js'

/** Tous les outils, dans un ordre fixe : discovery, tickets, documents. La liste est la même pour chaque appelant. */
export const MCP_TOOLS: readonly McpTool[] = [
  ...discoveryTools,
  ...peopleTools,
  ...ticketReadTools,
  ...ticketWriteTools,
  ...ticketBulkTools,
  ...templateTools,
  ...timeTools,
  ...pageReadTools,
  ...pageWriteTools,
]
