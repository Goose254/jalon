// -- Imports bibliothèques --
import type { GitlabAutomationTrigger, IssueStatusCategory } from '@jalon/shared'

export type AutomationRecord = {
  id: string
  projectId: string
  linkId: string
  linkPath: string
  trigger: GitlabAutomationTrigger
  targetBranchPattern: string | null
  targetStatus: { id: string; name: string; category: IssueStatusCategory }
  fromDone: boolean
  enabled: boolean
  createdAt: Date
}

export type AutomationView = {
  id: string
  link: { id: string; repository: string }
  trigger: GitlabAutomationTrigger
  targetBranchPattern: string | null
  targetStatus: { id: string; name: string; category: IssueStatusCategory }
  fromDone: boolean
  enabled: boolean
  createdAt: Date
}

export type NewAutomation = {
  projectId: string
  linkId: string
  trigger: GitlabAutomationTrigger
  targetBranchPattern: string | null
  targetStatusId: string
  fromDone: boolean
  enabled: boolean
}

export type AutomationPatch = Partial<Omit<NewAutomation, 'projectId' | 'linkId'>>
