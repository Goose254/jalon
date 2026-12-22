// -- Imports internes --
import type { SettingsSection } from '@/pages/projects/settings/settings.types'
import { PROJECT_SETTINGS } from '@/router/constants'

/**
 * Sections de la zone des paramètres, dans l'ordre de la navigation. Une section sans permission est lisible
 * par tout membre du projet ; ajouter une section tient en une ligne ici et une route.
 */
export const SETTINGS_SECTIONS: readonly SettingsSection[] = [
  {
    value: PROJECT_SETTINGS.general,
    labelKey: 'settingsNav.general',
    permission: 'project.settings.manage',
  },
  { value: PROJECT_SETTINGS.members, labelKey: 'settingsNav.members' },
  {
    value: PROJECT_SETTINGS.workflow,
    labelKey: 'settingsNav.workflow',
    permission: 'project.workflow.manage',
  },
  {
    value: PROJECT_SETTINGS.fields,
    labelKey: 'settingsNav.fields',
    permission: 'project.fields.manage',
  },
  {
    value: PROJECT_SETTINGS.templates,
    labelKey: 'settingsNav.templates',
    permission: 'project.templates.manage',
  },
  {
    value: PROJECT_SETTINGS.automation,
    labelKey: 'settingsNav.automation',
    permission: 'project.automation.manage',
  },
  {
    value: PROJECT_SETTINGS.recurrences,
    labelKey: 'settingsNav.recurrences',
    permission: 'project.recurrence.manage',
  },
  {
    value: PROJECT_SETTINGS.mail,
    labelKey: 'settingsNav.mail',
    permission: 'project.mail.manage',
  },
  {
    value: PROJECT_SETTINGS.gitlab,
    labelKey: 'settingsNav.gitlab',
    anyPermission: ['project.settings.manage', 'project.workflow.manage'],
  },
  {
    value: PROJECT_SETTINGS.webhooks,
    labelKey: 'settingsNav.webhooks',
    permission: 'project.webhooks.manage',
  },
  {
    value: PROJECT_SETTINGS.guests,
    labelKey: 'settingsNav.guests',
    permission: 'project.guests.manage',
    guestsOnly: true,
  },
]
