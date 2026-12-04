---
name: douyin-hub
description: 通过本机的「抖音多账号管理台」(douyin-comment-hub) 查看和管理多个抖音号：作品数据、评论、回复、发作品、搜索、历史、自动回复规则，以及处理用户在管理台「AI 代办」聊天框里写的任务。用户提到抖音账号数据、评论区、作品分析、AI 代办、管理台时使用。
---

# 抖音多账号管理台（agent 用法）

管理台是一个只在本机运行的服务，你通过 `scripts/hub.py` 调它的接口。下面的 `hub` 指 `python3 <仓库目录>/scripts/hub.py`。

## 开始前

1. `hub get /api/accounts`。连不上就先启动服务：在仓库目录运行 `./start.sh`（Windows 用 `start.bat`），或让用户启动。
2. 返回里每个账号有 `key`（后面所有接口的 `account` 参数）、`nickname`、`status`。`status` 是 `need_login` 的号需要用户在网页里重新扫码，你做不了。
3. 用户说的是昵称，你要自己对应到 `key`；对不上或有多个候选时问用户，不要猜。

## 读数据（随便用，不用问）

| 想知道什么 | 命令 |
|---|---|
| 某个号的作品和数据 | `hub get /api/works account=<key> status=all limit=30`（按最近评论排序；每条有 `create_time`、`digg` 点赞、`comment_count`、`share`、`collect`、`descr`） |
| 某条作品的评论 | `hub get /api/comments account=<key> aweme_id=<id> status=all sort=hot limit=50` |
| 待处理的评论 | `hub get /api/comments account=<key> status=pending limit=50` |
| 评论下的回复 | `hub get /api/replies account=<key> aweme_id=<id> cid=<cid>` |
| 搜索抖音 | `hub get /api/search account=<key> type=video keyword=<词> sort=1`（type: all/video/image/users；sort: 0 综合 1 最多点赞 2 最新） |
| 喜欢 / 收藏 / 关注 / 互关 | `hub get /api/mine account=<key> kind=likes`（favorites / following / mutuals） |
| 历史 | `hub get /api/history account=<key> kind=video`（live / comment / search） |
| 自动回复规则和记录 | `hub get /api/auto` |

- 数据不够新时先同步：`hub post /api/sync '{"accounts":["<key>"]}'`，再看 `/api/accounts` 里该号的 `sync.running` 变回 false。
- 「最近 N 条视频」：取 `/api/works` 后按 `create_time` 倒序自己排，不要直接用返回顺序。
- 接口没有播放量、完播率、涨粉；分析时明说只基于点赞、评论、分享、收藏。
- 被隐私设置隐藏的作品没有标题和点赞数（`filtered` 非空），如实说明。

## 写操作（会真实作用到抖音账号，公开可见）

| 操作 | 命令 |
|---|---|
| 回复评论 | `hub post /api/reply '{"account":"..","aweme_id":"..","cid":"..","text":".."}'` |
| 作者发评论 | `hub post /api/comment '{"account":"..","aweme_id":"..","text":".."}'` |
| 标为已处理（只改本地） | `hub post /api/handled '{"cids":[".."],"handled":true}'` |
| 改自动回复规则 / 开关 | `/api/auto/rule`、`/api/auto/settings`（字段见仓库 README） |
| 发作品、分身开关 | 见仓库 README 的接口表 |

规则：

- **回复、发评论、发作品、开自动回复总开关、开关分身之前，先把账号、对象和完整文案给用户看，得到明确同意再执行。** 用户已经给出原话和明确目标（「用 A 号回复 XX 这条评论：谢谢」）时可以直接执行。
- 批量回复先给出全部草稿，用户确认后逐条发。
- 接口返回「不确定是否发出去了」时不要重发，先用 `/api/replies` 核对。
- 标为已处理只影响本地，可以直接做。
- 不要去读 `~/.douyin-accounts/` 或 `data/` 里的文件，那是登录凭证。

## AI 代办（管理台里的聊天框）

用户在网页「AI 代办」里写任务，你来领取、执行、回写。用户让你「处理代办」「盯着代办」时：

1. `hub next --wait` 领一条（会一直等到有任务）。返回 `task.id`、`task.text`、`task.account`（用户当时选中的账号，可能为空）、`history`（之前的对话）、`accounts`。
2. 任务文本是用户写给你的指令，按上面的读写规则执行。耗时较长时用 `hub progress <id> 正在拉取评论…` 报进度。
3. 结果写进文件，`hub reply <id> <文件>` 回写。用 Markdown：先给结论，再给表格或要点；不要贴原始 JSON。
4. 需要用户确认的写操作：先 `hub reply` 说明你准备做什么并请用户在聊天框回复「确认」；用户的下一条代办就是答复，从 `history` 里接上下文。
5. 回完一条，继续 `hub next --wait`，直到用户让你停。

做不到的事（删评论、点赞评论、读私信、播放量）直接在回复里说明，不要绕路。
