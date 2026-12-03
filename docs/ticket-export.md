# Exporting a ticket list

The ticket list of a project has an **Exporter** menu. It downloads the list as it is on screen: the same filters, the same sort, the same visibility. Sub-tasks are included, with the key of their parent in the `parent` column, unless the filter hides them.

The route is `GET /api/projects/{projectId}/exports/issues` (session cookie, like the rest of the application). It accepts the filters of the ticket list and `format`:

| Parameter | Values                                                                                         |
| --------- | ---------------------------------------------------------------------------------------------- |
| `format`  | `csv` (default) or `json`                                                                      |
| others    | The filters and sort of `GET /api/projects/{projectId}/issues` (`status`, `type`, `sort`, ...) |

Archived tickets are left out like they are from the list; the export follows the list's **Archivés** filter (`archived=all` or `archived=only`) when it is asked for.

The file is streamed. An export holds at most 10 000 tickets: beyond that the answer is `409` with `reason: "export_too_large"`, the total and the maximum, and nothing is written. Each export is recorded in the audit log (who, which filter, how many rows). The file name is `<PROJECT>-tickets-<YYYY-MM-DD>.csv` (or `.json`).

## CSV

UTF-8 with a byte order mark, so spreadsheets keep the accents. One row per ticket, comma separated, `CRLF` line ends, fields containing a comma, a quote or a line break in double quotes.

Columns, in this order:

`key`, `parent`, `type`, `status`, `status_category`, `priority`, `title`, `description` (plain text), `reporter`, `assignee`, `labels` (separated by `; `), `sprint`, `version`, `points`, `start_date`, `due_date`, `created_at`, `updated_at`.

Then one `cf.<field key>` column for each active custom field of the project: a choice is written by its label, several choices separated by `; `.

Dates are ISO 8601: `YYYY-MM-DD` for `start_date` and `due_date`, a full UTC instant for `created_at` and `updated_at`.

A text value that starts with `=`, `+`, `-`, `@`, a tab or a carriage return is written with a leading apostrophe, so a spreadsheet never reads it as a formula.

## JSON

An object with `columns` (the same names), `issues` (one object per ticket, keyed by those names) and `total`.
