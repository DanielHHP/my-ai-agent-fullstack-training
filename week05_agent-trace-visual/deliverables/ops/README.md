# 运维配置

首版为本地单机运行，不要求 Docker 或云部署。生产式启动由 Fastify 同时提供 API 和前端静态资源，监听 `127.0.0.1:8787`。

环境变量、日志、备份和后续容器化边界见 `design/07-deployment-design.md`。
