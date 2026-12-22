# Recurring tickets

A project can create tickets by itself at regular dates: a backup to check every Monday, a report on the last day of
the month. They are set in Paramètres > "Tickets récurrents" by whoever holds the permission
`project.recurrence.manage` (project administrators by default). A project keeps up to 30 recurrences.

## What a recurrence is made of

### The ticket

- issue type (not a sub-task type), title, description, priority and labels;
- assignee: a member, the project lead, or nobody;
- an optional due date, N days (0 to 365) after the creation.

"Partir d'un modèle" copies the content of a ticket template into the form once; a later change to the template does
not follow.

The title accepts these variables, replaced by the date of the occurrence in the time zone of the recurrence and in
the language of the instance. Anything else in braces stays as typed.

| Variable                | Gives                         | Example      |
| ----------------------- | ----------------------------- | ------------ |
| `{date}`                | The date, day first           | `28/12/2026` |
| `{semaine}` or `{week}` | The ISO week number           | `53`         |
| `{mois}` or `{month}`   | The month, in full            | `décembre`   |
| `{annee}` or `{year}`   | The calendar year of the date | `2026`       |

### The schedule

- by day: every N days (1 to 365), or every N working days, Monday to Friday; public holidays are not known;
- by week: every N weeks (1 to 52) on the chosen days, counted in ISO weeks from the week of the start date;
- by month: every N months (1 to 24) on a day from 1 to 31, or on the last day. In a month too short for the chosen
  day, the ticket is created on its last day.

Each schedule has a whole hour, a time zone (the instance one by default), a start date, and an end: never, on a date,
or after N occurrences (1 to 1,000). The form shows the sentence of the schedule and its next three dates as it is
edited, computed by the same code as the server.

The hour is local to the time zone, so it stays the same all year. An hour that does not exist on the day clocks go
forward runs at the first moment after it; an hour that happens twice when they go back runs once, the first time.

### Waiting for the previous one

"Ne pas créer tant que le précédent n'est pas terminé" skips an occurrence while the last ticket created on schedule is
not in a status of the category "Terminé". The skip is logged. A deleted ticket no longer holds anything back.

## What happens at the time

The maintenance job `recurrence.run` looks for due recurrences every minute, so a ticket appears within about a minute
of its time. It is created by the same code as a ticket typed by hand: first status of the workflow, number, history,
webhook event, automation rules.

- **Once.** The ticket, the log entry and the next date are saved in a single transaction, and an occurrence can only be
  logged once. A crash or a second process never creates it twice.
- **After downtime.** Only the latest missed occurrence creates a ticket. The others are logged as "Manqué", and the
  schedule resumes. A project taken out of the archive is treated the same way.
- **No author.** The history shows "Récurrence : <name>". The reporter is empty, and webhooks receive `actor: null` (see
  [`webhooks.md`](webhooks.md)).
- **Notifications.** The assignee is told, according to their preferences. Nobody else is.
- **Automation.** Rules triggered by "Un ticket est créé" run on the ticket (see [`automation.md`](automation.md)). Rules
  cannot create tickets and a recurrence reacts to nothing, so there is no loop.
- **Archived.** Nothing is created in an archived project.

"Créer maintenant" creates one ticket at once without moving the schedule, even when the recurrence is off or waiting
for the previous ticket. It is limited to 20 per hour and per project.

Turning a recurrence off and on again starts from the next date; what passed in between is neither created nor logged.

## When something is missing

A recurrence shows "À corriger" when it can no longer create a correct ticket: the type is gone or now has a required
custom field, the person has left the project, is deactivated or can no longer be assigned, the project has no lead that
can be assigned, or the time zone is unknown. Each occurrence is then logged as "Échec" with the reason, and no ticket is
created. After 5 failures in a row the recurrence is paused and says so; correct it, then turn it back on.

An unexpected error is tried again every minute for an hour before the occurrence counts as a failure.

## Log

"Journal" lists the last 50 occurrences: date, outcome ("Créé", "Sauté", "Manqué", "Échec"), reason and ticket. The
maintenance job `recurrence.prune-runs` removes older entries. The audit log records every creation, change, deletion,
switch, creation on demand and automatic pause.

## Limits of this version

A recurrence sets no epic, parent, version, sprint nor custom field. Its future dates do not appear in the calendar.
Recurrences are managed through `/api/projects/:projectId/recurrences`, used by the web interface; they are not part of
the public API `/api/v1` nor of the MCP server.
