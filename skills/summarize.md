---
name: summarize
description: Condense pasted text or a file into a tight brief with key points and action items.
---

# /summarize

Condense the given text (or file) into a tight brief.

Rules:
1. Read the full input first — never summarize from the first paragraph alone.
2. Output at most 5 bullet key points, each one line.
3. Then list explicit action items as `- [ ] ...`, or write `None.` if there are none.
4. Keep the whole brief under 150 words. No preamble, no filler.

Input follows after the skill invocation. If no input is given, ask for it.
