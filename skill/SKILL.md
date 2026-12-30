---
name: coupletoon
description: 把原创故事、日常趣事或已授权的角色参考素材做成漫画。支持角色一致性、真人剧照、衣橱、场景、剧情记忆、逐页审核与 Panelhouse 书架发布。
---

# CoupleToon

在用户指定的创作目录工作。先确认故事、画风、人物和实际交付范围。角色参考图、未公开稿件和历史版本保存在用户自己的项目目录。

1. 读取 [创作流程](references/workflow.md)。导入角色档案，用 `context` 和 `search` 核对已发生的剧情和道具。衣橱与常驻场景分别参考[衣橱](references/wardrobe.md)及[场景](references/scenes.md)。
2. 需要选风格时用[故事系列](references/series.md)和[画风](references/styles.md)，在出图指令写出视觉特征。真人电影模式先读[年代和定妆要求](references/cinema.md)。
3. 按故事需要拆分镜头。每格传递一个动作、选择、反应或线索。默认每格单独一张 4:5 PNG。留出对白与必要旁白的安静位置，字要小而清楚，避免遮挡脸和动作。结尾用行动、物件或前后呼应留余味。连载按[七项检查](references/serial.md)核对。
4. 使用当前 Codex 会话可用的内置出图工具，实际传入角色参考。脚本管理文件、版本和校验。需要改图时聚焦具体镜头，并核对重生成后的人物、服装、场景和文字。
5. 用 `submit` 按读序交稿，逐图看成品，按实际观察填写审核文件。审核通过后 `archive` 和 `verify`。保存独立 PNG、文案和下载包。在用户授权发布时，按 [Panelhouse 导入流程](references/publishing.md)上架。

未提供出图能力的会话可以完成故事、角色档案和分镜，随后标明待出图镜头。用户只要定妆、选型或脚本时，交付对应阶段。

## 可执行入口

`scripts/diary.py` 从运行目录的 `library/` 读写项目。可用 `--root` 指向另一处资料库。命令参数和 JSON 样例见[流程说明](references/workflow.md)和 [examples](examples/)。
