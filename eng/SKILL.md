---
name: eng
description: "工程难题参考。按需用于并发幂等、租户隔离、迁移兼容、复杂状态或疑难故障的取舍。普通开发、测试和审查直接处理。"
when_to_use: "用户点名或具体工程约束需要专项分析时选用。"
argument-hint: "[工程难题]"
---

# 工程取舍

从可能出错的具体情形出发。哪些规则必须一起变化？谁有权改变状态？失败重试会不会重复生效？还有谁依赖旧行为？只追与当前决定有关的问题。

优先选择能守住约束的简单方案。展示文案不能决定业务状态，模拟成功不能证明真实权限或并发写入安全。仅审查时保持只读。

按需选读，案例不增加任务范围。

- 模块边界与大幅精简见 `references/architecture-decisions.md`
- 状态同步与兼容演进见 `references/software-architecture.md`
- 幂等、租户隔离与行为测试见 `references/software-quality.md`
- 生产数据边界与迁移见 `references/database-engineering.md`
- 隔离故障见 `references/debugging.md`
- 审查反例见 `references/code-review.md`
- 比较可选因素的贡献见 `references/ablation.md`
