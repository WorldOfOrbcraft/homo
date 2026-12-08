# 数据来源与许可清单

2026-12-08 汇总。条目级书目存在各实体的 `data.references`；地图数据集的地址、引用与许可链接存在 `kind='dataset'` 实体里（见 README「全球现代地理数据」）。本表只记录仓库文档里能核对到的信息；标「待核」的项目，许可未在仓库内写明，应以库内 dataset 实体或原发布页为准。

| 来源 | 本站用途 | 许可 / 条件 | 记录位置 |
| --- | --- | --- | --- |
| GEBCO 2026 Grid | 全球陆海地形（官方 WMS 图像） | 待核（GEBCO 网格的公开使用条款） | README；dataset 实体 |
| GSHHG 2.3.7 | 现代海岸线（L1 + 南极 L5） | LGPL；原始包 SHA-256 已核对 | README |
| Copernicus DEM GLO-30 / GLO-90 | 高倍细节地形（按字节读 COG） | 待核（Copernicus DEM 许可） | README；`server/geography.mjs` |
| NOAA ETOPO 2022 | 古地形融合的现代基底、区域岸线计算 | 待核（NOAA 公开数据） | docs/paleoterrain.md |
| PaleoMIST | 0–80 ka 古地形与冰厚 | 待核 | docs/paleoterrain.md |
| De Groeve 等 SLW140 2021 | 26–0 ka 模型岸线 | CC BY 4.0 | docs/sea-level-coastlines.md |
| Spratt & Lisiecki 2016 | 全球海平面堆栈 | 待核（NOAA 古气候存档） | docs/sea-level-coastlines.md |
| Gowan 2019（PANGAEA.905800） | 区域海平面 | CC BY 4.0 | docs/sea-level-coastlines.md |
| NADI-1 v1 | 北美冰缘三方案 | CC BY 4.0 | docs/content-coverage.md |
| Salles 等 2024（Fig6_S6.zip） | 萨胡尔累计高活动区 | CC BY 4.0 | docs/content-coverage.md |
| dispeRse 1.1 | 欧洲农业扩散复算 | 见 CRAN 包页；古气候输入的许可记录另列 | docs/content-coverage.md |
| Cliopatria v0.2.1 | 1,672 个政权条目与重建疆界 | 待核 | docs/content-coverage.md |
| Glottolog 5.3 | 语言与语系目录单元 | 待核（Glottolog 一般以 CC BY 4.0 发布） | 语言条目书目 |
| Ruan 等 2023（ICCP） | 尚未接入 | ICCP 门户注明非商业使用，发布权限待确认 | docs/content-coverage.md |
| world-atlas 2.0.2（Natural Earth 派生） | 前端国家轮廓底图 | 包许可 ISC；底层 Natural Earth 为公有领域 | `node_modules/world-atlas` |
| 古基因组草稿（25 条，未入库） | 待导入的 `ancient-sample` 条目 | 仅引用论文事实与书目，不转载图表；第二批 17 条的原文均为 Europe PMC 开放获取全文 | content-drafts/2026-12-08/LEDGER.md |

「待核」项需要在数据库恢复后对照 dataset 实体中的许可链接补齐，不要凭记忆填写。
