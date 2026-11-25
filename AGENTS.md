<!-- REPOSTEW SEAT SOP 20261112 BEGIN -->
# 本席操作 SOP｜数据/研究执行

席位：maps.engineer@homo-data。本节是下方完整合同的操作入口；当前授权与真实目标限制决定范围，不恢复停止席、不替换原工程标准。

1. 读取当前 facts 与本合同，使用本席绑定入口核身份、原生队列和最新授权；停止席保持停放，有效任务才领取。
2. 领取本席明确范围，核输入版本、证据来源、既有成果与当前 writer，复用已完成结果。
3. 选择完成当前单位所需的最小环境与检查；复用本席现有资源，记录新增目录的 owner 和释放条件。
4. 执行实际研究/数据/实现，按原合同保留不确定性、实体边界与来源；用工具和产物证明进展。
5. 完成适用验证并交原审核/集成 owner；partial 明确剩余，不把合成证据当实际接受。
6. 当前检查或计算退出后清理已不用的独占产物，保留必要输入、未交付成果、持久记录与共享资源。按原授权续作或待命。

资源处置沿现有授权：先确认绝对路径、writer/进程、链接和依赖；持久记录、自有主仓库、未交付成果、凭据、私密和未知/共享资源保留准确边界。闲置 Go/模板/普通恢复材料不因旧标签永久保护。包含 `$` 或嵌套引号的 PowerShell 写任务自有 `.ps1` 后用 `rtk proxy powershell -NoProfile -File` 执行。
<!-- REPOSTEW SEAT SOP 20261112 END -->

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
For missing sea-level/coastline data, implement explicitly labelled model estimates
and baseline scenarios following docs/coastline-estimation.md. Missing published
shorelines are not a blanket reason to leave gaps. Never label estimates as observations.
Validate with validateEntity before direct database writes; use transactions and updated_at
checks for concurrent edits, then read back to verify persistence.
Run `rtk npm run build` after code/data changes. Never commit local databases or secrets.
