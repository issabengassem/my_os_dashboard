---
name: slopmonster
description: Turn AI-written copy into copy a human would ship. Lint for AI tells, rewrite with human rhythm, cleanse tells. Trigger on /slopmonster, "humanize this", "de-slop this", "does this sound like AI", "fix this copy".
---

# /slopmonster

Turn AI-written marketing and landing page copy into prose a real person would ship.
Target: gut of a reader who has seen a thousand AI paragraphs this month.

## Steps:
1. **LINT**: Run `python lib/slopmonster/deslop.py --text "..."` to detect AI vocabulary, structural shapes, punctuation cadence, rule-of-three, and invented proof.
2. **REWRITE**: 
   - **PASS 1**: Kill the vocabulary (`delve`, `seamless`, `robust`, `unlock`, `elevate`, `leverage`, `game-changing`, `tapestry`, `revolutionize`). Replace with plainer words.
   - **PASS 2**: Kill the shapes (`not just X, but Y`, rule-of-three, em-dash pile-ups, hedge stacks, symmetrical paragraphs, closing summaries).
   - **PASS 3**: Put a person back in (specific numbers, varied sentence lengths, one rough edge like a fragment or sentence starting with "And").
3. **OUTPUT**: Return the rewritten copy followed by `<<<SLOPMONSTER-NOTES>>>` with bullets detailing specific tells fixed.
