# homo · 人类与变化的世界

React + TypeScript + Vite 前端，Vercel Node Functions 后端，Neon Postgres 持久数据库。分类与科学内容动态更新，不生成静态数据快照，不需要数据发布或冻结版本。

## 本地开发

需要 Node.js 24。项目已连接 Vercel 的 `dajiaohuangdjh/homo` 与 Neon `homo-db`（新加坡）。

```powershell
cd D:/repo/homo
rtk npm ci
rtk proxy vercel env pull .env.local --yes --scope dajiaohuangdjh
rtk npm run dev
```

数据库第一次使用才运行 `rtk npm run db:init`。初始化仅在空库写入起始内容，不覆盖已有记录。本地网络使用系统代理时，开发服务器已启用 Node 的环境代理支持；单独初始化可用 `rtk proxy node --use-env-proxy scripts/init-postgres.mjs`。

前台 http://127.0.0.1:5173 ，后台 `/admin`。管理写入需要服务端 `ADMIN_TOKEN`；本机生成的凭据保存在 Git 忽略的 `.local/admin-key.txt`，不在聊天、源码或浏览器构建中公开。`vercel env pull` 会覆盖 `.env.local`，本地需要时单独配置管理密钥。

## 动态更新

1. 打开 `/admin`，输入管理密钥。
2. 调整分类的名称、颜色、顺序与对象类型归属，或编辑科学内容 JSON。
3. 保存。后端验证来源、身份、年代和分类，原子更新 Postgres。
4. 前台刷新即可读取最新内容；已打开的前台每 15 秒检查更新，切回窗口也会检查。

管理密钥只放在页内内存；所有 API 禁止缓存。修订计数仅用于拒绝并发覆盖，不是冻结内容版本。冲突返回 409，保留自己的编辑后重新载入并合并。

## API

- `GET /api/health`：检查真实数据库连通性。
- `GET /api/catalogue`：读取当前内容与分类。
- `GET /api/categories`：读取当前分类。
- `GET /api/entities?category=evolution&age=70000&q=Homo`：按分类、对象类型、年代及名称筛选。
- `PUT /api/catalogue`：需要 `Authorization: Bearer …`、JSON 正文及 `If-Match: <当前 revision>`。

当前 Postgres 单行 JSONB 存储完整目录，适合初始小规模内容；写入上限 2 MB。后续按实际规模拆分实体、来源和空间表并加入分页，不把此实现声称为全球大数据查询设施。数据库不可用时前台显示错误，不回退到陈旧本地资料。

当前有 5 个带来源的起始条目，现代参考底图可拖动缩放，包含搜索、图层、对数／线性时间尺和阅读窗。古海岸、迁徙和完整人类演化名录尚待采集；没有可靠坐标不生成地图点。

## 验证与部署

```powershell
rtk npm run check
rtk npm run test:e2e
rtk proxy vercel deploy --prod --yes --scope dajiaohuangdjh
```

`build` 仅构建前端代码，不访问或覆盖数据库。Vercel 使用同项目的 `api/[...route].js` 处理后端。`data/catalogue.json` 与 `data/default-categories.json` 只作一次性初始化输入。旧 SQLite 辅助模块只用于既有格式回归测试，不是线上存储或创作接口。

无凭据的 CI 可运行数据/API 单元测试与构建；浏览器测试如需真实数据库，必须在受信任的环境配置开发库，不能给外部 PR 注入生产密钥。

设施与采集方向：[数据设施](docs/data-infrastructure-plan.md)、[数据采集](docs/data-collection-plan.md)。现代底图为 Natural Earth；科学来源保存在数据库，素材许可逐项核实。项目代码尚未指定开源许可。
