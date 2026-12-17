#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
大师兄影视 · 视频网页（Linux 部署）优化版
- 后端: Flask, 调 dsx_api.py 取片单/详情, 并调用 resolve_stream 给出可播直链
- 前端: 分类 / 搜索 / 详情 / 内嵌 HLS 播放 (hls.js) + mp4 直链
- 优化:
  1) 缓存API响应，减少重复请求
  2) 分页加载剧集，避免一次性加载全部
  3) 浏览器本地收藏与观看进度
运行: BIND=0.0.0.0 PORT=8080 python app.py
"""
import os, json, time, hashlib, threading
from flask import Flask, request, jsonify, render_template
from functools import lru_cache
from threading import Lock, Semaphore
import dsx_api as dsx

app = Flask(__name__)
SEED = os.path.join(os.path.dirname(os.path.abspath(__file__)), "samples", "seed")

# 缓存系统
_cache = {}
_cache_lock = Lock()
_resolve_semaphore = Semaphore(3)  # 最多同时3个解析请求
CACHE_TTL = 600  # 10分钟缓存

def _cached_load(key, loader, ttl=CACHE_TTL):
    """简单的缓存装饰器"""
    with _cache_lock:
        if key in _cache:
            data, exp_time = _cache[key]
            if time.time() < exp_time:
                return data

        data = loader()
        _cache[key] = (data, time.time() + ttl)
        return data

def _seed(name):
    try:
        return json.load(open(os.path.join(SEED, name), encoding="utf-8"))
    except Exception:
        return None

# ==================== Flask 路由 ====================

@app.route("/")
def index():
    return render_template("index.html", categories=dsx.CATEGORIES)


@app.route("/api/nav")
def api_nav():
    """获取分类导航"""
    def loader():
        try:
            # 使用dsx_api的nav函数
            result = dsx.nav()
            if result:
                # 转换为前端需要的格式
                return {"code": 1, "data": dsx.CATEGORIES}
        except Exception as e:
            print(f"[ERR] nav: {e}")

        # 返回默认分类
        return {"code": 1, "data": dsx.CATEGORIES}

    return jsonify(_cached_load("nav", loader, 3600))


@app.route("/api/list")
def api_list():
    """获取分类列表"""
    cat = request.args.get("cat", "电影")
    page = int(request.args.get("page", "1"))

    # 将分类名称转换为tid
    tid_map = {v: k for k, v in dsx.CATEGORIES.items()}
    tid = tid_map.get(cat, "1")  # 默认电影

    cache_key = f"list_{tid}_{page}"

    def loader():
        try:
            # 使用dsx_api的video_list函数
            result = dsx.video_list(tid, page)
            if result and result.get("code") == 1:
                return result
        except Exception as e:
            print(f"[ERR] list {cat}: {e}")

        # 尝试从seed数据获取
        if page == 1:
            seed_data = _seed(f"list_{tid}.json")
            if seed_data:
                return seed_data

        return {"code": 0, "data": [], "msg": "加载失败"}

    return jsonify(_cached_load(cache_key, loader, 600))


@app.route("/api/search")
def api_search():
    """搜索影视"""
    wd = request.args.get("wd", "").strip()
    page = int(request.args.get("page", "1"))

    if not wd:
        return jsonify({"code": 0, "data": [], "msg": "搜索关键词为空"})

    cache_key = f"search_{wd}_{page}"

    def loader():
        try:
            # 使用dsx_api的search函数
            result = dsx.search(wd, page)
            if result and result.get("code") == 1:
                return result
        except Exception as e:
            print(f"[ERR] search '{wd}': {e}")

        return {"code": 0, "data": [], "msg": "搜索失败"}

    return jsonify(_cached_load(cache_key, loader, 300))


@app.route("/api/detail")
def api_detail():
    """获取影视详情 - 优化版"""
    vod_id = request.args.get("id", "").strip()

    if not vod_id:
        return jsonify({"code": 0, "msg": "id缺失"})

    cache_key = f"detail_{vod_id}"

    def loader():
        try:
            # 使用dsx_api的video_detail函数
            result = dsx.video_detail(vod_id)
            if result and result.get("code") == 1:
                return result
        except Exception as e:
            print(f"[ERR] detail {vod_id}: {e}")

        # 尝试从seed数据获取
        if vod_id == "626773":
            seed_data = _seed("detail_626773.json")
            if seed_data:
                return seed_data

        return {"code": 0, "msg": "加载失败"}

    # 增加缓存时间到30分钟
    return jsonify(_cached_load(cache_key, loader, 1800))


@app.route("/api/resolve", methods=["POST"])
def api_resolve():
    """解析播放链接 - 支持任意集数"""
    body = request.get_json(force=True, silent=True) or {}
    item = body.get("item") or {}
    episode_index = body.get("episode_index", 0)

    try:
        # 从完整URL中提取指定集数的token
        url_field = item.get("url", "")
        if not url_field:
            return jsonify({"error": "url缺失"})

        episodes = url_field.split("#")
        if episode_index >= len(episodes):
            return jsonify({"error": f"集数索引{episode_index}超出范围(共{len(episodes)}集)"})

        # 提取指定集数的token
        ep = episodes[episode_index]
        token = ep.split("$", 1)[1] if "$" in ep else ep

        # 检查是否是直接可用的视频URL（排除网页地址）
        if (token.startswith("http://") or token.startswith("https://")) and \
           (token.endswith((".mp4", ".m3u8", ".ts", ".flv", ".avi", ".mkv"))):
            return jsonify({"url": token, "type": "m3u8" if token.endswith(".m3u8") else "mp4", "via": "direct"})

        # 建立缓存键
        identity = json.dumps([body.get('vod_id'), item.get('code'), token], ensure_ascii=False)
        cache_key = f"resolve_{hashlib.sha256(identity.encode()).hexdigest()}"
        cached = _cache.get(cache_key)
        if cached and time.time() < cached[1]:
            return jsonify(cached[0])

        # 控制并发数量
        acquired = _resolve_semaphore.acquire(blocking=False)
        if not acquired:
            return jsonify({"error": "解析队列已满，请稍后重试"}), 429

        try:
            # 调用dsx_api解析，传递token
            r = dsx.resolve_stream(item, token)
            if r and r.get("url"):
                # 缓存解析结果
                with _cache_lock:
                    _cache[cache_key] = (r, time.time() + 3600)
                return jsonify(r)
            else:
                return jsonify({"error": "解析失败"})
        finally:
            _resolve_semaphore.release()

    except Exception as e:
        print(f"[ERR] resolve: {e}")
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)})


if __name__ == "__main__":
    import urllib.parse
    host = os.environ.get("BIND", "0.0.0.0")
    port = int(os.environ.get("PORT", "8080"))
    print(f"[*] dsx web on http://{host}:{port}")
    app.run(host=host, port=port, debug=False, threaded=True)
