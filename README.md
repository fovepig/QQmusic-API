# QQMusicApi TypeScript

> QQ 音乐 API Node.js/TypeScript SDK + RESTful Web 服务  
> 自 Python 版 [QQMusicApi](https://github.com/luren-dc/QQMusicApi) 1:1 完整迁移

## 项目简介

**QQMusicApi** 是一个通过逆向工程 QQ 音乐客户端网络协议实现的 API 封装库，提供对 QQ 音乐后端服务的完整调用能力。本项目是从 Python 原版完整迁移到 **TypeScript** 的版本，功能无任何简化。

### 核心能力

- **94 个 API 方法**，覆盖歌曲、歌手、专辑、歌单、MV、歌词、搜索、排行榜、评论、推荐、用户、私信等 13 个业务模块
- **三种登录方式** — QQ 扫码 / 微信扫码 / 手机验证码
- **完整的加密体系** — zzc 签名、3DES QRC 歌词解密、QIMEI 设备指纹
- **异步分页框架** — 5 种策略（Page / Offset / Cursor / MultiField / BatchRefresh）
- **批量请求合并** — 自动分组 + HTTP/2 多路复用，最多 20 个请求合并为一个 HTTP 调用
- **Fastify Web 服务** — 34 个 REST 端点，内置缓存、CORS、速率限制
- **虚拟设备指纹** — 完整的 Android 设备模拟（IMEI、Android ID、QIMEI 等）

### 技术栈

| 层 | 技术 |
|----|------|
| 语言 | TypeScript (strict mode) |
| HTTP 客户端 | undici (HTTP/2 multiplexing) |
| 数据校验 | Zod |
| Web 框架 | Fastify v5 |
| 包管理 | pnpm workspace (monorepo) |
| 加密 | Node.js crypto (SHA1/MD5/AES/RSA) |
| MQTT | mqtt.js v5 (移动端扫码登录) |
| 日志 | Pino |

---

## 快速开始

### 环境要求

- **Node.js** >= 18.0.0
- **pnpm** >= 9.0.0

### 安装与启动

```bash
# 1. 克隆项目
git clone https://github.com/your-org/qqmusic-api-ts.git
cd qqmusic-api-ts

# 2. 安装依赖
pnpm install

# 3. 构建（编译 TypeScript）
pnpm build

# 4. 启动开发服务器（热重载）
pnpm dev
```

启动后访问 `http://127.0.0.1:8899`，看到以下响应即表示成功：

```json
{"code":0,"msg":"ok","data":{"status":"ok","version":"0.6.7"}}
```

### 配置

编辑 `packages/web/config.toml`：

```toml
[server]
host = "127.0.0.1"
port = 8899          # 服务端口

[cache]
ttl = 60             # 缓存秒数
backend = "memory"   # memory 或 redis

[security]
enabled = false      # 是否启用速率限制
rate_limit_capacity = 60
rate_limit_window = 60
```

### 生产模式启动

```bash
pnpm build
pnpm --filter @qqmusic-api/web start
```

---

## 项目结构

```
qqmusic-api-ts/
├── packages/
│   ├── sdk/                     # QQ 音乐 API SDK
│   │   └── src/
│   │       ├── index.ts         # 公开 API 导出
│   │       ├── core/            # 核心框架
│   │       │   ├── client.ts    # HTTP 客户端（中央调度器）
│   │       │   ├── request.ts   # Request 描述符（可 await 的声明式请求）
│   │       │   ├── pagination.ts # 分页引擎（5 种策略）
│   │       │   ├── versioning.ts # 版本策略（Android/Desktop/Web）
│   │       │   └── exceptions.ts # 异常体系（17 个异常类）
│   │       ├── algorithms/      # 加密算法
│   │       │   ├── sign.ts      # zzc 签名
│   │       │   └── tripledes.ts # 3DES（QRC 歌词解密）
│   │       ├── utils/           # 工具
│   │       │   ├── common.ts    # hash33, guid, searchID
│   │       │   ├── device.ts    # 虚拟设备指纹管理
│   │       │   ├── qimei.ts     # QIMEI 设备 ID 获取
│   │       │   └── mqtt.ts      # MQTT 5.0 客户端
│   │       ├── models/          # Zod 数据模型（18 个文件）
│   │       └── modules/         # API 模块（13 个模块，94 个方法）
│   │           ├── song.ts      # 歌曲（13 方法）
│   │           ├── singer.ts    # 歌手（9 方法）
│   │           ├── search.ts    # 搜索（5 方法）
│   │           ├── login.ts     # 登录（9 方法）
│   │           └── ...          # 其他 9 个模块
│   └── web/                     # Fastify Web 层
│       ├── config.toml          # 服务器配置
│       └── src/
│           ├── index.ts         # 入口
│           ├── app.ts           # Fastify 应用工厂
│           ├── core/            # 缓存、认证、凭证存储、安全中间件
│           └── routes/          # 路由声明（34 个端点）
```

---

## SDK 使用

### 快速示例

```typescript
import { Client, SongFileType, Credential } from "@qqmusic-api/sdk";

// 创建客户端
const client = new Client({
  // credential: yourCredential,  // 可选：登录凭证
  // platform: "android",           // 可选：平台（默认 android）
  // devicePath: "./device.json",   // 可选：设备持久化路径
});

// ── 搜索 ─────────────────────────────────
const hotkeys = await client.search.getHotkey();
const result = await client.search.generalSearch("周杰伦", 1, 20);

// ── 歌曲详情 ─────────────────────────────
const detail = await client.song.getDetail("002J4UUk29y8BY");
const urls = await client.song.getSongUrls([
  { mid: "002J4UUk29y8BY", fileType: SongFileType.MP3_320 }
]);

// ── 获取歌词（自动解密 QRC）────────────────
const lyric = await client.lyric.getLyric("002J4UUk29y8BY", true, true, false);

// ── 歌手信息 ─────────────────────────────
const singer = await client.singer.getInfo("0025NhlN2yWrP4");
const singerAlbums = await client.singer.getAlbumList("0025NhlN2yWrP4", 20, 1);

// ── 专辑 ─────────────────────────────────
const album = await client.album.getDetail("003sN3Yn26ufMU");

// ── 排行榜 ───────────────────────────────
const categories = await client.top.getCategory();
const chart = await client.top.getDetail(26, 20, 1);

// ── 推荐 ─────────────────────────────────
const feed = await client.recommend.getHomeFeed();
const newSongs = await client.recommend.getRecommendNewSong();

// ── 歌单 ─────────────────────────────────
const playlist = await client.songlist.getDetail(123456);

// ── MV ───────────────────────────────────
const mv = await client.mv.getDetail(["r0012vpt9oc"]);
const mvUrls = await client.mv.getMvUrls(["r0012vpt9oc"]);

// ── 评论 ─────────────────────────────────
const count = await client.comment.getCommentCount(102065756);
const hotComments = await client.comment.getHotComments(102065756, 1, 20);

// ── 分页遍历 ─────────────────────────────
for await (const page of client.singer.getSongsList("0025NhlN2yWrP4", 20, 1)) {
  console.log(page);
}

// ── 批处理（自动合并请求）─────────────────
const results = await client.gather([
  client.song.getDetail("001ABC"),
  client.song.getDetail("002DEF"),
  client.song.getDetail("003GHI"),
]);

// 关闭连接
await client.close();
```

### 歌曲文件类型

```typescript
import { SongFileType, EncryptedSongFileType, SpecialSongFileType } from "@qqmusic-api/sdk";

// 普通文件
SongFileType.MP3_128   // 标准音质
SongFileType.MP3_320   // HQ 高品质
SongFileType.FLAC      // SQ 无损
SongFileType.MASTER    // 臻品母带
SongFileType.ATMOS_2   // 臻品音质 2.0
SongFileType.DTS_X     // DTS:X 环绕声
// ... 等 17 种格式

// 加密文件（需要登录凭证）
EncryptedSongFileType.MASTER   // 加密臻品母带
EncryptedSongFileType.FLAC     // 加密无损

// 特殊文件
SpecialSongFileType.TRY        // 试听
SpecialSongFileType.ACCOM      // 伴奏
SpecialSongFileType.PIANO      // AI 钢琴演奏
// ... 等 15 种特殊类型
```

---

## Web API 端点文档

服务地址: `http://127.0.0.1:8899`

所有成功响应格式:

```json
{ "code": 0, "msg": "ok", "data": { ... } }
```

所有错误响应格式:

```json
{ "code": -1, "msg": "错误描述", "data": null }
```

### 歌曲

| 方法 | 路径 | 参数 | 缓存 | 说明 |
|------|------|------|------|------|
| GET | `/song/detail` | `id` 或 `mid` | 60s | 获取歌曲详情 |
| GET | `/song/urls` | `mid`, `type`(flac/320/128) | 300s | 获取播放链接 |
| GET | `/song/similar` | `id` | 60s | 获取相似歌曲 |
| GET | `/song/related-songlist` | `id` | 60s | 歌曲相关歌单 |
| GET | `/song/related-mv` | `id` | 60s | 歌曲相关 MV |
| GET | `/song/other-version` | `id` 或 `mid` | 60s | 歌曲其他版本 |
| POST | `/song/query` | `{"ids":[1,2]}` 或 `{"mids":["a","b"]}` | 600s | 批量查询歌曲 |
| GET | `/song/cdn` | — | 300s | CDN 调度信息 |
| GET | `/song/fav-num` | `ids`（逗号分隔） | 600s | 歌曲收藏数 |

### 歌手

| 方法 | 路径 | 参数 | 缓存 | 说明 |
|------|------|------|------|------|
| GET | `/singer/list` | `area`, `sex`, `genre` | 300s | 歌手分类列表 |
| GET | `/singer/list-index` | `area`, `sex`, `genre`, `index`, `page`, `num` | 300s | 按字母索引 |
| GET | `/singer/info` | `mid` | 600s | 歌手主页信息 |
| GET | `/singer/tab-detail` | `mid`, `tab`, `page`, `num` | 300s | 歌手标签页详情 |
| GET | `/singer/desc` | `mids`（逗号分隔） | 600s | 批量歌手描述 |
| GET | `/singer/similar` | `mid`, `n` | 300s | 相似歌手 |
| GET | `/singer/songs` | `mid`, `page`, `num` | 300s | 歌手歌曲列表 |
| GET | `/singer/albums` | `mid`, `page`, `num` | 300s | 歌手专辑列表 |
| GET | `/singer/mvs` | `mid`, `page`, `num` | 300s | 歌手 MV 列表 |

### 搜索

| 方法 | 路径 | 参数 | 缓存 | 说明 |
|------|------|------|------|------|
| GET | `/search/hotkey` | — | 60s | 热搜关键词 |
| GET | `/search/complete` | `q` | 60s | 搜索自动补全 |
| GET | `/search/general` | `q`, `page`, `num` | 60s | 综合搜索 |
| GET | `/search/by-type` | `q`, `type`, `page`, `num` | 60s | 分类搜索 |

> `type` 值: 0=歌曲, 1=歌手, 2=专辑, 3=歌单, 4=MV, 7=歌词, 8=用户, 15=长音频, 18=音频

### 排行榜

| 方法 | 路径 | 参数 | 缓存 | 说明 |
|------|------|------|------|------|
| GET | `/top/category` | — | 60s | 排行榜分类 |
| GET | `/top/detail` | `id`, `page`, `num` | 60s | 排行榜详情 |

### 歌词

| 方法 | 路径 | 参数 | 缓存 | 说明 |
|------|------|------|------|------|
| GET | `/lyric` | `id` 或 `mid`, `qrc`, `trans`, `roma` | 300s | 获取歌词 |

> `qrc=1` 逐字歌词, `trans=1` 翻译, `roma=1` 罗马音

### MV

| 方法 | 路径 | 参数 | 缓存 | 说明 |
|------|------|------|------|------|
| GET | `/mv/detail` | `vids`（逗号分隔） | 300s | MV 详情 |
| GET | `/mv/urls` | `vids`（逗号分隔） | 300s | MV 播放地址 |

### 专辑

| 方法 | 路径 | 参数 | 缓存 | 说明 |
|------|------|------|------|------|
| GET | `/album/detail` | `id` 或 `mid` | 300s | 专辑详情 |
| GET | `/album/songs` | `id` 或 `mid`, `page`, `num` | 300s | 专辑歌曲列表 |

### 歌单

| 方法 | 路径 | 参数 | 缓存 | 说明 |
|------|------|------|------|------|
| GET | `/songlist/detail` | `id`, `page`, `num` | 300s | 歌单详情 |

### 评论

| 方法 | 路径 | 参数 | 缓存 | 说明 |
|------|------|------|------|------|
| GET | `/comment/count` | `id`（歌曲ID） | 60s | 评论数 |
| GET | `/comment/hot` | `id`, `page`, `size` | 60s | 热门评论 |
| GET | `/comment/new` | `id`, `page`, `size` | 60s | 最新评论 |
| GET | `/comment/recommend` | `id`, `page`, `size` | 60s | 推荐评论 |

### 推荐

| 方法 | 路径 | 参数 | 缓存 | 说明 |
|------|------|------|------|------|
| GET | `/recommend/home-feed` | `page` | 60s | 首页推荐流 |
| GET | `/recommend/guess` | — | 60s | 猜你喜欢 |
| GET | `/recommend/songlist` | `page`, `num` | 60s | 推荐歌单 |
| GET | `/recommend/newsong` | — | 60s | 新歌推荐 |

### 用户

| 方法 | 路径 | 参数 | 缓存 | 说明 |
|------|------|------|------|------|
| GET | `/user/homepage` | `uin` | 60s | 用户主页 |
| GET | `/user/created-songlist` | `uin` | 60s | 创建的歌单 |
| GET | `/user/fav-song` | `uin`, `page`, `num` | 60s | 收藏歌曲 |
| GET | `/user/fav-songlist` | `uin`, `page`, `num` | 60s | 收藏歌单 |
| GET | `/user/fav-album` | `uin`, `page`, `num` | 60s | 收藏专辑 |
| GET | `/user/music-gene` | `uin` | 60s | 音乐基因 |

---

## 配置

### 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `SERVER_HOST` | 监听地址 | `127.0.0.1` |
| `SERVER_PORT` | 监听端口 | `8899` |
| `LOG_LEVEL` | 日志级别 | `info` |
| `REDIS_URL` | Redis 连接地址 | `redis://localhost:6379` |

### config.toml

```toml
[log]
mode = "console"        # console / file / both
level = "info"           # trace / debug / info / warn / error
file_path = "./data/logs/qqmusic-api.log"

[server]
host = "127.0.0.1"
port = 8899
workers = 1

[cache]
ttl = 60                 # 全局缓存 TTL（秒）
memory_max_size = 1024   # 内存 LRU 最大条目数
backend = "memory"       # memory / redis
redis_url = "redis://localhost:6379"
redis_prefix = "qqmusic:"

[security]
enabled = false          # 启用速率限制
ip_list_mode = "allowlist"
ip_list = ["127.0.0.1"]
rate_limit_capacity = 60
rate_limit_window = 60
concurrency_limit = 100
cors_origins = ["*"]

[credential]
enabled = false          # 启用凭证池（需 SQLite）
store_path = "./data/credentials.sqlite3"
```

---

## 开发

```bash
# 类型检查
pnpm typecheck

# 运行测试
pnpm test

# 单独构建 SDK
pnpm --filter @qqmusic-api/sdk build

# 单独构建 Web
pnpm --filter @qqmusic-api/web build

# 清理构建产物
pnpm clean
```

---

## License

MIT
