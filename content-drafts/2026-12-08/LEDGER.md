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

## 第二批：只用开放获取全文（Europe PMC fullTextXML）

| 工作包 | 候选 | 写手写入 | 写手剔除 | 核对结论 | 终审写入 |
| --- | ---: | ---: | ---: | --- | ---: |
| 欧洲、高加索、北非 | 13 | 10 | 3 | 7 通过，3 改正 | 10 |
| 非洲、美洲（亚洲大陆与大洋洲全部落空） | 19 | 8 | 11 | 5 通过，3 改正 | 7（1 条暂缓） |
| 合计 | 32 | 18 | 14 | 12 通过，6 改正 | 17 |

- 终审文件：`pack-final-oa-ancient-samples.json`（17 条）。两批合计 59 个候选、25 条终审写入，`node scripts/content/check-drafts.mjs` 0 问题。
- 终审改动：斯图加特「随葬陶器」改为原文的「伴出陶器」；纳尔奇克删去原文未述的「依据考古背景」，写明年代属于整个墓地；杰巴 I20824 的同源陈述按原文改为「杰巴两人加阿尔及利亚 ABR 一人」；Luzio 删除依据泛指陈述（「所有男性均属 Q1b」）的个体 Y 单倍群；Ferraz 2023 的作者改为 Ferraz, T.，补卷页 7, 1315–1330；沙姆拉卡 2/SE I 的说明按原文改为 "modestly aberrant"。
- 暂缓：Loca do Suin。9,100 BP 是校准均值的近似，但正文无法判断该个体是本文新测、引自既有研究还是未直接测年，ageBasis 不能定，待核对补充数据 1。
- 洛施布尔 6,220–5,990 cal BC 换算为 8,170–7,940 cal BP 已由核对员复核；这是单位换算，不是重新校准。
- 未读到全文而放弃：Lazaridis 2016、2017（接口 500）；个体级年代或单倍群只在补充表里的：Lapita、LMCM、绳文 IY1、Xisima、阿根廷早全新世个体、Oakhurst、Matjes River。
