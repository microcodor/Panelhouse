# Panelhouse

[简体中文](README.md) · **English**

**Create comics with Codex and read them on your own 3D bookshelf.**

Panelhouse connects character design, storyboarding, page review, and local publishing. The CoupleToon Skill guides creation. The web app lets readers take a book off the shelf, inspect its cover, drag the edge of a page to turn it, and close the book to return it to the shelf.

![A local Panelhouse maple bookshelf displaying Amo and Xiaoman](web/docs/panelhouse-local-bookshelf.png)

[Quick start](#quick-start) · [Create with Codex](#create-with-codex) · [Skill handbook](skill/README.en.md) · [Publish through MCP](#publish-through-mcp) · [File formats](#file-formats) · [Contributing](#contributing)

## What's included

| Directory | Purpose |
| --- | --- |
| [`skill/`](skill/) | CoupleToon for Codex. See the [feature guide and command reference](skill/README.en.md). |
| [`web/`](web/) | A React, TypeScript, and Three.js bookshelf and reader. Includes a local media server, library indexing, offline HTML export, and an MCP interface. |

- **Comics** keep the order of their individual page images. **Novels** render text as pages in the same reader.
- The reader defaults to facing pages on desktop and a single page on narrow screens. Turn pages by dragging, touching, or using the arrow keys. Keep turning to move into the next episode or chapter.
- The bookshelf offers themes, search highlights, and cover previews. The reader includes a table of contents, search, a reading lamp, bookmarks, and automatic reading progress. Novels also support font selection.
- The web preview runs locally. Generated library files stay in `web/library/`, which Git ignores by default.

![Pages from the first episode of Amo and Xiaoman in the Panelhouse facing-page reader](web/docs/panelhouse-amo-reader-spread.png)

*An excerpt from Amo and Xiaoman, captured on the author's local bookshelf.*

## Quick start

Install **Node.js 22.12+**, **Python 3.10+**, and a modern browser. The demo script generates a local sample library without an image model or API key.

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

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Select any demo book and choose 「翻开阅读」 (Open book). The build also writes `web/design/bookshelf.html`. You can open it directly in the cloned directory. The offline version loads media from that directory structure.

To start with an empty shelf, skip `demo.py`. After adding archived works, run `python3 prepare_library.py` from `web/design/shelf-3d/` and refresh the page.

## Create with Codex

Copy [`skill/`](skill/) to `~/.codex/skills/coupletoon/`, open a new Codex session, and invoke `$coupletoon`.

```text
Use $coupletoon to turn this original story into a three-page comic.
Check the characters and earlier events before storyboarding.
Make one vertical image per page. Review the text and prop continuity on each
page, then archive the approved episode.
```

Image generation uses the image tools available in the Codex session. Python scripts manage character profiles, storyboards, draft versions, and approved archives. Start with the [character and storyboard examples](skill/examples/) and the [English workflow guide](skill/references/workflow.en.md).

## Publish through MCP

Add the following to your Codex MCP configuration. Replace both paths with the absolute paths from your clone.

```toml
[mcp_servers.panelhouse]
command = "/path/to/Panelhouse/.venv/bin/python"
args = ["/path/to/Panelhouse/web/mcp/server.py"]
```

Create a work with `create_work`, set its cover with `set_cover`, and import the page images in reading order with `stage_episode`. Open each page returned by `inspect_episode` to check the art, lettering, and order. Approve that revision with `approve_episode`. Once the user confirms publication, use `publish_episode` with the same revision. See [Publishing to Panelhouse](skill/references/workflow.en.md#publishing-to-panelhouse).

## File formats

CoupleToon can write a comic archive directly. The bookshelf reads the title and page order from `library/<work-id>/issues/<episode>/plan.json` and `archive.json`. It also recognizes MCP archives in `mcp-published/`. Work-level settings in `shelf.json` include `title`, `description`, `cover`, `onShelf`, `showVolumes`, and `volumeSize`. Set `finishedCover: true` if the cover image already contains its typography.

For a novel, put `shelf.json` in its work directory and specify `cover` and `novel: {"text":"book.json","chapterCount":2}`. The `chapters` array in `book.json` lists each chapter's `code`, `title`, and `paragraphs` in order. Paragraphs are strings. Set `novel.epub` to the path of an optional EPUB download. Each optional entry in `book.json.volumes` contains `title`, `start`, `end`, and `count`. See the [demo script](web/scripts/demo.py).

## Contributing

Issues and pull requests are welcome. For UI issues, include the browser, viewport size, and steps to reproduce. Use the demo library or materials you have permission to publish in screenshots and test fixtures.

From `web/design/shelf-3d/`, run `npx tsc --noEmit` and `npm run build` to check the frontend. From the repository root, run `python3 skill/scripts/diary.py --help` for the creation CLI.

The source code and documentation are licensed under the [MIT License](LICENSE). The cover and comic excerpts of Amo and Xiaoman are used here to demonstrate Panelhouse. The author retains the rights to the work. The README structure draws on [Best README Template](https://github.com/othneildrew/Best-README-Template) and [Kavita](https://github.com/Kareadita/Kavita).
