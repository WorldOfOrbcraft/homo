# 停库兜底快照

数据库不可用时，`server/fallback.mjs` 先用本函数实例最近一次成功读取的副本，其次用本目录的快照，都没有才返回 503。

- 快照由 `node scripts/snapshot.mjs` 在数据库健康时只读生成：目录索引、地图来源列表和全部正文，与实时接口的回答逐字一致。
- 只有 `manifest.json` 标记 `complete: true` 且条目数与索引一致时才会启用；本地不完整的副本（例如只有 186 条的旧目录）不能拿来充当快照。
- 快照只覆盖页面可见的读取：`/api/catalogue?view=index`、`/api/categories`、`/api/map-layers` 和 `/api/entity`。政权疆界、路线分布和内容包不在快照内，停库时仍返回 503，或由 CDN 的旧副本（stale-if-error）回答。
- 快照响应带 `X-Homo-Data-Source: snapshot` 和生成时间，前端显示「数据库暂不可用」提示；CDN 不存储它。
- 快照永远不写回数据库。

目前本目录没有快照：生产数据库超出配额，完整快照要等数据库恢复后生成、用 `scripts/snapshot-verify.mjs` 校验，并经用户确认后再提交和部署。步骤见 `docs/snapshot-after-recovery.md`。
