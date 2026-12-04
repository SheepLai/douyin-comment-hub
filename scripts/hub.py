#!/usr/bin/env python3
"""给 agent 用的命令行：调用抖音多账号管理台的本机接口。

    hub.py get /api/accounts
    hub.py get /api/works account=default status=all limit=10
    hub.py post /api/reply '{"account":"default","aweme_id":"..","cid":"..","text":".."}'
    hub.py next [--wait]            领一条「AI 代办」（--wait 会一直等到有任务）
    hub.py reply <任务id> [文件]    把结果写回聊天框（内容来自文件或标准输入，支持 Markdown）
    hub.py progress <任务id> <一句话>  报告进度，不结束任务

地址默认 http://127.0.0.1:8790（HUB_URL / HUB_PORT 可改）；令牌取 HUB_TOKEN，
没设就读数据目录里的 token 文件（服务启动时自动写入）。
"""
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = os.environ.get("HUB_URL") or f"http://127.0.0.1:{os.environ.get('HUB_PORT', '8790')}"


def token():
    if os.environ.get("HUB_TOKEN"):
        return os.environ["HUB_TOKEN"]
    p = os.path.join(os.environ.get("HUB_DATA") or os.path.join(ROOT, "data"), "token")
    try:
        return open(p).read().strip()
    except OSError:
        sys.exit("连不上管理台：没找到令牌。先启动服务（./start.sh），或设置 HUB_TOKEN。")


def call(method, path, body=None, timeout=60):
    req = urllib.request.Request(URL + path, method=method, headers={"X-Hub-Token": token(), "Content-Type": "application/json"},
                                 data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        try:
            j = json.loads(e.read().decode("utf-8"))
        except ValueError:
            j = {"error": str(e)}
        sys.exit("接口报错：" + json.dumps(j, ensure_ascii=False))
    except urllib.error.URLError as e:
        sys.exit(f"连不上管理台 {URL}：{e.reason}。先启动服务（./start.sh）。")


def out(j):
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(j, ensure_ascii=False, indent=1))


def main(a):
    if not a or a[0] in ("-h", "--help"):
        return print(__doc__)
    cmd = a[0]
    if cmd == "get":
        qs = urllib.parse.urlencode([tuple(x.split("=", 1)) for x in a[2:]])
        return out(call("GET", a[1] + ("?" + qs if qs else "")))
    if cmd == "post":
        return out(call("POST", a[1], json.loads(a[2]) if len(a) > 2 else {}))
    if cmd == "next":
        name = urllib.parse.quote(os.environ.get("HUB_AGENT_NAME", "agent"))
        while True:
            j = call("GET", f"/api/agent/next?wait=25&agent={name}", timeout=40)
            if j.get("task") or "--wait" not in a:
                return out(j)
    if cmd in ("reply", "progress"):
        if cmd == "progress":
            text = " ".join(a[2:])
        else:
            text = open(a[2], encoding="utf-8").read() if len(a) > 2 else sys.stdin.read()
        return out(call("POST", "/api/agent/reply", {"id": int(a[1]), "text": text, "done": cmd == "reply"}))
    sys.exit("不认识的命令，hub.py --help 看用法")


if __name__ == "__main__":
    main(sys.argv[1:])
