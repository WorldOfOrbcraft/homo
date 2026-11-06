# homo · 人类与变化的世界

只做站点与数据库。React/Vite 前端、Vercel 只读 API、Neon Postgres。Agent 直接写数据库，站点动态读取。不提供管理后台、写入 API 或专用推送工具。

站点：https://homo-teal.vercel.app

## 地图与阅读

对齐 Evo 的全屏地图与浮动面板：默认 Equal Earth 等积投影，可切换 Mercator。鼠标／单指拖动、双指捏合、滚轮／触摸板缩放时连续重绘；键盘方向键平移、加减号缩放、Home 复位。视角、投影、年代、选择与筛选写入网址以便恢复。

底部时间轴支持连续拖动、键盘、播放速度、局部范围放大与对数／线性切换；手机保持地图和时间轴在同一屏。资料目录、图层与可收起／展开的阅读窗浮在地图上，正文与来源分别保留阅读位置。这里只使用当前数据库的真实内容与关系，未接入的数据不生成古地图或系统发育树。

## 开发

Node.js 24，项目目录 `D:/repo/homo`。

```powershell
rtk npm ci
rtk proxy vercel env pull .env.local --yes --scope dajiaohuangdjh
rtk npm run dev
```

首次空库初始化才运行 `rtk npm run db:init`，不会覆盖已有数据。构建不访问或重置数据库。数据库凭据只保存在服务端与被 Git 忽略的环境文件中，不打印、不提交。

## Agent 直接写库

当前 Neon 数据表为 `homo_catalogue`，`id='main'`。`document` 是 JSONB，包含 `version`（结构格式号）、`timeBasis`、`categories`、`sources`、`entities`、`relations`。`revision` 是并发控制计数，`updated_at` 是更新时间。

读取当前行，以现有 `server/store.mjs` 的 `validateDocument` 校验修改后的完整文档，再在事务中用参数化 SQL 更新：

```sql
UPDATE homo_catalogue
SET document = $1::jsonb, revision = revision + 1, updated_at = now()
WHERE id = 'main' AND revision = $2
RETURNING revision, updated_at;
```

`$1` 是修改后的文档，`$2` 是本次读取的修订号。零行返回表示冲突，应重读合并；不能盲目覆盖。写后回读核实内容与来源。直接写库必须自行执行校验，数据库当前不强制整个科学内容 schema。

保留来源、具体材料、年代和位置依据，不补造生物、关系或迁徙路线。前台打开时、切回窗口时及每 15 秒读取当前数据库；数据更新无需部署、冻结版本或导出前端资料。

## 只读 API

`GET /api/health`、`GET /api/catalogue`、`GET /api/categories`、`GET /api/entities?category=evolution&age=70000&q=Homo`。所有写入方法返回 405，所有数据响应禁止缓存；数据库不可用时显示错误，无静态回退。

当前聚合 JSONB 适合起始资料集，未来按规模拆分实体、来源、材料和空间表。目前只有 5 个带来源条目；古海岸、迁徙与完整名录尚未采集。

## 验证与部署

```powershell
rtk npm run check
rtk npm run test:e2e
rtk proxy vercel deploy --prod --yes --scope dajiaohuangdjh
```

浏览器测试需要可用的开发数据库。旧 SQLite 模块仅作格式回归测试，不是线上存储。数据方向见[设施说明](docs/data-infrastructure-plan.md)与[采集计划](docs/data-collection-plan.md)。
