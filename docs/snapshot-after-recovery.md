# 静态阅读数据更新

公开页面仅加载此版本的目录、正文分片、地图来源和地理数据。挂起期间不轮询 Neon。旧的数据库接口与健康检查仍会访问数据库，不能代表静态页面是否可读。

## 当前部分存档

历史目录截至 2026-11-08，含 186 条实体和 83 条关系。另有 Cliopatria v0.2.1 的 1,637 个政权及 13,797 个重建几何。政权说明依据原始行数生成。所有正文按 ID 寻址。不存在的路线、分布与冰盖图层不会由现代地图补画。此版本不用于写回数据库。

## 恢复后更新

数据库恢复、内容稳定后，在仓库根目录使用 Node 24 以上环境。按顺序执行以下命令。

    rtk bun run db:snapshot
    rtk bun run db:snapshot:verify -- --min-entities 2337
    rtk proxy node scripts/build-reading.mjs
    rtk bun run build

读取前后目录修订须一致。核实当前预期总量，2,337 只是历史下限。默认只接受完整快照。检查 shared/reading.json 的 archive 为 false。构建逐一验证分片摘要、引用和正文，只发布清单引用的资料。

提交 shared/reading.json 和对应 public/reading 文件并部署。原始 snapshot、数据库凭据和 .local 不用于静态分发。Cliopatria 导入版本改变时同时重建疆界，详见 neon-compute.md。

仅复现本次历史版时使用 rtk proxy node scripts/build-reading.mjs --partial-archive。它要求本地公开目录回读、图层回读及经过哈希核验的 Cliopatria 原始导入文件。请勿在完整版本上覆盖。
