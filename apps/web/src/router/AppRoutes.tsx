// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { Navigate, Route, Routes } from 'react-router'

// -- Imports internes --
import { LazyConsentPage } from '@/pages/assistants/LazyAssistantScreens'
import { InvitationPage } from '@/pages/auth/InvitationPage'
import { SignInPage } from '@/pages/auth/SignInPage'
import { SpaceGuestsTab } from '@/pages/guests/SpaceGuestsTab'
import { LazyHomePage } from '@/pages/home/LazyHomePage'
import { ProjectPage } from '@/pages/projects/ProjectPage'
import { ProjectsPage } from '@/pages/projects/ProjectsPage'
import { ProjectEpicsTab } from '@/pages/projects/epics/ProjectEpicsTab'
import { ProjectOverviewTab } from '@/pages/projects/overview/ProjectOverviewTab'
import {
  LazyBacklogTab,
  LazyBoardTab,
  LazyCalendarTab,
} from '@/pages/projects/planning/LazyPlanningTabs'
import { ProjectEntry } from '@/pages/projects/project/ProjectEntry'
import { LazyReportsTab } from '@/pages/projects/reports/LazyReportsTab'
import { ProjectRoadmapTab } from '@/pages/projects/roadmap/ProjectRoadmapTab'
import { ProjectTicketsTab } from '@/pages/projects/tickets/ProjectTicketsTab'
import { ShortLinkPage } from '@/pages/projects/tickets/ShortLinkPage'
import { TicketPage } from '@/pages/projects/tickets/view/TicketPage'
import { ProjectVersionsTab } from '@/pages/projects/versions/ProjectVersionsTab'
import { VersionPage } from '@/pages/projects/versions/VersionPage'
import { LazySetupPage } from '@/pages/setup/LazySetupScreens'
import { DocumentsShell } from '@/pages/spaces/DocumentsShell'
import {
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
import { ACCOUNT_ROUTE } from '@/router/accountRoutes'
import { ADMIN_ROUTES } from '@/router/adminRoutes'
import { LEGACY_PROJECT_TABS, PROJECT_TABS, ROUTES, SPACE_SETTINGS } from '@/router/constants'
import { HomeRedirect } from '@/router/guards/HomeRedirect'
import { RedirectIfSignedIn } from '@/router/guards/RedirectIfSignedIn'
import { RequireInstance } from '@/router/guards/RequireInstance'
import { RequirePermission } from '@/router/guards/RequirePermission'
import { RequireSession } from '@/router/guards/RequireSession'
import { GUEST_ROUTE } from '@/router/guestRoutes'
import { PROJECT_SETTINGS_ROUTE } from '@/router/projectSettingsRoutes'
import type { AdminRoute } from '@/router/types'

export const AppRoutes = (): ReactElement => {
  return (
    <Routes>
      {GUEST_ROUTE}
      <Route element={<RequireInstance />}>
        <Route
          path={ROUTES.setup}
          element={<LazySetupPage />}
        />
        <Route
          path={ROUTES.assistantConsent}
          element={<LazyConsentPage />}
        />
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
          <Route element={<DocumentsShell />}>
            <Route
              path={ROUTES.home}
              element={<HomeRedirect />}
            />
            <Route
              path={ROUTES.dashboard}
              element={<LazyHomePage />}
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
                element={<ProjectEntry />}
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
                path={PROJECT_TABS.reports}
                element={<LazyReportsTab />}
              />
              {PROJECT_SETTINGS_ROUTE}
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
                path={PROJECT_TABS.calendar}
                element={<LazyCalendarTab />}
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
                <Route
                  path={SPACE_SETTINGS.guests}
                  element={<SpaceGuestsTab />}
                />
              </Route>
            </Route>
            <Route
              path={ROUTES.ticketShort}
              element={<ShortLinkPage />}
            />
            {ACCOUNT_ROUTE}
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
      </Route>
    </Routes>
  )
}
