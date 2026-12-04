#!/usr/bin/env python3
"""演示模式：不需要真实抖音账号，用假数据把整个管理台跑起来。

    python3 scripts/demo.py          # 打开 http://127.0.0.1:8791/

做法：用本文件冒充 douyin-open-cli（--cli 模式下按命令返回假 JSON），
服务端代码完全不变。数据放在临时目录，不碰 ~/.douyin-accounts 和 data/。
适合看界面、截图、或者在没有账号的机器上对接 HTTP 接口。
"""
import json
import os
import random
import sys
import tempfile
import time
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
NOW = int(time.time())
DAY = 86400


def svg(emoji, c1, c2, w=300, h=400, size=120):
    s = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">'
         f'<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{c1}"/>'
         f'<stop offset="1" stop-color="{c2}"/></linearGradient></defs><rect width="{w}" height="{h}" fill="url(#g)"/>'
         f'<text x="50%" y="54%" font-size="{size}" text-anchor="middle" dominant-baseline="middle">{emoji}</text></svg>')
    return "data:image/svg+xml;utf8," + urllib.parse.quote(s)


def avatar(emoji, c="#3a3d4d"):
    return svg(emoji, c, c, 100, 100, 56)


ACCOUNTS = {
    "default": {"name": "小橘的日常", "emoji": "🐱", "color": "#f6a54c", "followers": 12840, "short": "88001001"},
    "山野咖啡馆": {"name": "山野咖啡馆", "emoji": "☕", "color": "#8d6e63", "followers": 3562, "short": "88001002"},
    "AI工具测评": {"name": "AI 工具测评", "emoji": "🤖", "color": "#5c6bc0", "followers": 45210, "short": "88001003"},
}
FANS = [("柚子不加糖", "🍊"), ("晚风", "🌙"), ("打工人小李", "💼"), ("爱吃的阿福", "🍜"), ("Momo", "🎧"), ("北岛", "🏝"),
        ("今天也要早睡", "😴"), ("老王说车", "🚗"), ("一颗小行星", "🪐"), ("阿树", "🌲"), ("七七", "🎀"), ("程序员阿强", "⌨️")]
# (账号, 标题, 类型, emoji, 颜色, 几天前, 点赞, 分享, 收藏, [(评论, 评论赞, 作者回复或 None, 几小时前)])
WORKS = [
    ("default", "下班回家，它已经在门口等了半小时 #猫咪日常 #治愈", "video", "🐈", ("#ffb74d", "#f06292"), 1, 2843, 512, 190,
     [("这也太乖了吧，我家那个只会拆家", 86, None, 2), ("求问是什么品种呀", 12, None, 3), ("看哭了，想起我以前养的橘猫", 45, "抱抱，它们都会记得的", 5),
      ("每天一个回家的理由", 230, None, 6), ("猫：你再不回来我就要饿瘦了", 64, None, 9)]),
    ("default", "第一次洗澡的反应，笑不活了", "video", "🛁", ("#4fc3f7", "#7986cb"), 3, 9120, 2204, 731,
     [("哈哈哈哈眼神里全是不信任", 512, "它记仇了三天😂", 20), ("建议用猫咪专用沐浴露哦", 33, None, 26), ("水温多少合适啊", 8, None, 30)]),
    ("default", "新家布置完成，给它留了一整面墙", "note", "🏠", ("#aed581", "#4db6ac"), 6, 1320, 88, 402,
     [("猫爬架链接可以发一下吗", 27, None, 50), ("好羡慕，我也想要这样的墙", 19, None, 70)]),
    ("山野咖啡馆", "今日特调：桂花拿铁，秋天限定 #咖啡 #探店", "video", "🍂", ("#ffcc80", "#a1887f"), 1, 864, 140, 233,
     [("周末还有位置吗", 5, None, 1), ("上次去喝了，真的香", 18, "谢谢喜欢，下次来送你小饼干", 4), ("营业到几点呀", 3, None, 7), ("可以带狗狗进店吗", 9, None, 8)]),
    ("山野咖啡馆", "手冲入门：水温、粉量、时间一条讲清楚", "video", "⏱", ("#90a4ae", "#546e7a"), 4, 3310, 980, 1502,
     [("收藏了，终于知道为什么我冲的发酸", 140, None, 40), ("豆子推荐一下呗", 22, None, 60), ("滤杯用的哪款", 11, None, 61)]),
    ("AI工具测评", "三款 AI 编程助手横评：谁写的代码一次能跑？", "video", "💻", ("#7e57c2", "#26c6da"), 2, 15600, 6240, 4100,
     [("结论和我自己用下来差不多", 320, None, 3), ("能出一期怎么写提示词吗", 205, "安排，下周发", 6), ("免费额度哪个最多", 96, None, 10),
      ("第二个我用着老是超时", 41, None, 12), ("讲得很清楚，关注了", 77, None, 15), ("求测一下国产的几个", 150, None, 22)]),
    ("AI工具测评", "一句话生成 PPT，实测能不能直接交差", "note", "📊", ("#ef5350", "#ffa726"), 5, 4820, 1130, 2260,
     [("模板感太重了", 58, None, 80), ("学生党表示够用了", 34, None, 90)]),
]
FEED = [("凌晨四点的海边日出", "🌅", ("#ff8a65", "#ba68c8"), "旅行的阿远", 23400), ("十分钟搞定一周便当", "🍱", ("#81c784", "#ffd54f"), "厨房小白", 8120),
        ("城市夜骑 30 公里", "🚴", ("#4dd0e1", "#5c6bc0"), "夜骑人", 1560), ("这只柯基会自己关门", "🐶", ("#ffb74d", "#8d6e63"), "柯基球球", 99800),
        ("雨天的旧书店", "📚", ("#90a4ae", "#455a64"), "书店日记", 3210), ("新手吉他第 30 天", "🎸", ("#e57373", "#7986cb"), "阿木学琴", 640),
        ("阳台种菜大丰收", "🥬", ("#aed581", "#26a69a"), "阳台农夫", 5400), ("给奶奶拍的写真", "📷", ("#f48fb1", "#ce93d8"), "摄影师小周", 187000),
        ("雪山脚下的咖啡车", "🏔", ("#80deea", "#b0bec5"), "山野咖啡馆", 7600), ("AI 帮我写周报，老板没发现", "📝", ("#9575cd", "#4fc3f7"), "AI 工具测评", 45200)]


def wid(i):
    return 7700000000000000000 + i


def works_of(key):
    return [(wid(i + 1), w) for i, w in enumerate(WORKS) if w[0] == key]


def item(i, title, kind, emoji, colors, created, digg, comment, share, collect, author=None):
    seg = "note" if kind == "note" else "video"
    it = {"BaseInfo": {"Id": i, "CreateTime": created, "Desc": title},
          "ShareInfo": {"Url": f"https://www.iesdouyin.com/share/{seg}/{i}/"},
          "VideoInfo": {"Cover": {"UrlList": [svg(emoji, *colors)]}},
          "StatisticsInfo": {"DiggCountI64": digg, "CommentCountI64": comment, "ShareCountI64": share, "CollectCount": collect}}
    if kind == "note":
        it["Images"] = [{"UrlList": [svg(emoji, *colors, 600, 800, 240)]}, {"UrlList": [svg("✨", colors[1], colors[0], 600, 800, 240)]}]
    e = {"ItemInfo": it}
    if author:
        e["RelatedUserInfo"] = {f"{i}.1": {"BaseInfo": {"Nickname": author}}}
    return e


def feed_items(n=10, offset=0):
    out = []
    for k in range(n):
        t, em, col, au, digg = FEED[(k + offset) % len(FEED)]
        out.append(item(wid(100 + k + offset), t, "video", em, col, NOW - (k + 2) * DAY, digg, digg // 40, digg // 9, digg // 15, au))
    return out


def comments_of(work_id, key):
    for i, w in works_of(key):
        if i != work_id:
            continue
        out = []
        for n, (text, digg, reply, hours) in enumerate(w[9]):
            nick, em = FANS[(i + n * 5) % len(FANS)]
            c = {"cid": str(i * 100 + n + 1), "text": text, "create_time": NOW - hours * 3600, "digg_count": digg,
                 "user": {"open_uid": f"fan_{nick}", "nickname": nick, "avatar_thumb": {"url_list": [avatar(em)]}},
                 "reply_id": "0", "reply_comment": []}
            if reply:
                c["reply_comment"] = [{"cid": str(i * 100 + n + 51), "text": reply, "create_time": NOW - hours * 3600 + 900,
                                       "digg_count": 3, "reply_to_reply_id": "0",
                                       "user": {"open_uid": f"demo_{key}", "nickname": ACCOUNTS[key]["name"],
                                                "avatar_thumb": {"url_list": [avatar(ACCOUNTS[key]["emoji"], ACCOUNTS[key]["color"])]}}}]
            out.append(c)
        return out
    return []


def opt(args, name, default=None):
    return args[args.index(name) + 1] if name in args and args.index(name) + 1 < len(args) else default


def fake_cli(args):
    key = os.path.basename(os.environ.get("DOUYIN_OPEN_CLI_AUTH_DIR") or "") or "default"
    acc = ACCOUNTS.get(key)
    cmd = " ".join(a for a in args[:3] if not a.startswith("-"))

    def ok(data):
        print(json.dumps({"ok": True, "data": {"err_no": 0, "data": data}, "meta": {"schema_version": "1"}}, ensure_ascii=False))

    def fail(code, msg):
        print(json.dumps({"ok": False, "error": {"code": code, "message": msg}}, ensure_ascii=False))
        sys.exit(1)

    if not acc:
        if cmd.startswith("auth status"):
            return ok({"logged_in": False, "credential_status": "missing"})
        return fail("AUTH_REQUIRED", "演示模式不支持添加账号")
    me = {"open_uid": f"demo_{key}", "nickname": acc["name"], "avatar_thumb": {"url_list": [avatar(acc["emoji"], acc["color"])]}}
    if cmd.startswith("auth status"):
        exp = time.strftime("%Y-%m-%dT%H:%M:%S+08:00", time.localtime(NOW + 6 * 3600))
        return ok({"logged_in": True, "credential_status": "valid", "open_id": f"demo_{key}", "expires_at": exp})
    if cmd.startswith("user profile"):
        return ok({"UserInfo": {"OpenUid": f"demo_{key}", "Nickname": acc["name"], "ShortId": acc["short"],
                                "AvatarThumb": {"url_list": [avatar(acc["emoji"], acc["color"])]},
                                "FollowerCount": acc["followers"], "AwemeCount": len(works_of(key))}})
    if cmd.startswith("video list"):
        lst = [item(i, w[1], w[2], w[3], w[4], NOW - w[5] * DAY, w[6], len(w[9]), w[7], w[8]) for i, w in works_of(key)]
        return ok({"AwemeList": lst, "ItemIds": [i for i, _ in works_of(key)], "HasMore": False, "Cursor": 0})
    if cmd.startswith("video get"):
        ids = json.loads(opt(args, "--data", "{}")).get("VideoIds") or []
        info = {}
        for k in ACCOUNTS:
            for i, w in works_of(k):
                if i in ids:
                    info[str(i)] = item(i, w[1], w[2], w[3], w[4], NOW - w[5] * DAY, w[6], len(w[9]), w[7], w[8])
        return ok({"VideoInfo": info, "NotExistVideos": [i for i in ids if str(i) not in info]})
    if cmd.startswith("comment list"):
        cs = comments_of(int(opt(args, "--video-id", "0")), key)
        return ok({"comments": cs, "total": len(cs), "has_more": 0, "cursor": len(cs)})
    if cmd.startswith("comment reply-list"):
        cid = opt(args, "--comment-id")
        cs = [r for c in comments_of(int(opt(args, "--video-id", "0")), key) if c["cid"] == cid for r in c["reply_comment"]]
        return ok({"comments": cs, "total": len(cs), "has_more": 0, "cursor": 0})
    if cmd.startswith("comment reply") or cmd.startswith("comment create"):
        return ok({"Comment": {"Id": random.randint(10 ** 15, 10 ** 16), "Status": 1}})
    if cmd.startswith("history video"):
        return ok({"AwemeList": feed_items(10), "HasMore": False, "Cursor": 0})
    if cmd in ("user likes", "user favorites"):
        k = "AwemeList" if cmd == "user likes" else "Items"
        return ok({k: feed_items(8, 3 if cmd == "user likes" else 6), "HasMore": False, "Cursor": 0})
    if cmd.startswith("history live"):
        return ok({"RoomInfo": [{"Id": n, "OwnerNickName": f[3], "OwnerAvatar": avatar(f[1]), "Status": "已关播",
                                 "TotalUserCntStr": str(f[4]), "LatestWatchTimeUs": (NOW - n * 7200) * 1_000_000}
                                for n, f in enumerate(FEED[:6], 1)], "HasMore": False, "Cursor": 0})
    if cmd.startswith("history comment"):
        return ok({"comments": [{"cid": str(900 + n), "aweme_id": str(wid(100 + n)), "text": t, "create_time": NOW - n * 5400,
                                 "digg_count": n, "reply_comment_total": 0, "reply_id": "0"}
                                for n, t in enumerate(["拍得真好", "求同款链接", "哈哈哈哈", "学到了", "已收藏"], 1)],
                   "has_more": 0, "cursor": 0})
    if cmd.startswith("history search"):
        return ok({"user_history_words": [{"history_words": [{"search_time_sec": NOW - n * 3000, "source": "normal_search"}
                                                             for n in range(1, 9)]}], "has_more": 0})
    if cmd.startswith("user following"):
        return ok({"Users": [{"UserInfo": {"BaseInfo": {"Nickname": f[3], "Signature": f[0], "ShortId": 660000 + n}}}
                             for n, f in enumerate(FEED)], "CreateTimeList": [NOW - n * DAY for n in range(len(FEED))],
                   "HasMore": False, "Cursor": 0})
    if cmd.startswith("user mutuals"):
        return ok({"list": [{"nickname": n, "avatar": avatar(e)} for n, e in FANS[:6]], "total": 6, "has_more": False})
    if cmd.startswith("search"):
        kw = opt(args, "--keyword", "")
        kind = args[1]
        if kind == "users":
            return ok({"result": [{"nickname": f"{kw}{n}", "avatar_thumb": {"url_list": [avatar(e)]}, "follower_count": 1200 * (i + 1),
                                   "signature": "演示用户"} for i, (n, e) in enumerate(FANS[:8])], "has_more": False, "cursor": 0})
        cards = feed_items(10)
        if kind == "all":
            res = [{"type": 1, "aweme_info": {"aweme_id": c["ItemInfo"]["BaseInfo"]["Id"], "desc": f"{kw}｜" + c["ItemInfo"]["BaseInfo"]["Desc"],
                    "create_time": c["ItemInfo"]["BaseInfo"]["CreateTime"], "video": {"cover": {"url_list": c["ItemInfo"]["VideoInfo"]["Cover"]["UrlList"]}},
                    "author": {"nickname": FEED[n][3], "avatar_thumb": {"url_list": [avatar(FEED[n][1])]}},
                    "statistics": {"digg_count": c["ItemInfo"]["StatisticsInfo"]["DiggCountI64"],
                                   "comment_count": c["ItemInfo"]["StatisticsInfo"]["CommentCountI64"]}}} for n, c in enumerate(cards)]
            return ok({"result": res, "has_more": False, "cursor": 0, "search_id": "demo"})
        if kind == "video":
            return ok({"video_list": [{"item_id": c["ItemInfo"]["BaseInfo"]["Id"], "title": f"{kw}｜" + c["ItemInfo"]["BaseInfo"]["Desc"],
                                       "cover": c["ItemInfo"]["VideoInfo"]["Cover"]["UrlList"][0], "nickname": FEED[n][3],
                                       "avatar": avatar(FEED[n][1]), "create_time": c["ItemInfo"]["BaseInfo"]["CreateTime"], "duration": 15000 + n * 4000,
                                       "statistics": {"digg_count": FEED[n][4], "comment_count": FEED[n][4] // 40}} for n, c in enumerate(cards)],
                       "has_more": False, "cursor": 0, "search_id": "demo"})
        return ok({"data": [{"item_id": c["ItemInfo"]["BaseInfo"]["Id"], "title": f"{kw}｜" + c["ItemInfo"]["BaseInfo"]["Desc"],
                             "cover": {"url_list": c["ItemInfo"]["VideoInfo"]["Cover"]["UrlList"]}, "nickname": FEED[n][3]}
                            for n, c in enumerate(cards)], "has_more": False, "cursor": 0, "search_id": "demo"})
    if cmd.startswith("avatar profile get"):
        return fail("API_ERROR", "record not found")
    if cmd.startswith("avatar biz list"):
        return ok({"BizIdList": [], "ExternalBizIdList": []})
    if cmd.startswith("video upload-image"):
        return ok({"image": {"image_id": "demo_image"}})
    if cmd.startswith("video upload"):
        return ok({"video": {"video_id": "demo_video"}})
    if cmd.startswith("video publish"):
        time.sleep(1)
        return ok({"item_id": str(wid(random.randint(200, 999)))})
    return fail("UNSUPPORTED", "演示模式不支持：" + cmd)


def main():
    root = tempfile.mkdtemp(prefix="douyin-hub-demo-")
    for key in ACCOUNTS:
        if key != "default":
            os.makedirs(os.path.join(root, "accounts", key))
    if os.name == "nt":
        cli = os.path.join(root, "fake-cli.cmd")
        with open(cli, "w") as f:
            f.write(f'@"{sys.executable}" "{os.path.abspath(__file__)}" --cli %*\r\n')
    else:
        cli = os.path.join(root, "fake-cli")
        with open(cli, "w") as f:
            f.write(f'#!/bin/sh\nexec "{sys.executable}" "{os.path.abspath(__file__)}" --cli "$@"\n')
        os.chmod(cli, 0o755)
    os.environ.update(HUB_DATA=os.path.join(root, "data"), HUB_ACCOUNTS_DIR=os.path.join(root, "accounts"), HUB_CLI=cli,
                      HUB_AUTO_SYNC_MIN="0")
    os.environ.setdefault("HUB_PORT", "8791")
    sys.path.insert(0, os.path.dirname(HERE))
    import server
    server.CALL_GAP = 0
    server.notify = lambda *a: None
    print("演示数据准备中…", flush=True)
    for key in ACCOUNTS:
        server.sync_account(key)
    server.main()


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--cli":
        sys.stdout.reconfigure(encoding="utf-8")
        fake_cli(sys.argv[2:])
    else:
        main()
