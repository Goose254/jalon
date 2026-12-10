// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { AutomationCoreModule } from './automation-core.module.js'
import { AutomationListener } from './automation-listener.service.js'
import { AutomationRuleService } from './automation-rule.service.js'
import { AutomationRulesController } from './automation-rules.controller.js'
import { IssuesModule } from '../issues/issues.module.js'

/** Les règles d'automatisation dans l'API : leurs routes et l'écouteur de l'outbox qui les fait tourner. */
@Module({
  imports: [AutomationCoreModule, IssuesModule],
  providers: [AutomationRuleService, AutomationListener],
  controllers: [AutomationRulesController],
})
export class AutomationModule {}
