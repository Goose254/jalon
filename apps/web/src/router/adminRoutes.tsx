// -- Imports internes --
import { AdminAuditPage } from '@/pages/admin/AdminAuditPage'
import { AdminUsersPage } from '@/pages/admin/AdminUsersPage'
import { AdminGrantsPage } from '@/pages/admin/grants/AdminGrantsPage'
import { AdminGroupsPage } from '@/pages/admin/groups/AdminGroupsPage'
import { AdminGuestsPage } from '@/pages/admin/guests/AdminGuestsPage'
import { AdminProjectsPage } from '@/pages/admin/projects/AdminProjectsPage'
import { AdminRolesPage } from '@/pages/admin/roles/AdminRolesPage'
import { LazyAdminSettingsPage } from '@/pages/admin/settings/LazySettingsScreens'
import { LazyAdminIntegrationsPage } from '@/pages/gitlab/LazyGitlabScreens'
import {
  LazyAdminServiceAccountsPage,
  LazyServiceAccountDetailPage,
} from '@/pages/integrations/LazyIntegrationScreens'
import { LazyAdminPageOrphansPage, LazyAdminSpacesPage } from '@/pages/spaces/LazySpaceScreens'
import { ROUTES } from '@/router/constants'
import type { AdminRoute } from '@/router/types'

/** Pages d'administration, chacune avec la permission d'instance qui l'ouvre. */
export const ADMIN_ROUTES: readonly AdminRoute[] = [
  { path: ROUTES.adminUsers, permission: 'instance.users.manage', element: <AdminUsersPage /> },
  { path: ROUTES.adminAudit, permission: 'instance.audit.read', element: <AdminAuditPage /> },
  { path: ROUTES.adminGuests, permission: 'instance.users.manage', element: <AdminGuestsPage /> },
  { path: ROUTES.adminRoles, permission: 'instance.roles.manage', element: <AdminRolesPage /> },
  {
    path: ROUTES.adminGroups,
    permission: 'instance.groups.manage',
    element: <AdminGroupsPage />,
  },
  { path: ROUTES.adminGrants, permission: 'instance.roles.manage', element: <AdminGrantsPage /> },
  {
    path: ROUTES.adminProjects,
    permission: 'instance.projects.administer',
    element: <AdminProjectsPage />,
  },
  {
    path: ROUTES.adminSpaces,
    permission: 'instance.projects.administer',
    element: <LazyAdminSpacesPage />,
  },
  {
    path: ROUTES.adminPageOrphans,
    permission: 'instance.projects.administer',
    element: <LazyAdminPageOrphansPage />,
  },
  {
    path: ROUTES.adminIntegrations,
    permission: 'instance.integrations.manage',
    element: <LazyAdminIntegrationsPage />,
  },
  {
    path: ROUTES.adminServiceAccounts,
    permission: 'instance.service_accounts.manage',
    element: <LazyAdminServiceAccountsPage />,
  },
  {
    path: ROUTES.adminServiceAccount,
    permission: 'instance.service_accounts.manage',
    element: <LazyServiceAccountDetailPage />,
  },
  {
    path: ROUTES.adminSettings,
    permission: 'instance.settings.manage',
    element: <LazyAdminSettingsPage />,
  },
]
