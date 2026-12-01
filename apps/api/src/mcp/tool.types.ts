// -- Imports bibliothèques --
import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js'
import type { z } from 'zod'

// -- Imports internes --
import type { McpKit } from './mcp-kit.js'
import type { Principal } from '../security/principal.js'

/** Ce qu'un outil sait de l'appel : l'identité du jeton, les services, et le repère qui borde le contenu écrit par des tiers. */
export type ToolContext = {
  principal: Principal
  kit: McpKit
  /** Aléa propre à l'appel : un contenu écrit par un tiers ne peut pas forger la marque qui le ferme. */
  nonce: string
}

/** Le résultat d'un outil : un texte lisible et la donnée structurée. */
export type ToolOutput = { text: string; data: Record<string, unknown> }

export type McpTool<S extends z.ZodObject = z.ZodObject> = {
  /** Nom stable, en minuscules avec des tirets bas, préfixé `jalon_`. */
  name: string
  title: string
  description: string
  input: S
  annotations: ToolAnnotations
  run: (context: ToolContext, args: z.infer<S>) => Promise<ToolOutput>
}

/** Fabrique d'outils typée : garde le type de la saisie de chaque outil tout en les rangeant dans une même liste. */
export const defineTool = <S extends z.ZodObject>(tool: McpTool<S>): McpTool =>
  tool as unknown as McpTool
