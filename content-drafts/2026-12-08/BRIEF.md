# 2026-12-08 内容草稿：古基因组样本（ancient-sample）

仓库 D:\repo\homo 是一个真实的科学站点（人类史图谱）。数据库目前不可用，本批只写本地草稿，数据库恢复后由主程查重、终审再导入。**草稿不会直接上线。**

## 硬规则
1. 不编造任何事实、年代、数值、坐标、页码、引文或链接。每一条陈述都必须能在你实际打开过的出处里找到。
2. 只用原始研究论文（期刊页面、PMC 全文、bioRxiv）或其官方补充材料作为出处；百科、新闻和博客只能用来找线索，不能当出处。
3. 查不到的字段留空（不要写这个键），并在 `_gaps` 里写明缺什么。不确定的条目宁可整条放进 `_rejected` 并写明原因。
4. 年代用 BP（距 1950 年），整数。校准放射性碳年代写 `calibrated-14c`，直接测年写清楚测年对象；只引用论文给出的区间，不要自己换算出新数字。论文只给 cal BP 区间时，`older_bp` 取区间较老端，`younger_bp` 取较新端。论文给 "ka" 或 "years ago" 时如实换算为年并在 `date_text` 写明原文表述。
5. 坐标只用论文或补充表给出的遗址坐标（十进制度，经度在前）。论文没有坐标就不写 geometries，记入 `_gaps`。
6. 样本、遗址、考古文化、遗传人群、语言、族群身份要分开：本条只描述一个个体（样本），不要把它写成人群或文化。

## 每个条目的格式（数据库行形状）
参考同目录 `examples.json` 里的两个现成条目（遗址），本批条目改为 `kind: "ancient-sample"`：

```json
{
  "id": "ancient-sample-<样本名>",               // 小写字母、数字和连字符，以 ancient-sample- 开头
  "kind": "ancient-sample",
  "category_id": null,                           // 主程导入时指定
  "name": "<中文名>",                      // 中文名；无通行中文名就用音译并在 aliases 给原名
  "scientific_name": null,
  "summary": "一句中文摘要（不超过 60 字）。",
  "body": "两到四句中文正文：样本是什么、在哪里出土、怎样测年、基因组研究报告了什么。不要写论文以外的推论。",
  "older_bp": <较老端>,
  "younger_bp": <较新端>,
  "data": {
    "aliases": ["<英文原名>", "<论文中的样本编号>"],
    "date_text": "中文写明测年对象、方法和论文原文给出的区间。",
    "regions": ["<国家>", "<地区>"],
    "references": [
      {"citation": "作者 et al. (年). 题目. 期刊 卷, 页.", "url": "https://doi.org/…", "doi": "10.…"}
    ],
    "geometries": [
      {"role": "location", "name": "遗址中文名", "crs": "EPSG:4326", "coordinate_type": "modern",
       "geometry": {"type": "Point", "coordinates": [经度, 纬度]},
       "older_bp": <较老端>, "younger_bp": <较新端>, "date_note": "坐标出处（例如补充表 S1）。"}
    ],
    "ancient_sample": {"ageBasis": "calibrated-14c", "yDNA": "<论文给出的 Y 单倍群>", "mtDNA": "<论文给出的 mtDNA 单倍群>"}
  },
  "_evidence": [
    {"claim": "<一条可核对的陈述>", "doi": "<所据论文的 DOI，与 references 里的一致>", "url": "实际打开的网址", "locator": "页码、章节、图表编号或补充表编号", "quote": "原文的一小段英文原句（不超过 30 词）"}
  ]
}
```

- `ancient_sample.ageBasis` 只能取：radiometric、calibrated-14c、stratigraphic、modelled。`yDNA` / `mtDNA` 只写论文明确给出的单倍群；女性或未报告就不写该键。
- `_evidence` 必须覆盖：年代、单倍群、坐标、正文里的每一个事实。每条都有实际打开过的 url 和尽量精确的 locator。
- 文件顶层格式：`{"pack": "...", "entities": [...], "_rejected": [{"name": "...", "reason": "..."}], "_gaps": ["..."]}`。
- 用 UTF-8 写 JSON；写完后运行 `node D:/repo/homo/scripts/content/check-drafts.mjs <你的文件>`，修到它不报错为止。
