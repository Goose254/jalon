// -- Imports bibliothèques --
import { Module } from '@nestjs/common'

// -- Imports internes --
import { AutomationActions } from './automation-actions.service.js'
import { AutomationEngine } from './automation-engine.service.js'
import { AutomationExecutionRepo } from './automation-execution.repo.js'
import { AutomationRuleRepo } from './automation-rule.repo.js'
import { AutomationScheduleRepo } from './automation-schedule.repo.js'
import { AutomationSchedule } from './automation-schedule.service.js'
import { CommentRepo } from '../comments/comment.repo.js'
import { IssuesModule } from '../issues/issues.module.js'
import { NotificationsModule } from '../notifications/notifications.module.js'

/**
 * L'exécution des règles, sans écouteur ni route : la maintenance l'importe pour les déclencheurs planifiés, y compris
 * dans un processus de commande, où aucun écouteur de l'outbox ne doit s'enregistrer.
 */
@Module({
  imports: [IssuesModule, NotificationsModule],
  providers: [
    AutomationRuleRepo,
    AutomationExecutionRepo,
    AutomationScheduleRepo,
    AutomationActions,
    AutomationEngine,
    AutomationSchedule,
    CommentRepo,
  ],
  exports: [AutomationRuleRepo, AutomationExecutionRepo, AutomationEngine, AutomationSchedule],
})
export class AutomationCoreModule {}
