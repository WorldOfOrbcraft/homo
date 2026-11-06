# homo

Use `rtk` for shell commands. This is an independent project; do not modify Evo.
Keep scientific entities, archaeological cultures, genetic populations, languages,
and historical ethnic identities distinct. Store bibliography lists in entity data;
do not build evidence or field-level source-binding systems. Do not invent facts.
Modern basemap geometry must be labelled modern. Missing layers stay unavailable.
Agents write content and categories directly to Neon Postgres. The website API is read-only.
Do not add management pages, write APIs, CLI tools or frozen publication workflows.
data/catalogue.json is initialization input only; db:init must not overwrite existing data.
Do not add frozen releases, static catalogue exports, or frontend data fallbacks.
Use the entities and relations tables only; data.references contains citation lists.
All geographic data use modern EPSG:4326; do not add plate rotations or reconstructed coordinates.
Validate with validateEntity before direct database writes; use transactions and updated_at
checks for concurrent edits, then read back to verify persistence.
Run npm run check after code/data changes. Never commit local databases or secrets.
