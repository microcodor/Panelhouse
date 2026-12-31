# Panelhouse

**简体中文** · [English](README.en.md)

**用 Codex 创作漫画，在自己的 3D 书架上阅读。**

Panelhouse 把角色设定、故事分镜、逐页审核和本地出版串成一套流程。CoupleToon Skill 负责创作，Web 书架负责展示和阅读。可以从书架抽书、看封面、拖动页边翻页，然后合上放回原位。

![本地 Panelhouse 浅木书架，陈列《阿墨和小满》](web/docs/panelhouse-local-bookshelf.png)

[快速开始](#快速开始) · [用 Codex 创作](#用-codex-创作) · [Skill 全功能](skill/README.md) · [MCP 发布](#mcp-发布) · [文件格式](#文件格式) · [贡献](#贡献)

## 包含什么

| 目录 | 用途 |
| --- | --- |
| [`skill/`](skill/) | CoupleToon 的 Codex Skill。见[全功能手册和命令速查](skill/README.md)。 |
| [`web/`](web/) | React、TypeScript 和 Three.js 构建的书架和阅读器。包含本地媒体服务、书库索引、离线 HTML 导出和 MCP 接口。 |

- **漫画**按独立图片的顺序翻页。**小说**把正文排入同一套纸页阅读器。
- 桌面默认双页，窄屏默认单页。支持拖动页边、触摸、方向键、跨集或跨章阅读。
- 书架支持样式切换、搜索高亮和封面预览。阅读器支持目录、搜索、阅读灯、书签和续读，小说可切换字体。
- 网站预览在本机运行。书库生成内容默认保存在被 Git 忽略的 `web/library/`。

![《阿墨和小满》第一集成稿节选在 Panelhouse 双页阅读器中的显示效果](web/docs/panelhouse-amo-reader-spread.png)

*《阿墨和小满》成稿节选，截自作者本地书架。*

## 快速开始

需要 **Node.js 22.12+、Python 3.10+** 和现代浏览器。演示库由脚本在本机生成，不需要图像模型或 API 密钥。

```bash
git clone https://github.com/microcodor/Panelhouse.git
cd Panelhouse
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r web/requirements.txt
python web/scripts/demo.py
cd web/design/shelf-3d
npm ci
npm run build
npm start
```

打开 [http://127.0.0.1:4173](http://127.0.0.1:4173)。点击任一本演示书，再点「翻开阅读」。构建也会生成 `web/design/bookshelf.html`，可以在克隆目录中直接打开。离线版使用同目录结构里的媒体文件。

若要从空架开始，可以略过 `demo.py`。添加已归档作品后运行 `python3 prepare_library.py`，再刷新网页即可更新索引。

## 用 Codex 创作

把 [`skill/`](skill/) 复制成 Codex 的用户 Skill 目录 `~/.codex/skills/coupletoon/`，开启新会话后调用 `$coupletoon`。

```text
用 $coupletoon 把这个原创故事做成三页漫画。先核对角色和前情，再拆分镜头。
每页单独一张竖图，逐页检查文字和道具顺序，审核通过后归档。
```

图像生成使用 Codex 会话提供的出图能力。Python 脚本负责档案、分镜、稿件版本和审核归档。可从[角色及分镜样例](skill/examples/)开始。命令和字段见 [Skill 工作流](skill/references/workflow.md)。

## MCP 发布

把下面配置添加到 Codex 的 MCP 配置中，将路径换成克隆目录中的绝对路径。

```toml
[mcp_servers.panelhouse]
command = "/path/to/Panelhouse/.venv/bin/python"
args = ["/path/to/Panelhouse/web/mcp/server.py"]
```

Codex 可用 `create_work` 建档、`set_cover` 设置封面，再调用 `stage_episode` 导入独立成稿。打开 `inspect_episode` 返回的每张图，核对页序、文字和情节，用 `approve_episode` 审核对应版本。经发布确认后，用 `publish_episode` 上架同一版本。接口与字段见[发布说明](skill/references/publishing.md)。

## 文件格式

归档漫画可由 Skill 直接产出。书架通过 `library/<作品 ID>/issues/<集号>/archive.json` 和 `plan.json` 读取标题及图片顺序，也识别 MCP 的 `mcp-published/` 归档。作品级配置 `shelf.json` 支持 `title`、`description`、`cover`、`onShelf`、`showVolumes` 和 `volumeSize`。封面若已排好可设置 `finishedCover: true`。

小说的 `shelf.json` 同样存于作品目录。指定 `cover` 以及 `novel: {"text":"book.json","chapterCount":2}`，其中 `book.json` 的 `chapters` 数组依序包含 `code`、`title`、`paragraphs`，段落为字符串数组。可附上 `novel.epub` 文件路径供下载。可选的 `book.json.volumes` 每项含 `title`、`start`、`end`、`count`。参考[演示数据生成脚本](web/scripts/demo.py)。

## 贡献

欢迎提交 Issue 或 Pull Request。界面问题请附浏览器、窗口尺寸和复现步骤。截图与测试样例请使用授权公开的素材或这个项目的演示内容。

在 `web/design/shelf-3d/` 运行 `npx tsc --noEmit` 和 `npm run build` 检查前端。运行 `python3 skill/scripts/diary.py --help` 查看创作工具命令。

项目采用 [MIT 许可证](LICENSE)。README 的组织参考了 [Best README Template](https://github.com/othneildrew/Best-README-Template) 与 [Kavita](https://github.com/Kareadita/Kavita)。MIT 适用于仓库源码与文档。《阿墨和小满》的封面及成稿节选授权用于此处的项目展示，作品权利归作者所有。
