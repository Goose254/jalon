// -- Imports bibliothèques --
import { isTimeZone, localDateIn, renderRecurrenceTitle } from '@jalon/shared'
import type { RecurrenceAssignee, RecurrenceProblem } from '@jalon/shared'
import { BadRequestException, Injectable } from '@nestjs/common'

// -- Imports internes --
import type { RecurrenceContent, RecurrenceRecord } from './recurrence.types.js'
import { CustomValuesService } from '../fields/custom-values.service.js'
import { LanguageService } from '../i18n/language.service.js'
import { IssueRefsService } from '../issues/issue-refs.service.js'
import type { CreationStep } from '../issues/issue-write.repo.js'
import { IssueService } from '../issues/issue.service.js'
import type { IssueView } from '../issues/issue.types.js'
import { addDays } from '../reports/engine/days.js'
import { IssueTypeRepo } from '../workflow/issue-type.repo.js'

/** Vrai quand la vérification passe, faux quand elle refuse la requête ; toute autre erreur remonte. */
const accepts = async (check: Promise<unknown>): Promise<boolean> => {
  try {
    await check

    return true
  } catch (error) {
    if (error instanceof BadRequestException) {
      return false
    }
    throw error
  }
}

const userIdOf = (assignee: RecurrenceAssignee, leadId: string | null): string | null =>
  assignee.to === 'user' ? assignee.userId : assignee.to === 'lead' ? leadId : null

/** Le ticket d'une récurrence : ce qui empêche de le créer, et sa création par la voie ordinaire. */
@Injectable()
export class RecurrenceTicket {
  constructor(
    private readonly issues: IssueService,
    private readonly refs: IssueRefsService,
    private readonly types: IssueTypeRepo,
    private readonly values: CustomValuesService,
    private readonly languages: LanguageService,
  ) {}

  /** Ce que la récurrence désigne et que le projet n'offre plus ; vide quand elle peut créer son ticket. */
  async problems(
    projectId: string,
    leadId: string | null,
    content: Pick<RecurrenceContent, 'typeId' | 'assignee' | 'schedule'>,
  ): Promise<RecurrenceProblem[]> {
    const problems: RecurrenceProblem[] = []
    const type = await this.types.find(projectId, content.typeId)
    if (type === null) {
      problems.push('type_missing')
    } else if (type.isSubtask) {
      problems.push('type_subtask')
    } else if (!(await accepts(this.values.forCreate(projectId, type.id, undefined)))) {
      problems.push('required_field_missing')
    }
    const userId = userIdOf(content.assignee, leadId)
    const available = userId !== null && (await accepts(this.refs.assignee(projectId, userId)))
    if (content.assignee.to !== 'nobody' && !available) {
      problems.push(content.assignee.to === 'lead' ? 'no_lead' : 'member_unavailable')
    }
    if (!isTimeZone(content.schedule.timeZone)) {
      problems.push('time_zone_invalid')
    }

    return problems
  }

  /** Crée le ticket ; le titre prend la date de `occurrence`, l'échéance part de `now`. `step` s'écrit avec lui. */
  async create(
    recurrence: RecurrenceRecord,
    occurrence: Date,
    now: Date,
    step: CreationStep,
  ): Promise<IssueView> {
    const { timeZone } = recurrence.schedule

    return this.issues.createForRecurrence(
      recurrence.projectId,
      {
        typeId: recurrence.typeId,
        title: renderRecurrenceTitle(
          recurrence.title,
          occurrence,
          timeZone,
          await this.languages.instance(),
        ),
        description: recurrence.description,
        priority: recurrence.priority,
        labels: recurrence.labels,
        assigneeId: userIdOf(recurrence.assignee, recurrence.project.leadId),
        dueDate:
          recurrence.dueDays === null
            ? null
            : addDays(localDateIn(now, timeZone), recurrence.dueDays),
      },
      { kind: 'recurrence', recurrence: { id: recurrence.id, name: recurrence.name } },
      step,
    )
  }
}
