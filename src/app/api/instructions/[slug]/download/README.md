# Instruction PDF download

## Overview

Resolves the original PDF download for a published instruction.

## Interface

- `GET /api/instructions/[slug]/download` responds with a 302 redirect to the URL returned by `publicDriveDownloadUrl`. `route.ts:GET`

## Invariants

- Validates slug syntax and requires `instruction_document_file` to return a string; the function repeats the access check in the database. The redirect is private and non-cacheable with a no-referrer policy. `route.ts:GET`

## Side Effects

- Reads the published Drive file ID via Supabase RPC and resolves its download URL. `route.ts:GET`

## Verification

Run `npm test` from the repository root.
