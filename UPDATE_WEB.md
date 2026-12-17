# 钱大力影视网页版更新

适用于已运行 Python 版 `dsx-movie` 的 OpenCloudOS 服务器。保留现有域名、反向代理、片源配置和 8080 端口。本次更新不需要 Node.js、数据库迁移或重新运行 `install.sh`。

## 更新

在服务器上以 root 执行。脚本先检查当前分支和工作区，保存更新前的提交号，再快进到 GitHub 的 `ui-redesign`。若分支不符或有本地修改，先查看 `git status --short --branch` 并保留自己的改动，不要强制覆盖。备份文件只记录 Git 版本，不能备份未提交的配置。

```bash
(
  set -eu
  cd /opt/dsx-movie-web
  git status --short --branch
  test "$(git branch --show-current)" = ui-redesign || { echo '当前分支不是 ui-redesign，已停止'; exit 1; }
  test -z "$(git status --porcelain --untracked-files=no)" || { echo '有本地改动，请先备份并核对'; exit 1; }
  git fetch https://github.com/qiandali1999/dsx-movie-web.git refs/heads/ui-redesign
  if test "$(git rev-parse HEAD)" != "$(git rev-parse FETCH_HEAD)"; then
    git merge-base --is-ancestor HEAD FETCH_HEAD
    git rev-parse HEAD > /root/dsx-before-update.rev
    git merge --ff-only FETCH_HEAD
  fi
  /usr/bin/python3 -B -c 'from app import app; client=app.test_client(); assert all(client.get(path).status_code == 200 for path in ("/", "/static/cinema.css", "/static/cinema.js", "/static/player.js", "/static/ui.js", "/static/live.css", "/static/live.js", "/static/subscriptions.js"))'
  systemctl restart dsx-movie
  curl -fsS --retry 5 --retry-connrefused http://127.0.0.1:8080/ | grep -F '电视直播'
  curl -fsS http://127.0.0.1:8080/static/live.js -o /dev/null
  git log -1 --oneline
  systemctl is-active dsx-movie
)
```

看到 `active` 和包含「电视直播」的按钮后，打开网站并强制刷新。在手机和电脑分别测试搜索、选集、换源、返回和继续观看。

## 直播订阅

原直播入口改名为「原站直播」。新入口「电视直播 → 资源管理」可添加 HTTPS 订阅、M3U/TXT 文件或单个频道。点击「读取并添加」，如导入 TVBox JSON，再勾选所需的 `lives` 列表并点击「导入所选订阅」。不运行配置里的插件。点击「查看频道」测试播放。远程目录受跨域限制时，可下载包含完整 HTTPS 地址的频道列表后导入文件。

同名频道按资源顺序选择线路，可以上移、下移、停用和手动切换。订阅、历史和收藏只保存在当前浏览器和域名下，清除网站数据后会丢失。请勿导入含私人凭据的地址。

## 排查

```bash
systemctl status dsx-movie --no-pager
curl -fsSI http://127.0.0.1:8080/static/cinema.js
curl -fsSI https://ys.nswlkj.cn/static/cinema.js
```

两处静态文件都应返回 200 和 JavaScript 类型。若仅域名访问失败，检查 Nginx 是否把 `/static/` 或 `.js` 请求拦到旧目录。网站的 `/`、`/api/` 和 `/static/` 都应能到达同一个 Flask 应用。若 GitHub 连接失败，先解决网络或仓库读取授权，避免把令牌写进 Git 地址。

## 回滚

仅在上一次更新确实写入了 `/root/dsx-before-update.rev` 时使用。先检查显示的版本是否正确，再切换到该提交并重启。此操作保留 `ui-redesign` 分支。

```bash
cd /opt/dsx-movie-web
git show -s --oneline "$(cat /root/dsx-before-update.rev)"
```

```bash
cd /opt/dsx-movie-web && git switch --detach "$(cat /root/dsx-before-update.rev)" && systemctl restart dsx-movie
```

再次更新前，在项目目录用 `git switch ui-redesign` 回到分支，然后执行更新步骤。
