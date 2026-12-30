"""Panelhouse MCP entry point. Protocol traffic uses stdio."""
import argparse
from pathlib import Path

from mcp.server.fastmcp import FastMCP

from library_manager import Library, PROJECT, refresh


def make_server(project=PROJECT):
    library = Library(project)
    server = FastMCP('Panelhouse', instructions=(
        '管理本机 Panelhouse 书库。先查作品 ID。导入分集保留图片列表的顺序。'
        '审核前打开实际页面，核对画面、文字、页序和剧情；审核和发布使用相同 revision。'
        '只有用户确认发布时才调用发布工具。'
    ))

    @server.tool()
    def list_library(work_id: str | None = None) -> list[dict]:
        """列出作品和发布数量。提供作品 ID 时列出草稿、待发布及已发布分集。"""
        return library.list(work_id)

    @server.tool()
    def create_work(work_id: str, title: str, author: str = '', description: str = '',
                    volume_size: int = 0, order: int = 100) -> dict:
        """建立本地作品档案。ID 稳定；volume_size 是每季集数，0 表示不分季。"""
        return library.create(work_id, title, author, description, volume_size, order)

    @server.tool()
    def update_work(work_id: str, title: str | None = None, author: str | None = None,
                    description: str | None = None, order: int | None = None,
                    on_shelf: bool | None = None, show_volumes: bool | None = None) -> dict:
        """修改书名、人物、简介、排序、上架状态或分季封面的展示，并刷新书架。"""
        return library.update(work_id, title, author, description, order, on_shelf, show_volumes)

    @server.tool()
    def set_cover(work_id: str, image_path: str, volume: int | None = None) -> dict:
        """从本机绝对路径设置 PNG、JPEG 或 WebP 封面。volume 指定分季封面。"""
        return library.cover(work_id, image_path, volume)

    @server.tool()
    def stage_episode(work_id: str, code: str, title: str, page_paths: list[str], summary: str = '') -> dict:
        """按传入顺序导入独立图片为新草稿版本。调整页序时重新导入，旧版本保留。"""
        return library.stage(work_id, code, title, page_paths, summary)

    @server.tool()
    def inspect_episode(work_id: str, code: str) -> dict:
        """返回当前草稿版本、页序、绝对路径和尺寸，供逐页打开审核。"""
        return library.inspect(work_id, code)

    @server.tool()
    def approve_episode(work_id: str, code: str, revision: str, observation: str) -> dict:
        """逐页检查后，记录实际观察并批准确切的草稿版本。"""
        return library.review(work_id, code, revision, observation)

    @server.tool()
    def publish_episode(work_id: str, code: str, revision: str) -> dict:
        """经用户确认后，发布已审核版本到本地书架并刷新索引。"""
        return library.publish(work_id, code, revision)

    return server


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--project', type=Path, default=PROJECT)
    args = parser.parse_args()
    make_server(args.project).run(transport='stdio')
