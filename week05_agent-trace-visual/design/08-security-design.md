# 安全与隐私设计

## 1. 安全目标

- 不泄露 API Key、Token、Cookie、密码和环境变量。
- 不允许页面通过路径参数读取任意本地文件。
- 不保存完整 system prompt 或 Pi 认证文件。
- 不把原始工具内容默认发送到浏览器。
- 采集失败不影响 Pi 对话流程。

## 2. 威胁模型

| 风险 | 可能来源 | 控制 |
|---|---|---|
| 任意文件读取 | 恶意 traceId/sessionId/rawRef | 只接受白名单字符；解析后必须仍在根目录内 |
| 局域网访问 | 服务绑定过宽 | 固定 `127.0.0.1`，校验 Host |
| 跨站读取 | 浏览器跨域请求 | 不启用通配 CORS；GET 返回不敏感摘要；raw 需明确访问 |
| 敏感内容泄露 | 工具输出、命令、路径 | 捕获与 API 双层脱敏；长度截断；原始内容默认折叠 |
| XSS | 模型或工具输出包含 HTML | 禁用 `v-html`，使用文本渲染和受控 JSON 预览 |
| 依赖供应链 | npm 包 | 精确版本、lockfile、依赖审计 |
| Pi 核心被破坏 | 扩展错误 | 全部采集异常隔离；不修改 Pi 源码 |
| 认证文件泄露 | 读取 `~/.pi/agent/auth.json` | 根目录与路径拒绝规则；代码测试禁止访问 |

## 3. 文件访问控制

允许根目录：

```text
${PI_TRACE_VISUAL_DIR}/v1/
${PI_TRACE_VISUAL_DIR}/examples/
```

拒绝：

- 文件系统根目录、用户主目录、Pi 配置目录、`auth.json`、`.env`。
- `..`、绝对路径、URL 编码绕过、符号链接逃逸。
- 客户端直接提供 `path`、`root`、`dir` 等文件系统参数。

路径验证顺序：

1. 校验 ID 只包含 `[A-Za-z0-9_-]`，UUID 另做格式校验。
2. 由服务器根据当前 Trace/Call 计算唯一 expected rawRef，并拒绝引用其他 Trace 的 raw 目录。
3. `realpath` 解析真实路径。
4. 确认真实路径仍在已解析的数据根目录内。
5. 校验 raw schemaVersion=1、callId 与请求一致。
6. 只读打开，拒绝目录和特殊文件。

## 4. 脱敏规则

### 4.1 必须脱敏

- `Authorization`、Cookie、Set-Cookie。
- API Key、Bearer Token、OAuth Token、密码字段。
- `.env` 形如 `NAME=value` 的敏感值。
- 认证文件内容、私钥、SSH 配置。
- 用户主目录中的敏感路径段替换为 `<home>`。

### 4.2 捕获与读取双层处理

- M01 捕获时只生成摘要，不保存完整 system prompt。
- M02 对摘要和 raw 执行统一脱敏。
- M03 在返回 raw 前再次扫描和限制长度。
- UI 只负责显示服务端标记的 `redactedFields`，不还原原值。

### 4.3 长度限制

| 字段 | 上限 |
|---|---:|
| 输入/输出/错误摘要 | 每字段 8 KB |
| 单个 raw 文件 | 256 KB |
| 关系错误说明 | 1 KB |
| 页面展示首屏摘要 | 300 字符左右，详情可读更多 |

超出上限必须设置 `truncated=true`，不能静默丢弃。

## 5. 本地网络

- 仅监听 `127.0.0.1`。
- Host 白名单为 `127.0.0.1:<port>`、`localhost:<port>`。
- 无通配 CORS；生产同源托管前端。
- 只读 GET API，不提供写入、执行命令、目录浏览。
- API 请求体为空，拒绝大请求。

## 6. 浏览器安全

- Vue 模板默认转义；禁止 `v-html`。
- 原始 JSON 使用受控只读代码块/树组件。
- Content-Security-Policy 默认 `default-src 'self'`，开发环境允许 Vite HMR 所需源。
- 页面不写入 LocalStorage/SessionStorage 的敏感内容。
- 详情面板链接禁止 `javascript:` scheme。

## 7. Pi 扩展安全

- 扩展只在 Pi 进程内采集，不启动网络服务。
- 不读取 Provider 凭据；不记录 provider payload 原文。
- 扩展错误 `try/catch` 包裹，错误进入 CaptureWarning。
- `session_shutdown` 只保存已完成且脱敏的数据。
- 支持显式关闭采集的环境变量 `PI_TRACE_VISUAL_DISABLED=1`。

## 8. 依赖安全

- 依赖版本精确锁定并提交 lockfile。
- 交付前执行 `npm audit --omit=dev`，高危漏洞必须修复或记录风险。
- 不在 `postinstall` 中执行未知脚本。
- 只使用项目声明的依赖，不从 Pi 会话内容安装包。
- 当前运行时依赖审计为 0 漏洞；开发依赖中的 `@vue/test-utils` 间接依赖存在 5 个中危公告、0 个高危公告，不进入生产包。TASK-004 交付前需重新审计。

## 9. 安全检查

| 检查项 | 通过条件 |
|---|---|
| 凭据扫描 | 仓库、fixture、截图无真实密钥 |
| 路径穿越测试 | `../`、编码变体、绝对路径和符号链接均被拒绝 |
| XSS 测试 | 工具内容中的 HTML 只作为文本显示 |
| Raw 默认状态 | 未展开前不请求 raw endpoint |
| Host 校验 | 非白名单 Host 返回 403 |
| 网络暴露 | 监听地址固定为 loopback |
| 采集故障 | 注入异常后 Pi 正常完成 |

## 10. 已知残余风险

- 本地同机恶意进程仍可读取用户有权限访问的 Trace 文件；首版不提供加密存储。
- 脱敏基于规则和字段名，无法保证识别所有业务自定义秘密；用户应避免在工具输出中处理真实凭据。
- 首版不使用登录鉴权，安全边界是“本机单用户 + 回环地址”。
