# 数据库恢复后：生成并校验完整停库快照

状态（2026-12-08）：生产库 Neon 超出配额（HTTP 402），`/api/health` 为 503。`snapshot/` 目录里没有快照。**现在不要运行下面的命令**，等数据库恢复、用户同意后再做。本地只有 186 条实体的旧目录（`.local/catalogue-full.json`），不能拿来充当快照。

## 一条命令

```powershell
node scripts/snapshot.mjs; if ($?) { node scripts/snapshot-verify.mjs --min-entities 2337 }
```

也可以分两步：`npm run db:snapshot`，再 `npm run db:snapshot:verify -- --min-entities 2337`。

- `scripts/snapshot.mjs` 从 `.env.local` 读 `DATABASE_URL`，只读：目录索引、地图来源和全部正文各一次查询，与线上接口的回答逐字一致。有条目缺正文，或者读取期间有条目被改动，就拒绝写出。写出时先写到 `snapshot.tmp/`，完整后再替换 `snapshot/`。
- `scripts/snapshot-verify.mjs` 只读 `snapshot/`，不连数据库：清单完整且每个文件的字节数和 SHA-256 与清单一致；文件能解压；清单里的计数与文件一致；每个索引条目（分类除外）恰好有一篇正文，更新时间相同；地图来源不为空；`server/fallback.mjs` 接受这份快照，并能用它回答目录、地图来源和正文。`--min-entities` 防止把不完整的读取当成完整快照（上次完整回读是 2,337 条）。任何一项不通过都以退出码 1 结束。

## 顺序

1. 只做一次只读健康检查：`curl -s https://homo-teal.vercel.app/api/health`。返回 `{"status":"ok"}` 再继续；仍是 503 就停下，不要反复重试（每次重试都会唤醒计算）。
2. 运行上面的命令。生成大约要几秒到几十秒，取决于条目数；它会唤醒一次计算。
3. 校验通过后，看一眼 `snapshot/manifest.json` 的计数和生成时间，与 `docs/content-coverage.md` 的回读计数对照。
4. 是否提交 `snapshot/` 和部署，由用户决定。快照随代码部署后才会被 `server/fallback.mjs` 使用；内容更新后要重新生成，否则停库时会显示旧内容（页面会标明是快照和生成时间）。
5. 快照永远不写回数据库。

## 相关的、同样要等数据库恢复的事

- 清理线上不显示的数据：在另一个线程里进行，先备份、出清单、经确认才删。不要和生成快照混在一起做。
- `database/proposals/004_light_data.sql` 是否应用，仍待用户决定，见 [Neon 计算配额](neon-compute.md) 第 4 节。
