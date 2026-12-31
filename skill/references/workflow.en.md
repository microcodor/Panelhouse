# CoupleToon workflow

[简体中文](workflow.md) · **English** · [Skill handbook](../README.en.md)

Run the Python commands from the project where you want to keep your work. Set `SKILL_DIR` to the path of the installed Skill or to the repository's `skill/` directory. The commands use the project's `library/` by default. Add `--root /path/to/library` before the series ID to choose a different location.

```bash
SKILL_DIR="$HOME/.codex/skills/coupletoon"
DIARY="$SKILL_DIR/scripts/diary.py"
```

## Set up a series

Prepare a [character profile](../examples/profiles.json) with a series name, style, and a `people` mapping. Each person has a stable ID, `name`, and `look`. Optional reference images use paths relative to the profile JSON. Represent each relationship as `[character_id, relationship, character_id]`.

```bash
python3 "$DIARY" paper-lantern cast profiles.json
python3 "$DIARY" paper-lantern context
python3 "$DIARY" paper-lantern list
```

Use `edit` to export a profile for revision, keep the IDs, and import it with `cast`. Existing episodes retain their original snapshots. Use `wear` to import an outfit card, `outfit` to find a match, or `lookbook` to generate a wardrobe gallery. Use `scene` to list or select recurring locations. Keep outfit, lighting, and prop continuity through each scene.

## Plan and generate

Build a [storyboard](../examples/plan.json) with a title, summary, series code, style, cast IDs, and a page list. Each panel includes a `shot` description and a `text` array in reading order. Use an empty array for silent panels. Record any separate title or footer lettering in `lettering`. For a serial, use the historical summaries and verify background, motivation, causality, emotion, the episode handoff, readability on its own, and the ending. Store concrete shot references in `narrative` and validate them with `serial_check.py`.

```bash
python3 "$DIARY" paper-lantern new plan.json
```

The default `single` layout generates one vertical image per panel. Set `layout` to `page` for an explicitly requested composed page. In live-action mode, use `preview <plan.json>` before creating an episode or `shots <episode>` afterward to retrieve each shot's selected character references, age, period details, and camera notes. Pass the actual references to the session's image tool, generate each page, and read the lettering at phone size before submission.

## Review and archive

Pass independent PNGs in reading order. Use the issue number returned by `new`. This example uses episode 1.

```bash
python3 "$DIARY" paper-lantern submit 1 01.png 02.png 03.png
```

Copy the generated `review-template.json` from the new draft revision to `observed.json`. Open each actual page. Transcribe the lettering and dialogue, identify the speaker, and record observations for identity, action, continuity, and any outfit, scene, or live-action checks shown in the template. If a page needs changes, revise it and submit the entire ordered set again for a new revision.

```bash
python3 "$DIARY" paper-lantern review 1 observed.json
python3 "$DIARY" paper-lantern archive 1
python3 "$DIARY" paper-lantern verify
```

The archive includes the issue's pages, summary, review, and file manifest. In `single` mode it also includes `caption.txt` and `social.zip` with the ordered pages. Run `shelf` to refresh the standalone series index and `search <keyword>` to retrieve earlier archived episodes.

## Publishing to Panelhouse

If the creation library lives at Panelhouse's `web/library/`, refreshing the web index discovers the archive directly. From `web/design/shelf-3d/`, run `python3 prepare_library.py`.

For a separate creation library, use the [MCP configuration](../../README.en.md#publish-through-mcp) and follow this sequence:

1. Use `list_library` to find the work ID. Use `create_work` if needed, then set an authorized cover with `set_cover`.
2. Call `stage_episode` with the absolute image paths in reading order. Record the returned `revision`.
3. Open the pages returned by `inspect_episode` and verify the art, text, and page order. Call `approve_episode` with your observations and that revision.
4. Once the user confirms publication, call `publish_episode` with the same revision, then refresh the bookshelf. Use `update_work` with `on_shelf` to change a work's visibility.

The [detailed Chinese references](../README.md#完整功能) provide the numbered genre and style catalogs, wardrobe and scene fields, and additional review examples.
