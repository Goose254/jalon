// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { MarkdownBridge } from './markdown-bridge.js'
import { IssuesModule } from '../issues/issues.module.js'

/** La conversion du Markdown, hors du serveur MCP : l'import de fichiers de l'interface passe par la même. */
@Module({
  imports: [IssuesModule],
  providers: [MarkdownBridge],
  exports: [MarkdownBridge],
})
export class MarkdownBridgeModule {}
