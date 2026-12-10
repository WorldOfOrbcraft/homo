# homo · 人类与变化的世界

站点：https://homo-teal.vercel.app 。Vite/React 前端，Vercel 只读数据服务，Neon Postgres 两表数据库。Agent 直接写库；没有管理后台、写入 API、专用推送工具、静态内容导出或冻结发布步骤。

## 数据与读取

实体、关系、年代与几何约定见[数据设计](docs/data-infrastructure-plan.md)。公开目录和地图数据的覆盖范围见[内容覆盖](docs/content-coverage.md)。

目录使用 `/api/catalogue?view=index`，SQL 直接投影摘要与地点，排除正文、曲线和多边形；正文通过 `/api/entity?id=:id` 按需读取。未变目录通过 ETag 返回 304。正文地址带实体更新时间 `v`，空间与疆界地址带目录修订 `rev`，因此可以长期缓存；空间图层按时间桶读取，桶内由浏览器按年代过滤。`003_entity_updates.sql` 自动更新实体时间戳，避免直接 SQL 忘记更新时间导致客户端不刷新。旧的完整目录只读接口仍可用。

## 直接写数据库

凭据只在服务端与 Git 忽略的 `.env.local` 中，不能输出或提交。写前使用 `server/entities.mjs` 的 `validateEntity` 校验，并以事务和参数化 SQL 更新。读取并发条件时用 `updated_at::text` 保留 PostgreSQL 微秒精度，不要经过 JavaScript Date 截断：

```sql
UPDATE entities
SET body = $1, data = $2::jsonb, updated_at = now()
WHERE id = $3 AND updated_at = $4
RETURNING id, updated_at;
```

零行返回表示记录已变化，应重读合并。写后回读。数据库的列约束与外键不覆盖所有 JSON 字段，调用方仍须校验。前台经 Vercel CDN 读取当前数据：目录与分类在 CDN 上新鲜 6 小时并在后台刷新，浏览器每 10 分钟检查一次，数据更新最迟约 6 小时后可见，不需重新部署。数据库不可用时由 CDN 旧副本、函数实例的上一次回答或完整快照代答，并在页面上标明。见[Neon 计算配额](docs/neon-compute.md)。

## 全球现代地理数据

1. **GEBCO 2026**：全球陆海地形，15 角秒源网格。全球概览图随站点托管，区域图像按视窗从官方 WMS 读取；不是全球数值原始网格的本地镜像，图像不能当数值测深数据。
2. **GSHHG 2.3.7**：独立海岸线，L1 加南极 L5 冰前缘。原始包 SHA-256 已核对；全球概览与 904 个完整分块随站点托管，放大后按视窗读取。原始顶点约 970 万；移除多边形在日期变更线及南极点的人工封口边，不画成真实海岸。
3. **Copernicus DEM**：公开 GLO-30 COG 目录 26,450 瓦片，GLO-90 目录 26,475 瓦片。高倍放大后按视窗、按字节读取原始 COG，在 worker 中解码；公开 GLO-30 缺片处使用 GLO-90。DSM 含植被与建筑影响，垂向基准 EGM2008；海洋零值不当作水深。

GEBCO 的垂向含义与 Copernicus 的基准分别标明。网格间距与测量精度是不同指标，GSHHG 提供现代海岸参考。古海岸、古地形与迁徙路线各有独立数据来源和覆盖限制。

地图资产 URL、目录、引用与许可链接保存在 `kind='dataset'` 的实体内；地理大文件不塞入数据库或前端代码。GSHHG LGPL 文件、原始下载地址和处理说明一并保留。

## 地图与时间

默认 Equal Earth，可在地图设置里切换 Natural Earth、Mercator、正射球形，以及按需加载的 Mollweide、兰伯特方位等积和方位等距投影（以视图中心为心），选择写入网址 `projection`。拖动、滚轮与双指缩放时持续绘制，地形用 WebGL 重新投影已取得的图像，细节按视窗加载。最大缩放级别为 14。年代、选择、视角与筛选可通过网址恢复。顶栏「工具」打开地图工具（单独加载）：在 WGS84 椭球上测量点间的大地线距离与起始方位（Karney 算法，网址 `measure`）、列出当前年代迁徙路线段的长度、显示比例尺和经纬度标注（网址 `guides`）、把当前地图上的地点连同书目导出为 CSV、KML 或 GPX，以及在本机显示读者自己的 CSV、KML、GPX 点（不上传）。底部时间轴可连续拖动、播放、局部放大及切换对数／线性尺度。阅读窗与目录浮在地图上。

古地形在 0–80 ka 使用 PaleoMIST，在 80–130 ka 使用最后一期模型表面与全球水位的基准估算。更早年代显示现代地形。金色古岸线来自独立的相对海平面模型或水位情景，可能与古地形的海陆边界不同。[古地形覆盖与方法](docs/paleoterrain.md)

海平面导航支持原始曲线读数与主时间轴联动，包括 Spratt 与 Lisiecki 2016 的 799 点全球堆栈及 95% 区间。晚冰期模型岸线采用 De Groeve 等 SLW140 2021，覆盖 26,000–0 BP、500 年时片，金色显示并与灰色现代 GSHHG 区分。源格网为 120 角秒（赤道约 3.7 km），仅适于区域尺度解读。[海平面与海岸线](docs/sea-level-coastlines.md)

## 开发与验证

Equal Earth、墨卡托和正射地球共用 Orbcraft 地图视图、手势及地点标注。现代地形、古地形和水位敏感性图层在同一视图帧上绘制。

仓库中的 `vendor/dajiaohuang-orbcraft-0.15.3.tgz` 是 Orbcraft 0.15.3 的原始发布包（sha256 `c155e8ab24d14742e834ce7ac009c122548fa62e2ef7cbbfba52db17d8cc5b8a`，npm integrity `sha512-jddI4T18eTgz5YYT/Dv32zGL6OdhhIim0HcTHUdPJNJdXlyut6GzRF299y5thsaBiJUkIO4xsMaYLl0RUAo2yw==`），`npm ci` 按锁文件校验完整性。

`/api/catalogue?view=world-pack` 以 `orbcraft.content/v1` 返回当前世界模型的实体、关系、事件和书目。
`/packs/hominin-dispersals.json` 提供迁徙主题、相关遗址和已核验的结构化路线段。缺少路线段时仍可读取独立材料地点。
两个地址按请求从 Neon 生成。可读取 `X-Content-Pack-Digest` 校验内容，`ETag` 支持条件请求。摘要随数据变化。

```powershell
rtk npm ci
rtk proxy vercel env pull .env.local --yes --scope dajiaohuangdjh
rtk npm run dev
rtk npm run build
```

Node.js 24；空库初始化用现有 `db:init`，不会覆盖已有内容。构建不访问或重置数据库。注意 `npm run dev` 的本地接口读取 `.env.local` 里的生产库，会唤醒 Neon 计算；只看界面或测性能时改用下面的离线夹具。

### 检查与性能

一条命令跑完全部检查：`npm run check`（类型检查、构建、性能预算、地图工具的离线检查、内容草稿校验）。都不连数据库。

| 脚本 | 作用 |
| --- | --- |
| `typecheck` | `tsc -b`，严格模式 |
| `check:api` | 用内存 store 检查各接口的缓存头、304、断路器与停库兜底顺序 |
| `check:shared` | 搜索排序与空间时间桶 |
| `check:tools` | 导出的 CSV、KML、GPX 用 Orbcraft `/data/points` 读回逐字段相同，读者文件的导入，WGS84 距离对照 GeographicLib GeodTest |
| `check:tools:browser` | 对运行中的构建（`--url`）逐个切换七种投影、测量、比例尺、导出与导入的交互检查（需本机 Chrome） |
| `perf:check` | 产物体积、首屏请求、Neon 负载模型的预算，超出即失败 |
| `perf:bundle` | 每个文件的原始、gzip、brotli 体积与首屏清单 |
| `perf:neon` | 改动前后每日库查询与计算唤醒时间的模型 |
| `perf:serve` / `perf:measure` | 离线夹具服务器（`--catalogue` `--layers` 指向本地 JSON）与桌面／移动端页面和交互测量（需本机 Chrome） |
| `content:check` | 校验 `content-drafts/*/pack-final-*.json`（`validateEntity`、双语、出处证据、查重） |
| `db:snapshot` | 数据库健康时只读生成停库快照，见 `snapshot/README.md` |
| `db:snapshot:verify` | 不连库校验快照的完整性与校验和，见[恢复后生成快照](docs/snapshot-after-recovery.md) |

测量方法与结果见[性能](docs/performance.md)和 [Neon 计算配额](docs/neon-compute.md)。

地图设置中的绘制质量可切换性能优先、平衡和画质优先。选项控制画布像素比上限、拖动时的自适应精度与滚轮操作后的重绘延时，历史地形的来源、时片和分辨率仍由数据和当前缩放决定。

代码发布使用 Vercel 手动生产部署。日常内容更新直接在数据库进行。

只读接口包括 `/api/catalogue`、`/api/entities`、`/api/entity?id=:id`、`/api/categories`、`/api/map-layers` 和 `/api/health`。地图图像 `/api/terrain` 限制范围与尺寸。`/api/dem` 只接受支持的数据集、确定的瓦片和有上限的字节范围。所有写入方法返回 405。

年度政权图层通过 `/api/political-geometry?bp=-74&bbox=-180,-90,180,90` 读取。主地图按整年请求全球边界，通过 `offset` 接续响应的 `nextOffset`，直到它为 `null`。每页最多 100 个面，序列化要素合计受 2,500,000 字节限制。平移和缩放时对已加载边界重新投影。空结果及非空结果均标记为覆盖不完整。图层区分实控、声索、附属关系与约略重建。公元前 1 年对应 1950 BP，公元 1 年对应 1949 BP，2024 年对应 −74 BP。

路线与分布使用 `/api/spatial-geometry?bp=…&bbox=west,south,east,north`，按整年和视窗请求，超过 100 个要素时返回 413。主地图应用目录筛选后显示返回的要素。

可导入的边界保存在实体 `data.geometries`，包含 `role: "political-boundary"`、`crs: "EPSG:4326"`、`coordinate_type: "modern"`、`boundary_type`（`control`、`claim`、`vassal` 或 `reconstruction`）、整数 `older_bp` / `younger_bp`（两端包含）、非空 `description`、精确的 `[west,south,east,north]` bbox 和 GeoJSON Polygon/MultiPolygon。单项不超过 100,000 字节；书目保存在实体 `data.references`。历史地图整理出的近似疆域使用 `reconstruction`，注明数据版本、有效年份和覆盖限制。不能用现代国界补造历史边界。测试中的方形纯属虚构。
