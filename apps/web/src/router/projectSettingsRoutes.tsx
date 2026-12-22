// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Route } from 'react-router'

// -- Imports internes --
import { LazyProjectGitlabTab } from '@/pages/gitlab/LazyGitlabScreens'
import { ProjectGuestsTab } from '@/pages/guests/ProjectGuestsTab'
import { LazyProjectWebhooksTab } from '@/pages/integrations/LazyIntegrationScreens'
import { ProjectMembersTab } from '@/pages/projects/members/ProjectMembersTab'
import { ProjectSettingsArea } from '@/pages/projects/settings/ProjectSettingsArea'
import { ProjectSettingsIndex } from '@/pages/projects/settings/ProjectSettingsIndex'
import { ProjectSettingsTab } from '@/pages/projects/settings/ProjectSettingsTab'
import { ProjectAutomationTab } from '@/pages/projects/settings/automation/ProjectAutomationTab'
import { ProjectFieldsTab } from '@/pages/projects/settings/fields/ProjectFieldsTab'
import { ProjectMailTab } from '@/pages/projects/settings/mail/ProjectMailTab'
import { ProjectRecurrencesTab } from '@/pages/projects/settings/recurrences/ProjectRecurrencesTab'
import { ProjectTemplatesTab } from '@/pages/projects/settings/templates/ProjectTemplatesTab'
import { ProjectWorkflowTab } from '@/pages/projects/settings/workflow/ProjectWorkflowTab'
import { PROJECT_SETTINGS, PROJECT_TABS } from '@/router/constants'

/** La zone « Paramètres » d'un projet et ses sections, sous la page du projet. */
export const PROJECT_SETTINGS_ROUTE: ReactElement = (
  <Route
    path={PROJECT_TABS.settings}
    element={<ProjectSettingsArea />}
  >
    <Route
      index
      element={<ProjectSettingsIndex />}
    />
    <Route
      path={PROJECT_SETTINGS.general}
      element={<ProjectSettingsTab />}
    />
    <Route
      path={PROJECT_SETTINGS.members}
      element={<ProjectMembersTab />}
    />
    <Route
      path={PROJECT_SETTINGS.workflow}
      element={<ProjectWorkflowTab />}
    />
    <Route
      path={PROJECT_SETTINGS.fields}
      element={<ProjectFieldsTab />}
    />
    <Route
      path={PROJECT_SETTINGS.templates}
      element={<ProjectTemplatesTab />}
    />
    <Route
      path={PROJECT_SETTINGS.automation}
      element={<ProjectAutomationTab />}
    />
    <Route
      path={PROJECT_SETTINGS.recurrences}
      element={<ProjectRecurrencesTab />}
    />
    <Route
      path={PROJECT_SETTINGS.mail}
      element={<ProjectMailTab />}
    />
    <Route
      path={PROJECT_SETTINGS.gitlab}
      element={<LazyProjectGitlabTab />}
    />
    <Route
      path={PROJECT_SETTINGS.webhooks}
      element={<LazyProjectWebhooksTab />}
    />
    <Route
      path={PROJECT_SETTINGS.guests}
      element={<ProjectGuestsTab />}
    />
  </Route>
)
