# ttl-game-manifests-cn

[TwintailLauncher](https://github.com/TwintailTeam/TwintailLauncher) 的**国服（中国大陆服）**第三方游戏清单仓库。

官方仓库 `TwintailTeam/game-manifests` 只包含国际服清单，本仓库用国服 HoYoPlay 公开 API 自动生成同构清单，使 TTL 能下载/更新/启动国服米哈游游戏。

## 支持游戏

| 清单 | 游戏 | 当前版本 |
|---|---|---|
| `hk4e_cn.json` | 原神 | 与国际服同步（API 实时获取） |
| `hkrpg_cn.json` | 崩坏：星穹铁道 | 同上 |
| `nap_cn.json` | 绝区零 | 同上 |
| `bh3_cn.json` | 崩坏3 | 同上 |

## 使用方法（TTL 内）

设置 → 清单仓库 → 添加第三方仓库，填入本仓库地址：

```
https://github.com/<user>/ttl-game-manifests-cn.git
```

TTL 要求第三方仓库 URL 为 `github.com/<user>/<repo>.git` 格式（代码按 `/` 切段解析）。

## 清单生成

```sh
cd scripts && node hoyo_cn_manifests.js          # 全新生成
cd scripts && node hoyo_cn_manifests.js append   # 追加模式（保留历史版本）
```

### 数据来源（均为米哈游公开 API，实测验证）

| 用途 | 端点 |
|---|---|
| 启动器配置+版本分支 | `hyp-api.mihoyo.com/hyp/hyp-connect/api/getGameComboInfo?launcher_id=jGHBHlcOq1&sub_channel=1&channel=1` |
| 背景图 | `.../getAllGameBasicInfo` |
| 图标 | `.../getGames` |
| sophon 构建 | `api-takumi.mihoyo.com/downloader/sophon_chunk/api/getBuild`（GET） |
| sophon 增量 | `api-takumi.mihoyo.com/downloader/sophon_chunk/api/getPatchBuild`（POST） |
| chunk CDN | `autopatchcn.yuanshen.com` / `autopatchcn.bhsr.com` / `autopatchcn.juequling.com` / `autopatchcn.bh3.com` |

国服与国际服的 sophon chunk 协议完全同构（manifest 为 zstd 压缩流，`encryption=0`），TTL 内置下载器无需改动即可下载组装。

## 与国际服清单的差异

- `biz` 后缀 `_cn`；国服崩3单区（无 region_code 拆分）
- `xxmi` 对绝区零关闭：TTL 代码中 xxmi 强制 `-use-d3d11` 的特判只匹配 `nap_global`，`nap_cn` 开启会在缺参数时注入 DX12 导致崩溃
- `telemetry_hosts` 为国服遥测域名（当前 TTL 版本不消费此字段，预留）
- 其余参数（runner 最低版本、noxalia/gamedrive 兼容标志、winetricks、FPS 选项）与国际服一致

## 已知限制 / 风险

- **运行时兼容性未经社区验证**：国服客户端是独立构建（`YuanShen.exe` 等，含 `HoYoKProtect.sys` 反作弊驱动），在 proton-cachyos 等 runner 下的启动表现需实测（国际服已由 TTL 验证免 jadeite 直跑）
- 历史版本仅从本仓库首次生成时的版本开始保留（append 模式可逐步积累）
- 仅 PC 国服；渠道服（B服等 channel_id 不同）未覆盖

## License

MIT
