# homo

Use `rtk` for shell commands. This is an independent project; do not modify Evo.
Keep scientific entities, archaeological cultures, genetic populations, languages,
and historical ethnic identities distinct. Bind claims, dates and locations to
sources. Do not infer coordinates, ancestry, routes or ancient shorelines.
Modern basemap geometry must be labelled modern. Missing layers stay unavailable.
Agents write content and categories directly to Neon Postgres. The website API is read-only.
Do not add management pages, write APIs, CLI tools or frozen publication workflows.
data/catalogue.json is initialization input only; db:init must not overwrite existing data.
Do not add frozen releases, static catalogue exports, or frontend data fallbacks.
Keep source bindings and validateDocument validation before direct database writes.
Use transactions and revision checks for concurrent writes; read back to verify persistence.
Run npm run check after code/data changes. Never commit local databases or secrets.
