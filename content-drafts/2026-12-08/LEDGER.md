# 2026-12-08 古基因组样本草稿台账

数据库不可用，本批只在本地。导入前须：数据库恢复后按 id、别名和样本编号与库内 5 个现有古样本查重；指定 `category_id`；去掉以 `_` 开头的审阅字段；`validateEntity` 后事务写入并回读。

| 工作包 | 候选 | 写入 | 写手剔除 | 核对结论 |
| --- | ---: | ---: | ---: | --- |
| 旧石器时代晚期欧亚 | 10 | 6 | 4 | 1 通过，5 改正 |
| 美洲与非洲 | 8 | 1 | 7 | 1 改正 |
| 东亚与东南亚 | 9 | 1 | 8 | 1 改正 |
| 合计 | 27 | 8 | 19 | 1 通过，7 改正，0 删除 |

- 终审文件：`pack-final-ancient-samples.json`（8 条，机器校验 0 问题）。写手原稿 `pack-<主题>.json` 是中间文件，不入 Git；核对记录 `review-*.json` 保留。
- 终审改动：Goyet Q116-1 去掉原文未述的「戈耶洞穴」出土地；Villabruna 拆分单倍群证据；Zlatý kůň 补记原文的女性判定；Bacho Kiro 写明年代区间属于一组 IUP 标本；Shum Laka 4/A 改正测年材料，mtDNA 改为原文的两人合并陈述；IK002 删去未经核对员确认的亲缘结论；Ust'-Ishim 改为原文摘要原句。
- 主程任务书的两处错误由写手发现：Salkhit 的 DOI 应为 10.1126/science.abc1166（Massilani et al. 2020, Science 370, 579–583），La368 出自老挝 Pha Faen 而非越南。均未写入条目。

## 缺口（剔除原因都是无法打开全文核实，不是内容有误）
Kostenki 14、Mal'ta MA-1、Yana RHS、Sunghir、Anzick-1、Kennewick、Saqqaq Inuk、USR1、Mota、Ballito Bay A、Taforalt、田园洞、AR33K、奇和洞 Qihe-3、亮岛 Liangdao-2、扁扁洞、Devil's Gate、Salkhit、La368。需要能读 Nature / Science / Cell 全文或补充表的环境再补写；不要凭摘要或记忆补数字。
