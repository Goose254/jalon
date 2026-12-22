# Time tracking

A project can record the time spent on its tickets: an estimate per ticket, work logs per person and day, and a "Temps" report. It is off by default and changes nothing until it is turned on.

## Turning it on

Paramètres > Général > **"Suivi du temps"**, for whoever may change the general settings of the project (`project.settings.manage`).

Turning it off hides everything again: the ticket rows, the "Temps" tab, the report and the time lines of the history. Nothing is deleted; turning it back on shows the same figures. While it is off, every time route answers `409` with `reason: "time_tracking_disabled"`, as the sprint routes do when sprints are off.

## Permissions and privacy

Three project permissions, granted by the system roles as follows:

| Permission            | What it allows                                                                                 | System roles                     |
| --------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------- |
| `issue.time.log`      | Log time on a ticket one can read; edit and delete one's own entries                           | Member, Lead, Admin (not Viewer) |
| `issue.time.manage`   | Edit and delete anyone's entries, change entries older than 90 days, set the estimate anywhere | Lead, Admin                      |
| `project.time.report` | See who logged what: other people's entries, the per-person report, the CSV export             | Lead, Admin                      |

Without `issue.time.manage`, setting the estimate follows the right to edit the ticket (`issue.edit.any`, or `issue.edit.own` where it applies).

**Privacy rule.** Anyone who can read a ticket sees its totals: estimate, time logged, remaining. The list of entries shows only the caller's own entries unless they hold `project.time.report`; the report then counts only their own time, and says so ("Vous voyez uniquement votre propre temps"). The server applies this filter in the data access layer, not the interface.

**History.** An estimate change is recorded with its old and new value. Logging, editing or deleting an entry is recorded as the gesture alone ("a saisi du temps", "a modifié une saisie de temps", "a supprimé une saisie de temps"), never with the duration or the note. The author is shown to the author and to holders of `project.time.report`; everyone else reads an unsigned line ("Du temps a été saisi."). These lines do not appear among the changes on watched tickets of the home page.

Changing someone else's entry with `issue.time.manage` is recorded in the audit log (`time.update`, `time.delete`).

Service accounts cannot log time in this version, and time tracking is not part of the public API `/api/v1`; the [MCP server](mcp.md) reads the time of a ticket and lets a person's assistant add entries. No webhook event and no notification are sent for time; automation rules do not see it.

## On a ticket

When the project tracks time, the side column of a ticket shows:

- **"Temps estimé"**, edited in place ("Modifier"); an empty field removes the estimate.
- **"Temps passé"**: time logged against the estimate with a small bar, and the remainder ("Reste 1 h 30") or the overrun ("Dépassement de 30 min") written out, so the colour is never the only signal. A ticket with sub-tasks adds a line with the totals including its sub-tasks ("Avec les sous-tâches : ...").
- **"Saisir du temps"** opens a form: duration, date (today by default) and an optional note.

The **"Temps"** tab lists the visible entries, newest day first, with "Modifier" and "Supprimer" (after confirmation) on the entries the person may change.

### Durations

Durations are typed as text. Accepted:

| Typed                                | Read as                           |
| ------------------------------------ | --------------------------------- |
| `1h30`, `1h 30`, `1h 30m`, `1h30min` | 1 h 30                            |
| `1,5h`, `1.5h`                       | 1 h 30                            |
| `2h`                                 | 2 h                               |
| `90m`, `90min`, `90`                 | 1 h 30 (a bare number is minutes) |

There is no day unit: `2j` or `1d` is refused, type hours instead. Durations are shown as `45 min`, `2 h` or `1 h 05`.

## With an assistant or an agent

The [MCP server](mcp.md) has two tools, under the permissions, the privacy rule and the limits of this page.

- `jalon_get_ticket_time` (`ticket`): estimate, logged and remaining minutes of the ticket, its sub-tasks and both together, and the entries the caller may see (`scope` is `own` or `all`). It needs `project.read`.
- `jalon_log_time` (`ticket`, `minutes`, optional `workedOn`, `note` and `idempotencyKey`): one entry in the name of the person who approved the connection, for today in their time zone without `workedOn`. It needs `issue.time.log` and a person's connection.

A person's read-and-write connection carries `issue.time.log`. A service account reads the time of a ticket but cannot log any: `jalon_log_time` answers `403` to a service account token, whatever its role. Editing or deleting an entry, the estimate and the report are not offered.

## Limits

- One entry is between 1 minute and 24 hours; an estimate is at most 999 hours.
- A note is plain text, 500 characters at most.
- The date worked cannot be later than today in the person's time zone (their preference, otherwise the instance's).
- Entries older than 90 days can be changed or deleted only with `issue.time.manage`.
- Archived tickets accept no new time and no change.
- Deleting a ticket deletes its entries. A person removed from the project keeps their past entries, shown under their name; an account that no longer exists shows as "Compte supprimé".

## Report

Rapports > **"Temps"**, when the project tracks time. A period ("Cette semaine", "Semaine dernière", "Ce mois", "Mois dernier", or "Personnalisé" with two dates, 366 days at most, weeks starting on Monday) and a grouping: **"Personne"**, **"Ticket"**, **"Epic"** or **"Semaine"**. The table shows the time per row with a bar relative to the largest row; by ticket or by epic it also shows the estimate and, when exceeded, the overrun in words. An epic row counts the epic, its children and their sub-tasks; time on tickets outside any epic is grouped under "Sans epic".

The route is `GET /api/projects/{projectId}/reports/time?from=YYYY-MM-DD&to=YYYY-MM-DD&group=person|ticket|epic|week` (session cookie). It reads anyone's time with `project.time.report`, otherwise only the caller's (`scope: "own"` in the answer).

## CSV export

"Exporter en CSV" on the report, for holders of `project.time.report` only: `GET /api/projects/{projectId}/reports/time/export?from=...&to=...`. One row per entry of the period, in the format of the [ticket export](ticket-export.md): UTF-8 with a byte order mark, comma separated, `CRLF` line ends, and a text starting with `=`, `+`, `-`, `@`, a tab or a carriage return written with a leading apostrophe.

Columns: `date`, `person`, `key`, `title`, `epic`, `minutes`, `hours` (two decimals), `note`.

At most 50 000 rows: beyond that the answer is `409` with `reason: "export_too_large"`. Each export is recorded in the audit log (`time.export`, with the period and the number of rows). The file name is `<PROJECT>-temps-<from>-<to>.csv`.
