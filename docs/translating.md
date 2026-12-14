# Languages

Jalon exists in French and English. French is the default everywhere: an instance where nobody chooses anything behaves as a French-only one, and a French visitor downloads no English text.

## Which language is shown

- **Signed in:** the person's preference (Mon compte > Préférences > "Langue"). It is also remembered on the browser.
- **Signed out:** the language last chosen on this browser (the switch on the sign-in screens, or the preference of the last person signed in), otherwise the instance default language (Administration > Paramètres de l'instance > "Langue par défaut", returned by `GET /api/instance`), otherwise the browser language when it is French or English, otherwise French.
- **Mail:** always the recipient's language, never the language of the person whose action caused it. An invitation goes to someone who has no account yet, so it uses the instance default; the account it creates takes that language too.
- **Exported file names** (`.ics` calendar, time report CSV) use the language of the person who exports. CSV and JSON column names are English identifiers in every language.

Dates, numbers, file sizes, sorting and lists follow the interface language: `fr-FR` for French, `en-GB` for English (day before month, 24-hour clock, weeks starting on Monday). The date format preference (long, medium, short) works in both.

## Not translated

- What people write: tickets, pages, comments, names, and what a project is given at creation (workflow status names, issue type names, role names, example content).
- The documentation, log lines, and the `message` field of API errors, which is meant for developers (the interface shows its own text for each error).
- The public API `/api/v1` and the descriptions of the MCP tools.
- Markdown export markers (callout labels), which the import reads back.

## Adding a language

1. **Shared list.** Add the code to `LANGUAGES`, its own name to `LANGUAGE_NAMES` and its formatting locale to `LANGUAGE_LOCALES` in `packages/shared/src/language.ts`.
2. **Interface.** Copy `apps/web/src/i18n/locales/en/` to a folder named after the code and translate every value. Keep the keys, the `{{variables}}` and the tags (`<0>`, `<strong>`). Plural keys need the forms of the new language (`Intl.PluralRules`), plus `_zero` where French has one. Non-French languages are loaded on demand by `apps/web/src/i18n/index.ts`; nothing else to register.
3. **Guard test.** Add the code to `LANGUAGES` in `apps/web/tests/i18n/locales.test.ts`. The test fails on a missing or extra key, a missing plural form, a changed variable or tag, an empty text, or a sentence left in French.
4. **Mail.** Add `apps/api/src/i18n/messages.<code>.ts`, typed `Messages`, and register it in `MESSAGES` in `apps/api/src/i18n/messages.ts`. The compiler rejects a missing key; `apps/api/test/unit/i18n/messages.test.ts` checks the `{variables}`.
5. **Formats.** Nothing to do when `LANGUAGE_LOCALES` is set: every date, number and sort in the interface goes through `apps/web/src/utils/locale.utils.ts`, and mail dates through the same locale.

No migration is needed: the language is stored as text, and an unknown value reads as French.
