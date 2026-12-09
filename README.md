# dx-study-app

儿童学习网页 v1.0.1。登录后可以挑战 3、4、5 阶数字华容道，并查看历史通关率、耗时和步数。

## 本地运行

使用与 car 前端相同的 Node.js 26.13+。先运行 [学习后台](../dx-study-server/README.md)，再执行：

```bash
npm ci
npm run dev
```

打开 `http://localhost:5175/study/`。Vite 将 `/study-api/` 转发至本机 `127.0.0.1:8085/api/`。

## 构建部署

```bash
npm test
npm run build
```

把 `dist/` 内的文件部署到 `/opt/dx-study-app/`，并应用后端仓库的 [Nginx 配置](../dx-study-server/deploy/nginx-study.conf)。生产入口为同一域名下的 `/study/`。

## 玩法

选择阶数并打开棋盘。第一次点击相邻数字或用方向键成功移动数字时开始计时，并计入开始局数。按从小到大排好、右下角留空即可通关。同一浏览器刷新会恢复当前进度。

在「历史成绩」中按阶数查看通关率和平均通关耗时。viewer 只能看自己的成绩，管理员可切换到「所有人的成绩」并查询指定学习账号。
