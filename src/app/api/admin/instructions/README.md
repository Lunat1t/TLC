# Instruction management APIs

## Overview

Groups publication by Drive link, published card editing and the resumable PDF upload flow.

## Interface

- `GET /api/admin/instructions` — all published cards (id, slug, title, summary, kit, topics, cover) for the teacher manager; publishers only. [route.ts](./route.ts)

## Subdirectories & Boundaries

- [Bulk topic change](./topics/route.ts) — `POST { ids, add, remove }` edits tags of many cards through `change_instruction_topics_admin`.

- [Published instruction editing](./[instructionId]/README.md) — Publisher endpoint for reading and updating an existing published instruction.
- [Publish a Drive link](./link/README.md) — Publishes an instruction from a publicly readable Google Drive PDF.
- [Start a Drive upload](./upload/README.md) — Creates the resumable upload session for an instruction PDF.
