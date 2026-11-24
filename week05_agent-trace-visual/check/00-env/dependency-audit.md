# 依赖安全审计基线

| 项目 | 结果 |
|---|---|
| 审计日期 | 2026-11-24 |
| 包管理器 | npm 12.2.1 |
| 运行时依赖 | `npm audit --omit=dev`：0 vulnerabilities |
| 全量依赖 | 5 moderate，0 high/critical |
| 全量问题来源 | `@vue/test-utils` 开发期格式化依赖链（`js-beautify`/`glob`/`minimatch`） |
| 生产影响 | 无，相关包不进入后端或前端运行产物 |
| 硬门禁 | ✅ 0 high/critical |

## 处理决定

- 保持 `@vue/test-utils@2.6.0`，其提供当前可用的组件测试能力。
- 不使用会引入高危 `glob` 的旧版本。
- 不强制 override 破坏依赖约束。
- TASK-004 再次执行全量与生产依赖审计；若上游发布修复版本，再升级并回归。
