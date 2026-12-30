# 发布到 Panelhouse

若创作库就是 Panelhouse 的 `web/library`，已归档的独立作品可通过刷新索引发现。创作库单独存放时，通过 MCP 导入审核通过的图片。

1. 调用 `list_library` 核对作品 ID。需要时用 `create_work` 建档，并用 `set_cover` 上传已授权的封面。
2. 调用 `stage_episode`，用绝对路径按实际页序提交图片。记录工具返回的 `revision`。
3. 调用 `inspect_episode`，打开返回的页面并检查。用 `approve_episode` 提交观察和同一版本号。
4. 用户确认发布后，用 `publish_episode` 和同一版本号发布到本机书架。刷新浏览器检查作品、目录和读序。

Panelhouse 的图片发布接口与已归档作品索引都在本地运行。需要撤下作品时使用 `update_work` 的 `on_shelf` 选项。
