/** Durée maximale d'un appel d'outil, en millisecondes ; passé ce délai, l'appel répond `timeout`. */
export const MCP_TOOL_TIMEOUT_MS = 25_000

/** Caractères de Markdown rendus au plus par appel de lecture d'une page ou d'un ticket ; le reste se lit par `offset`. */
export const MCP_MARKDOWN_CHARS = 30_000

/** Taille maximale, en caractères, de la réponse JSON d'un appel d'outil. */
export const MCP_RESPONSE_MAX_CHARS = 400_000

/** Éléments d'une liste par défaut pour un outil (l'API en rend 50) ; le plafond reste celui de l'API. */
export const MCP_LIST_DEFAULT = 20

/** Profondeur et nombre d'entrées de l'arbre des pages rendu par `jalon_get_page_tree`. */
export const MCP_TREE_MAX_DEPTH = 6
export const MCP_TREE_MAX_ENTRIES = 300

/** Éléments au plus dans un champ de saisie de type liste (étiquettes, clés, etc.), au-delà de ce que l'API borne déjà. */
export const MCP_MAX_ARGUMENT_ELEMENTS = 2_000

/** Motif d'un refus par un outil quand le délai est dépassé : l'écriture a pu aboutir, à relire avant de recommencer. */
export const MCP_TIMEOUT_REASON = 'timeout'

/** Tickets au plus par appel de `jalon_bulk_update_tickets` : l'action en lot en accepte plus, l'appel doit tenir dans son délai. */
export const MCP_BULK_MAX = 50
