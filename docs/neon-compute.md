# Neon 计算配额：消耗来源与缓解

2026-12-08。生产数据库 Neon 返回 402（配额超限），`/api/health` 为 503，页面外壳 200、`/api/terrain`（不读库）正常。本文从代码路径分析计算配额的去向，记录本轮的缓解措施和需要数据库恢复后才能做的事。Vercel 当前方案只保留约 1 小时的请求日志，Neon 用量面板无法从本仓库读取，所以下面的数字是基于代码路径的模型估算，不是实测。

## 1. 改动前的消耗来源

Neon 按计算处于唤醒状态的时间计费；最后一次查询之后还要再空转约 5 分钟才会挂起。只要每 5 分钟内有一次查询，计算就永不挂起。

| 来源 | 代码位置（改动前） | 频率 | 每次的库开销 |
| --- | --- | --- | --- |
| 目录索引轮询 | `src/useCatalogue.ts`，`poll(…,15000)` | 每个可见标签页每 15 秒 1 次，每小时 240 次 | 一个只读事务内两条查询；ETag 304 也要先查完库才能比较 |
| 地图来源轮询 | `src/App.tsx`，`/api/map-layers` 每 30 秒 | 每个可见标签页每小时 120 次 | 一条查询 |
| 空间图层 | `src/useSpatialScene.ts` | 每次换年份或平移视野（防抖 180 ms）1 次 | 对所有实体 `jsonb_array_elements(data->'geometries')` 全表展开 |
| 政权疆界 | `src/App.tsx` | 每个新年份按 100 面分页，每页重扫 | 同上，OFFSET 分页逐页重扫 |
| 正文 | `/api/entity` | 每打开一篇 | 单行 |
| 所有接口 | `vercel.json` 与 `server/handler.mjs` | — | `Cache-Control: no-store`，CDN 完全不缓存，每个请求都到函数和数据库 |
| 本地开发 | `scripts/dev.mjs` 读 `.env.local` | 开发与端到端测试期间 | 与生产同一个数据库 |
| 批量写入 | `.local/focus-data/write-cliopatria-full.mjs` 等 | 一次性 | Cliopatria 1,637 行、13,797 个疆界几何，原始 JSON 约 178 MB，按 2.5 MB 一批写入 |

关键放大因素：目录索引和正文查询都要从 `data` 里取 `date_text`、`regions` 和点位置。PostgreSQL 读取 jsonb 的任何一个键都要先把整个 TOAST 值解压，所以每次索引查询都会解压全部政权疆界和曲线。离线复现见第 4 节：600 条实体、28 MB data 时，现行索引投影中位 349 ms；推算到生产约 180 MB data，每次索引查询要数秒 CPU。改动前每个打开的标签页每小时触发 240 次。

结论：配额主要消耗在**轮询让计算永不挂起**，加上**每次轮询都解压全部大几何**。批量写入是一次性的，不是持续来源。

## 2. 本轮改动（已在本地提交，未部署）

- `server/cache.mjs`：页面可见的读取改为 CDN 可缓存。目录、分类、完整目录和内容包在 CDN 上新鲜 6 小时；地图来源 6 小时；带版本的地址（正文 `v=updatedAt`，空间与疆界 `rev=目录修订`）新鲜 7 天。都带 `stale-while-revalidate=7d` 和 `stale-if-error=30d`：过期后先回旧副本再后台刷新，数据库出错时继续回旧副本。健康检查、错误和 4xx 一律不存储。
- **代价**：数据库里的改动最多 6 小时后出现在站点上（带版本的正文和空间图层随目录修订一起换地址）。这是唤醒时间与新鲜度的取舍，需要用户确认。
- `src/useCatalogue.ts`、`src/App.tsx`：目录轮询 15 秒 → 10 分钟，地图来源 30 秒 → 30 分钟，去掉 `cache: 'no-store'`。
- `src/useSpatialScene.ts` 与 `shared/spatialGeometry.mjs`：空间图层按时间桶请求（3 万年内每桶 1,000 年，12.5 万年内 5,000 年，更早 25,000 年和 10 万年），桶内由浏览器按要素年代过滤，结果与逐年请求一致；拖动时间轴不跨桶就不发请求。视野外扩到 10° 网格，提高 CDN 命中；超过 100 个要素（413）时依次退回精确视野和单一年份。
- `server/fallback.mjs`：数据库不可用时依次用本函数实例最近一次成功的回答、部署时附带的完整快照，最后才回 503。失败后 30 秒内不再连库（断路器），避免停库期间每个请求都重连并重试。代用回答带 `X-Homo-Data-Source` 头，前端显示「数据库暂不可用」提示。
- `scripts/snapshot.mjs`：数据库健康时只读生成快照；不完整就拒绝写出。见 `snapshot/README.md`。

## 3. 改动前后的模型估算

`node scripts/perf/neon-load.mjs`：确定性模拟浏览器请求时间表和单个 CDN 区域，计算唤醒时间按每次查询后空转 5 分钟取并集。

| 场景 | 浏览器请求 | 库查询 前→后 | 计算唤醒小时 前→后 |
| --- | ---: | ---: | ---: |
| 一个空闲标签页开 24 小时 | 8641→193 | 8641→9 (-100%) | 24.08→0.33 (-99%) |
| 一个标签页连续使用 8 小时 | 3261→445 | 3261→232 (-93%) | 8.08→7.53 (-7%) |
| 每天 50 次访问，每次 5 分钟 | 3200→1800 | 3200→507 (-84%) | 8.2→7.63 (-7%) |
| 每天 300 次访问，每次 5 分钟 | 19200→10800 | 19200→1403 (-93%) | 24.08→23.63 (-2%) |

如实说明：查询次数降 84–100%；但只要访问分散在全天、每次访问都会碰到至少一个没缓存过的地址（新年份、新正文），唤醒时间就降得不多。真正省下的是「有人开着页面却没在操作」的时间，以及每次唤醒期间的 CPU（第 4 节）。另外 CDN 按区域各自缓存，多区域访问时查询数会成比例增加。

## 4. 等数据库恢复后要做的事

1. 只读健康检查一次；`node scripts/snapshot.mjs` 生成完整快照，核对条目数（上次回读 2,337 条）后再决定是否提交和部署。
2. 经用户批准后应用 `database/proposals/004_light_data.sql`（存储型生成列 `light`），再把 `server/store.mjs` 的索引与正文投影改读 `light`。离线复现：`node scripts/perf/index-projection.mjs <pglite 目录> .local/focus-data/cliopatria-full.ndjson 400`，600 条实体、28 MB data，结果逐行一致，中位耗时 349.2 → 7.7 ms（PGlite，仅作相对比较）。加列会改写全表一次，应在低峰期做。
3. 部署后用 `curl -I` 核对 `Vercel-CDN-Cache-Control` 和 `X-Vercel-Cache: HIT`。
4. 本地开发改用只读分支或本地快照，不要让端到端测试连生产库。
5. 在 Neon 控制台把自动挂起保持在最短，并查看计算时长的历史曲线，核对本文的模型。

空间与疆界查询仍然要展开全部几何，这一点要靠 orbcraft 0.14.0 的区域空间索引和时间区间索引，或者用户放宽「只用两张表」的约束后解决。

## 2026-12-16 静态疆界和按版本读取

地图使用 Seshat Global History Databank 的 [Cliopatria v0.2.1](https://github.com/Seshat-Global-History-Databank/cliopatria/tree/v0.2.1)
（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）。从既有现代坐标重建记录按 BP 时间分组，
保留原始导入行号、形状、说明和年代端点。每条仅进入一个文件。客户端先检查摘要再按年份筛选。
只有前后端导入文件摘要相同才跳过该批 ID 的在线疆界。其他 ID 仍走在线分页。
分片失效时请求完整接口。补充接口失效时标明覆盖不全。编辑该批疆界时同步重建或撤下排除名单。

在仓库根目录运行以下命令重建和核对。第二条省略输入路径时只检验随仓库提交的数据。

    rtk proxy node scripts/cliopatria-shards.mjs .local/focus-data/cliopatria-full.ndjson
    rtk proxy node scripts/check-boundaries.mjs .local/focus-data/cliopatria-full.ndjson

正文按目录中的 updatedAt 精确匹配完整快照，命中时返回 X-Homo-Data-Source 为 static-revision。
缺少快照或版本不符时读取在线记录。新快照的 URL 使用来源前缀和 ID，API 仍返回完整地址。
生成快照需要可用的 Neon。站点不会把静态文件写回数据库。这些变更减少读取和传输，未删除数据库记录。
