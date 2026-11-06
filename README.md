# homo · 人类与变化的世界

独立于 Evo 的人类历史交互图谱。当前交付为可运行的前端、本地 SQLite 数据设施及起始资料集。

## 启动

需要 Node.js >=24.14。Windows PowerShell：

```powershell
cd D:/repo/homo
rtk npm ci
rtk npm run dev
```

打开 http://127.0.0.1:5173 。一条命令启动前端和只读 API（4318）。默认仅监听本机。

## 当前可用

- 本地打包的现代世界参考底图，可拖动缩放，无需在线地图瓦片。
- 对数／线性时间尺、按时间范围筛选、关键词与内容图层筛选。
- 同一场景中的资料阅读窗、逐条来源、可恢复年代和所选对象的 URL。
- 规范化 SQLite：实体、断言、来源、带年代的地点、关系及各自来源绑定。
- 版本化 SQL 迁移、事务化导入、输入校验、SQLite 外键和静态数据快照。
- 五个起始条目，不是完整古人类目录；没有坐标依据，不放置点。

## 数据工作流

1. 编辑 `data/catalogue.json`。物种／人群／文化／语言／族群是独立类型。
2. 为实体、年代、断言和地点保留来源；坐标只能来自实际材料。
3. 运行 `rtk npm run db:seed`，校验后在单个事务中替换本地目录并生成快照。
4. 运行 `rtk npm run check`。数据库 `.local/homo.sqlite` 和快照 `public/catalogue.json` 不提交。

JSON 是当前版本的编辑输入，SQLite 是查询存储；不是多人编辑后台。`db:seed` 会替换目录内容，不能直接在 SQLite 中保留独立草稿。未来增加创作 API 前需要修订／并发与权限设计。

数据日期单位为约数 BP（1950 为基准），`older >= younger >= 0`。现存类群在 0 BP 截断，不能解释为灭绝。地区概述不等于整段时期的分布；化石区间不自动等于起源／灭绝时间。地点年代单独筛选。

`GET /api/health`、`GET /api/catalogue`、`GET /api/entities?age=70000&kind=taxon&q=Homo`。
API 拒绝写入，使用预编译参数查询和严格数据校验。当前没有鉴权、远程发布和在线写入。

## 验证与构建

```powershell
rtk npm run check
rtk npx playwright install chromium
rtk npm run test:e2e
rtk npm run build
rtk npm run preview
```

构建生成 `dist/`；前端在没有 API 时读取由数据库导出的静态快照。地图几何随构建打包，字体当前可选地由 Google Fonts 加载，失败时使用本地字体。

## 后续数据设施

实施与采集规划见 [数据设施规划](docs/data-infrastructure-plan.md) 和 [数据采集计划](docs/data-collection-plan.md)。两者为规划，不代表新模型、批量采集或定时更新已经实现。

数据库已预留迁徙、文化、遗址、语言与族群实体及有来源的关系。尚未接入区域古海岸、冰盖、迁徙走廊、文化分布与完整古人类分类。接入前需支持对应几何、重建模型、不同年代体系与竞争假说，不可用现代海岸或无来源路线替代。

## 来源与许可

科学断言的出处与查阅时间见 `data/catalogue.json`，当前摘要为自行编写，不包含来源图片。现代参考底图来自 `world-atlas` / Natural Earth；Natural Earth 数据为 public domain。依赖许可见各包；本项目代码尚未指定开源许可。
