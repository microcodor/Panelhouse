# CoupleToon 3.1 · 本地连载工作流

**简体中文** · [English](workflow.en.md)

[真人电影漫画模式](cinema.md)组合使用 G01 与 H02，按年份逐镜准备人物与场景。

所有命令在用户项目目录中运行，Python 3.9+，只用标准库。用实际技能目录定位脚本。系列 ID 使用短名称，每个系列独立保存期号。以下以 paper-lantern 为例。换项目时先确认项目目录，不要把用户照片写回技能目录。

## 找回人物

```sh
K="$HOME/.codex/skills/coupletoon"
D="$K/scripts/diary.py"
python3 "$D" paper-lantern context
python3 "$D" paper-lantern list
python3 "$D" paper-lantern search 雨天
```

先检查 library 下有哪些系列。context 返回最新角色、关系、参考图路径、最近三期摘要和下期线索。角色图路径相对输出的 root。使用 view_image 查看实际图片。上一期的 hook 是未发生的候选情节，不能当成事实。按需从 issues/期号/entry.md 和原图核实。不要把 A01 已定妆角色自动切换到精选 A11。

## 建立、更新、复用

新系列准备 profiles.json。参考 examples/profiles.json 的结构，people 为稳定 ID 到人物档案的映射，支持任意人数。每位角色至少有 name 和 look，可补充 habit、reference、衣着、物种等。relations 使用 [角色ID, 关系, 角色ID]。可提供共享或单独的 PNG、JPEG 定妆图，路径相对于输入文件。导入时会复制到项目 refs。照片只在用户项目中管理。

```sh
python3 "$D" paper-lantern cast profiles.json
python3 "$D" paper-lantern edit cast-next.json
# 修改导出的文件，保持身份 ID 稳定，再执行
python3 "$D" paper-lantern cast cast-next.json
```

首次使用只需第一条。每次改变都会新增版本。新增、改名、调造型或关系都用完整副本提交。若要复用另一系列的人物，用 edit 导出后改系列名并用新的系列 ID 执行 cast。不要把导出文件挪到其他目录后沿用旧相对路径。用户批准的定妆更新才写入档案。旧期角色快照不跟随改变。

## 立项与送审

默认按 examples/plan.json 准备分镜。每个人物使用亚洲人形象。layout 缺省为 single，new 自动按阅读顺序拆分计划，每个内层列表只放一格。每格单独调用内置出图，统一 4:5 画幅和像素尺寸，目视检查画幅与单场景。caption 存发布文案，lettering 只录实际画面文字。明确要求合页时设置 `layout` 为 `page`。title、series_code、style、cast_ids、summary、pages 必填。lettering 为页眉、标题、期号、页脚文字，依序列出。pages 为页列表，每页是格列表。每格包含描述 shot 和读序排列的 text，格式为“说话人：对白”，无对白填空数组。hook 是可选下期线索。运行 list 检查已有草稿，续作使用实际返回的编号。期号冲突时在首次送审前修订相应草稿的 plan.json。

```sh
python3 "$D" paper-lantern new plan.json
python3 "$D" paper-lantern submit 2 01.png 02.png 03.png 04.png 05.png 06.png
```

第二条在使用 Codex 内置出图生成 PNG 后运行，2 要替换为实际期号。多页按顺序列出所有 PNG。每次提交建立独立 v001、v002 等目录，旧图保留。脚本检查 PNG 数据、页数、重复页和文件完整性。正式审核前始终先看本次送审图。

## 逐格检查和返修

复制最近版本内的 review-template.json 到用户项目的独立审核文件。不要抄计划或示例作为检查结果。先对照实际图逐字转写，包括标点，忽略排版换行。lettering 记录页眉和页脚，text 按气泡实际指向标注说话人。然后逐格填写：

- identity 检查出场人物是否与定妆图一致，包括发型、镜框、配饰位置、主色和左右关系。
- action 检查手部、指头、物体接触、重力和表情。无人物特写时检查局部动作与预期是否一致。
- continuity 检查格数、阅读顺序、道具数量与前后变化、反转时机。格数不符不能通过。
- note 写出可见细节与具体修复建议。各项为布尔值，不确定时填 false。文字与预期由脚本逐项比较，画面判断由 Codex 目视完成。

```sh
python3 "$D" paper-lantern review 2 observed.json
python3 "$D" paper-lantern archive 2
python3 "$D" paper-lantern verify
```

仅在审核成功后归档。失败时查看 result.json 和 repair.md，将问题格、原始定妆图与当前稿交给内置图像编辑，明确要求保留其他区域。使用同一期 submit 提交所有页的新版本，再检查整页文字及画面。每个版本只能提交一次有效审核记录。若尝试两轮仍无法修复，保留草稿并说明缺口。已归档作品如需改版，另建期并在计划记录修订来源，避免覆盖。

single 模式归档后逐张提供独立 PNG、caption.txt 和 social.zip。归档后返回实际图片、分镜、审核记录和 library/系列ID/index.html。书架包含搜索和原图链接，移动时保留整个系列目录。需要刷新书架时执行 shelf。使用 --root 路径 可指定其他库目录，参数须放在系列 ID 前。verify 检查已归档文件，不替代目视检查。

## 出图与工具边界

本地工具不发网络请求。Codex 内置出图取决于当前账户权限和额度，不保证离线。无出图权限时保留真实草稿。所有视觉预览只用于比较风格，示例真人形象属于虚构演绎。不要把样图中的宠物、孩子或关系加入用户的真实日记。


归档作品也可通过[发布流程](publishing.md)加入 Panelhouse。
