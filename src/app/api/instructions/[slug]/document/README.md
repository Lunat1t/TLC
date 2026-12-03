# Instruction PDF for the reader

## Overview

Supplies the same-origin PDF response used by the instruction reader with HTTP Range (`206 Partial Content`) support.

## Interface

- `GET /api/instructions/[slug]/document` and `HEAD /api/instructions/[slug]/document` verify `requireInstructionGate(slug)`, resolve `instruction_document_file` (which repeats the access check in the database), and serve `application/pdf` bytes with `Accept-Ranges: bytes`. `route.ts:GET`, `route.ts:HEAD`

## Invariants

- Checks slug syntax, roadmap rank access via `requireInstructionGate(slug)`, and a `%PDF-` signature.
- Strictly validates single `Range: bytes=...` headers via `pdf-range.ts`, returning `416 Range Not Satisfiable` on malformed or out-of-bounds ranges.
- Never holds the whole PDF in memory. If Google Drive ignores `Range` and gives no size, a bounded range is streamed by skipping to its start (`createSkippingRangeReadableStream`, `Content-Range: bytes N-M/*`); open and suffix ranges get the whole file as a `200` stream.
- Enforces the 100,000,000-byte `MAX_PDF_BYTES` limit against headers and streamed bytes (`413` if exceeded). All responses use `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.

## Verification

Run `npm test` from the repository root.
