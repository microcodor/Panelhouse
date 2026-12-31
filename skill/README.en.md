# CoupleToon handbook

[简体中文](README.md) · **English** · [Panelhouse](../README.en.md)

CoupleToon is the Codex Skill for creating comics with Panelhouse. Start with an original story, an everyday moment, or approved character references. You can stop after character design or storyboarding, produce individual pages, or deliver a complete episode.

## Capabilities

| Feature | What it does |
| --- | --- |
| Genres and styles | Choose among slice of life, parenting, workplace, pets, coming of age, fantasy, and commemorative stories. Pick a visual direction such as 3D cartoon, anime, picture-book illustration, Chinese-inspired illustration, experimental art, or photorealism. See the [story catalog](references/series.md) and [style catalog](references/styles.md) in Chinese. |
| Character profiles | Store names, appearance, relationships, clothing, and reference images under stable IDs. Supports single characters, casts, photorealistic looks, and non-human characters. Profile edits create new versions, and episodes keep the cast snapshot from their creation. See the [profile example](examples/profiles.json). |
| Wardrobe and locations | Import outfit cards and select them by keyword, tag, or ID. Choose locations from scene cards. An episode snapshots its wardrobe and scene references so you can check props and lighting across shots. |
| Live-action look | Match age, hair, makeup, clothing, and period props to the year of a scene. Record camera and lighting cues. Preview before assigning an episode number or recover the prepared instructions and references for each shot. |
| Writing and storyboarding | Break the story into actions, reactions, and emotional turns. By default, each shot gets its own vertical image. You can also specify a composed page. Plans record cast, staging, dialogue, lettering, captions, and optional threads for later episodes. See the [storyboard example](examples/plan.json). |
| Serial continuity | Retrieve the three most recent archived summaries and search earlier episodes. Track revealed events and possible threads. The seven continuity checks cover background, motivation, causality, emotion, the handoff between episodes, readability on its own, and the ending. |
| Image generation and lettering | Codex uses the session's image tools and the selected character, wardrobe, and location references. Plan speech bubbles and brief narration, then record the lettering checks. Each resubmission creates a separate revision of the same episode. |
| Submission and review | Check page count, PNG integrity, duplicate images, dimensions, and file hashes. Review character identity, action, continuity, dialogue, and speakers on the rendered pages. Wardrobe, location, and live-action projects add review fields. Failed review records the items to repair. |
| Archive and delivery | Archive approved pages, summaries, review records, and the manifest. Single-image mode also packages the ordered PNGs and the caption in `social.zip`. Archives can be verified and browsed in a searchable series HTML page. |
| Publish to Panelhouse | Refresh the index when the Skill already uses the Panelhouse library. To publish from another workspace, use MCP to create a work, set its cover, stage images in order, approve the selected revision, and publish it. MCP can also change shelf visibility. |

## Command reference

Run `python3 /path/to/skill/scripts/diary.py [--root LIBRARY] SERIES_ID COMMAND` from your project directory. The default library is `library/` in the current directory.

| Command | Purpose |
| --- | --- |
| `cast <profiles.json>` / `edit <output.json>` | Import a character profile version or export the current profile for editing. |
| `context` / `list` / `search [keyword]` | Inspect the cast and recent history, list episode statuses, or search archives. |
| `wear <outfit.json>` / `outfit [keyword]` / `lookbook` | Import an outfit, list or match outfits, or build a wardrobe gallery. |
| `scene [keyword-or-ID]` | List recurring locations or locate a scene card. |
| `preview <plan.json>` / `shots <episode>` | Preview a live-action plan or retrieve prepared shots and references for an episode. |
| `new <plan.json>` | Create an episode and snapshot its cast, wardrobe, and location references. |
| `submit <episode> <page.png> [more pages…]` | Submit pages in order, validate their files, and generate a review template. |
| `review <episode> <observations.json>` | Compare observations from the actual pages with the plan and save the review result. |
| `archive <episode>` / `verify` / `shelf` | Archive the approved revision, verify the archives, or rebuild the series HTML. |
| `python3 /path/to/skill/scripts/serial_check.py <plan.json> [later plans…]` | Check narrative evidence, shot numbers, and handoffs across episodes. |

See the [English workflow guide](references/workflow.en.md) for an end-to-end example. The scripts track files and enforce structural checks. Codex reviews the actual pages for visual continuity and story clarity.
