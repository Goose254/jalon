# Calendar

Jalon shows tickets on a calendar in two places:

- **In a project**: Planification > "Calendrier". The project's tickets on their due date, its sprints as bands across their days, and its versions as markers on their release date.
- **For each person**: "Mes tickets" > "Calendrier" (the "Liste" / "Calendrier" switch above the list). The tickets assigned to you in every project you can read, each with its project key.

## Reading the calendar

- **Month** and **week** views ("Mois", "Semaine"). Weeks start on Monday and carry their ISO week number; a month shows four to six rows, with the days of the neighbouring months muted. "Aujourd'hui" goes back to the current period, the arrows to the previous and next one.
- The shown period lives in the address, so it can be linked and survives a reload: `?mois=2026-12` or `?semaine=2026-W50`. "Afficher les périodes" adds `periodes=1`.
- A day lists its tickets: key, title (shortened when space runs out), type icon, a status dot, the colour edge of the ticket's epic, done tickets struck through. A month day shows three tickets, then "+ n autres", which opens the full day. An unresolved ticket whose due date has passed is marked "en retard" with a warning icon, not by colour alone.
- A ticket that has a start date shows on its due date. In the month view, "Afficher les périodes" draws such tickets as bars across their days instead.
- Every ticket is an ordinary link: a click opens it, a middle click opens a new tab.
- The grid is a keyboard grid: arrows move by day and week, Home and End go to the start and end of the week, Page Up and Page Down change month (week in the week view). Each day is announced with its full date and its number of tickets.
- On a phone the month becomes a compact grid with a count per day; tapping a day lists it underneath.

## Filters

The project calendar filters by assignee ("Responsable", with "Moi" and "Non assigné"), type, epic and "Masquer les terminés" (on by default). They use the same address parameters as the ticket list (`assignee`, `type`, `parent`, `category`), so "Voir dans la liste" opens the list with the same filters. The personal calendar has "Masquer les terminés" only.

"Sans échéance", beside the grid, lists up to 50 unresolved tickets without a due date (with their total) and links to the filtered list. It can be folded.

A period holds at most 500 tickets. Beyond that the calendar says "Affichage limité" with the number shown and the total; narrowing the filters shows the rest.

## Changing a due date

A ticket you may edit can be moved to another day:

- with the mouse, by dragging it onto a day (a ticket from "Sans échéance" too);
- with the keyboard or on a touch screen, with its "Changer l'échéance" button, which asks for a date.

The calendar moves the ticket at once and sends the ordinary ticket update (`PATCH /api/projects/{projectId}/issues/{number}` with `dueDate` and the version that was read), so the history, notifications, automation rules and webhooks behave as for any other edit. When the server refuses (no permission, or someone else changed the ticket in the meantime) the ticket goes back to its day and the reason is written above the grid. Whether a ticket can be moved comes from the server; a person who only reads the project sees no drag handle and no button. Dragging is not offered on touch screens: the button does the same.

## Dates and time zones

Start and due dates are calendar dates, without a time: a ticket due on 10 December shows on 10 December for everyone, whatever their time zone. Only "today" (the highlighted day and what counts as overdue) follows the person's time zone, from their preferences, or the instance's when they have none.

## Exporting (.ics)

"Exporter (.ics)" downloads the shown period, with its filters, as an iCalendar file to import into a calendar application:

- one all-day event per ticket on its due date (title `KEY title`, description `KEY - status`, a link back to the ticket), and for a project one event per sprint across its days and one per version on its release date;
- stable identifiers (`issue-<id>@<host>`), so importing the same period twice updates the events instead of duplicating them;
- text escaped and lines folded as RFC 5545 requires.

The route is `GET /api/projects/{projectId}/calendar/export?from=YYYY-MM-DD&to=YYYY-MM-DD` (or `GET /api/me/calendar/export` for the personal calendar), with the session cookie, and the same permission as the calendar. An export beyond 500 tickets is refused (`409`, `reason: "export_too_large"`). Each export is recorded in the audit log (`issue.export`, format `ics`, period, filters and number of tickets).

The file is a one-off copy. **Live subscription from a calendar application is not available**: there is no feed address and no address that works without a session.

## API

The calendar reads `GET /api/projects/{projectId}/calendar?from&to` (permission `project.read`) and `GET /api/me/calendar?from&to` (any signed-in person, limited to the projects they can read). Both take a range of at most 62 days, both ends included, and leave archived tickets out. These routes serve the web application; they are not part of the public API `/api/v1`.
