// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate, Route, Routes } from 'react-router'

// -- Imports internes --
import { AppShell } from '@/components/ui/organisms/layouts/AppShell'
import { LazyAccountSecurityPage } from '@/pages/account/LazyAccountScreens'
import { AdminAuditPage } from '@/pages/admin/AdminAuditPage'
import { AdminUsersPage } from '@/pages/admin/AdminUsersPage'
import { AdminGrantsPage } from '@/pages/admin/grants/AdminGrantsPage'
import { AdminGroupsPage } from '@/pages/admin/groups/AdminGroupsPage'
import { AdminProjectsPage } from '@/pages/admin/projects/AdminProjectsPage'
import { AdminRolesPage } from '@/pages/admin/roles/AdminRolesPage'
import { InvitationPage } from '@/pages/auth/InvitationPage'
import { SignInPage } from '@/pages/auth/SignInPage'
import { LazyAdminIntegrationsPage, LazyProjectGitlabTab } from '@/pages/gitlab/LazyGitlabScreens'
import { ProjectPage } from '@/pages/projects/ProjectPage'
import { ProjectsPage } from '@/pages/projects/ProjectsPage'
import { ProjectEpicsTab } from '@/pages/projects/epics/ProjectEpicsTab'
import { ProjectMembersTab } from '@/pages/projects/members/ProjectMembersTab'
import { ProjectOverviewTab } from '@/pages/projects/overview/ProjectOverviewTab'
import { LazyBacklogTab, LazyBoardTab } from '@/pages/projects/planning/LazyPlanningTabs'
import { ProjectRoadmapTab } from '@/pages/projects/roadmap/ProjectRoadmapTab'
import { ProjectSettingsArea } from '@/pages/projects/settings/ProjectSettingsArea'
import { ProjectSettingsIndex } from '@/pages/projects/settings/ProjectSettingsIndex'
import { ProjectSettingsTab } from '@/pages/projects/settings/ProjectSettingsTab'
import { ProjectFieldsTab } from '@/pages/projects/settings/fields/ProjectFieldsTab'
import { ProjectWorkflowTab } from '@/pages/projects/settings/workflow/ProjectWorkflowTab'
import { ProjectTicketsTab } from '@/pages/projects/tickets/ProjectTicketsTab'
import { ShortLinkPage } from '@/pages/projects/tickets/ShortLinkPage'
import { TicketPage } from '@/pages/projects/tickets/view/TicketPage'
import { ProjectVersionsTab } from '@/pages/projects/versions/ProjectVersionsTab'
import { VersionPage } from '@/pages/projects/versions/VersionPage'
import {
  LazyAdminPageOrphansPage,
  LazyAdminSpacesPage,
  LazyProjectDocumentsTab,
  LazySpaceGeneralTab,
  LazySpaceMembersTab,
  LazySpacePage,
  LazySpaceRoute,
  LazySpaceSettingsArea,
  LazySpaceSettingsIndex,
  LazySpacesPage,
} from '@/pages/spaces/LazySpaceScreens'
import { MyTicketsPage } from '@/pages/tickets/MyTicketsPage'
import {
  LEGACY_PROJECT_TABS,
  PROJECT_SETTINGS,
  PROJECT_TABS,
  ROUTES,
  SPACE_SETTINGS,
} from '@/router/constants'
import { RedirectIfSignedIn } from '@/router/guards/RedirectIfSignedIn'
import { RequirePermission } from '@/router/guards/RequirePermission'
import { RequireSession } from '@/router/guards/RequireSession'
import type { AdminRoute } from '@/router/types'

/** Pages d'administration, chacune avec la permission d'instance qui l'ouvre. */
const ADMIN_ROUTES: readonly AdminRoute[] = [
  { path: ROUTES.adminUsers, permission: 'instance.users.manage', element: <AdminUsersPage /> },
  { path: ROUTES.adminAudit, permission: 'instance.audit.read', element: <AdminAuditPage /> },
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
]

export const AppRoutes = (): ReactElement => {
  return (
    <Routes>
      <Route element={<RedirectIfSignedIn />}>
        <Route
          path={ROUTES.signIn}
          element={<SignInPage />}
        />
        <Route
          path={ROUTES.invitation}
          element={<InvitationPage />}
        />
      </Route>
      <Route element={<RequireSession />}>
        <Route element={<AppShell />}>
          <Route
            path={ROUTES.home}
            element={
              <Navigate
                to={ROUTES.projects}
                replace
              />
            }
          />
          <Route
            path={ROUTES.projects}
            element={<ProjectsPage />}
          />
          <Route
            path={ROUTES.myTickets}
            element={<MyTicketsPage />}
          />
          <Route
            path={ROUTES.project}
            element={<ProjectPage />}
          >
            <Route
              index
              element={
                <Navigate
                  to={PROJECT_TABS.tickets}
                  replace
                />
              }
            />
            <Route
              path={PROJECT_TABS.tickets}
              element={<ProjectTicketsTab />}
            />
            <Route
              path={`${PROJECT_TABS.tickets}/:number`}
              element={<TicketPage />}
            />
            <Route
              path={PROJECT_TABS.board}
              element={<LazyBoardTab />}
            />
            <Route
              path={PROJECT_TABS.backlog}
              element={<LazyBacklogTab />}
            />
            <Route
              path={PROJECT_TABS.overview}
              element={<ProjectOverviewTab />}
            />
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
                path={PROJECT_SETTINGS.gitlab}
                element={<LazyProjectGitlabTab />}
              />
            </Route>
            {Object.entries(LEGACY_PROJECT_TABS).map(
              ([legacy, section]: [string, string]): ReactElement => (
                <Route
                  key={legacy}
                  path={legacy}
                  element={
                    <Navigate
                      to={`../${PROJECT_TABS.settings}/${section}`}
                      replace
                    />
                  }
                />
              ),
            )}
            <Route
              path={PROJECT_TABS.versions}
              element={<ProjectVersionsTab />}
            />
            <Route
              path={`${PROJECT_TABS.versions}/:versionId`}
              element={<VersionPage />}
            />
            <Route
              path={PROJECT_TABS.epics}
              element={<ProjectEpicsTab />}
            />
            <Route
              path={PROJECT_TABS.roadmap}
              element={<ProjectRoadmapTab />}
            />
            <Route
              path={PROJECT_TABS.documents}
              element={<LazyProjectDocumentsTab />}
            />
            <Route
              path={`${PROJECT_TABS.documents}/:pageId`}
              element={<LazyProjectDocumentsTab />}
            />
          </Route>
          <Route
            path={ROUTES.spaces}
            element={<LazySpacesPage />}
          />
          <Route
            path={ROUTES.space}
            element={<LazySpacePage />}
          >
            <Route
              index
              element={<LazySpaceRoute />}
            />
            <Route
              path="pages/:pageId"
              element={<LazySpaceRoute />}
            />
            <Route
              path="parametres"
              element={<LazySpaceSettingsArea />}
            >
              <Route
                index
                element={<LazySpaceSettingsIndex />}
              />
              <Route
                path={SPACE_SETTINGS.general}
                element={<LazySpaceGeneralTab />}
              />
              <Route
                path={SPACE_SETTINGS.members}
                element={<LazySpaceMembersTab />}
              />
            </Route>
          </Route>
          <Route
            path={ROUTES.ticketShort}
            element={<ShortLinkPage />}
          />
          <Route
            path={ROUTES.accountSecurity}
            element={<LazyAccountSecurityPage />}
          />
          {ADMIN_ROUTES.map(({ path, permission, element }: AdminRoute): ReactElement => (
            <Route
              key={path}
              element={<RequirePermission permission={permission} />}
            >
              <Route
                path={path}
                element={element}
              />
            </Route>
          ))}
        </Route>
      </Route>
      <Route
        path="*"
        element={
          <Navigate
            to={ROUTES.home}
            replace
          />
        }
      />
    </Routes>
  )
}
