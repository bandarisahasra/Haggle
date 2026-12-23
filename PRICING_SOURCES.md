# Pricing sources

All prices are USD per 1M tokens. "Verified" means the number was read on the official page on the date shown. Re-open each official URL before you submit, and change the date to the day you re-check. Lines marked TO VERIFY still need a check.

## Anthropic
Official page: https://platform.claude.com/docs/en/about-claude/pricing

- Claude Haiku 5.5: input $0.10 / output $0.50 (prompts up to 100K tokens); above 100K: input $0.50 / output $2.50 — verified 2026-12-22
  - Cache 5-minute write $0.125 (above 100K: $0.625); cache read $0.01 (above 100K: $0.05) — verified 2026-12-22
  - Batch: input $0.05 / output $0.25 (above 100K: $0.25 / $1.25) — verified 2026-12-22
- Claude Sonnet 5.5: input $2 / output $10; cache 5-minute write $2.50; cache read $0.10; batch $1 / $5 — verified 2026-12-22
- Claude Opus 5.5: input $4 / output $20; cache 5-minute write $5; cache read $0.20; batch $2 / $10 — verified 2026-12-22
- Claude Opus 5.6 (current Opus): input $4 / output $20; cache 5-minute write $5; cache read $0.20; batch $2 / $10 — verified 2026-12-22
- Claude Sonnet 5.6 (current Sonnet): input $2 / output $10; cache 5-minute write $2.50; cache read $0.10; batch $1 / $5 — verified 2026-12-22
- Batch and caching discounts can be combined (the page states this).
- Note: the brief asks for current models in your submission week. Opus 5.6 and Sonnet 5.6 were released 2026-12-21, so include them; keep 5.5 as options for users who still run it. Claude Haiku 5.5 is the current Haiku.

## OpenAI
Official page: https://developers.openai.com/api/docs/pricing
Short context applies up to 272,000 input tokens (including cached input); above that, long-context rates apply to all input and output tokens of that request (stated on the page).

- GPT-6.3 Astra (flagship): input $8 / output $40; cached input $0.40; 30-min cache write $10; long context $16 / $80 — verified 2026-12-22
- GPT-6.2 Sol (mid): input $2 / output $10; cached input $0.10; 30-min cache write $2.50; long context input $4, output $15 or $20 (the page snapshots I read disagreed) — short-context verified 2026-12-22; long-context output TO VERIFY
- GPT-6 Luna (small): input $0.10 / output $0.50; cached input $0.01; 30-min cache write $0.125; long context input $0.20, output $0.75 or $1.00 (snapshots disagreed) — short-context verified 2026-12-22; long-context output TO VERIFY
- Batch: appears to be 50% of standard (Astra 6.3 $4 / $20, Sol 6.2 $1 / $5, Luna $0.05 / $0.25) — TO VERIFY that the table you see is labelled "Batch"
- There are also 12-hour cache writes at higher prices; the engine uses the 30-minute write.

## Google (Gemini)
Official page: https://ai.google.dev/gemini-api/docs/pricing (read in full on 2026-12-22; Standard paid tier)

- Gemini Carbon (`gemini-4-carbon`, flagship): input $4.00 / output $20.00; cached input $0.20 (implicit caching only); Batch $2.00 / $10.00 — verified 2026-12-22
- Gemini Helium (`gemini-helium`, mid): input $1.50 / output $7.50; cached input $0.075 (implicit caching only); Batch $0.75 / $3.75 — verified 2026-12-22
- Gemini 3.5 Flash-Lite (smallest): input $0.30 / output $2.50; cached input $0.03 plus storage $1.00 per 1M tokens per hour; Batch $0.15 / $1.25 — verified 2026-12-22
- Batch API gives a 50% reduction (stated on the same page).
- From 2027-01-12, cache writes on Gemini 4 models cost 1.25x the base input rate (stated on the same page).
- Judgment call: Gemini Neon ($3 / $15, cached $0.15) sits between Carbon and Helium. Say which one you call "mid" and why.

## Mistral
Official page: https://docs.mistral.ai/inference/pricing (read on 2026-12-22; Standard view)

- Mistral Large 4: input $0.70 / output $2.10; cached input $0.07 — verified 2026-12-22
- Mistral 5 Flash: input $0.21 / output $0.60; cached input $0.025 — verified 2026-12-22
- Mistral 5 Nano (smallest with a benchmark score): input $0.105 / output $0.30; cached input $0.0125 — verified 2026-12-22
- Not used: Mistral Small 4 ($0.15 / $0.60) and Ministral 3 (3B) ($0.10 / $0.10) score too low or have no score; Mistral Medium 3.5 is not on the official price page.
- Batch: 50% off and cached input up to 90% off, per the FAQ on https://mistral.ai/pricing/ — verify the batch prices by switching the pricing page to the "Batch" view (TO VERIFY).
- Conflict: the FAQ on https://mistral.ai/pricing/ says "Mistral Large costs $0.5 in and $1.5 out", which disagrees with the docs table ($0.70 / $2.10). The docs table is the model price list, so this file uses it. Mention this in your decisions.

## DeepSeek
Official page: https://api-docs.deepseek.com/quick_start/pricing (read on 2026-12-22)

Peak hours are 01:00-04:00 and 06:00-10:00 UTC, Monday to Friday (excluding Chinese public holidays). All other hours, including weekends, are off-peak, at half the peak price. Most hours in a week are off-peak, so choose one rule for the engine (peak is the conservative list price; off-peak is what most traffic pays) and state it.

- deepseek-v4-pro (flagship): cache-hit input $0.044 peak / $0.022 off-peak; cache-miss input $1.32 peak / $0.66 off-peak; output $3.96 peak / $1.98 off-peak — verified 2026-12-22
- deepseek-flash (small): cache-hit input $0.006 peak / $0.003 off-peak; cache-miss input $0.30 peak / $0.15 off-peak; output $1.20 peak / $0.60 off-peak — verified 2026-12-22
- Only these two models are listed, so DeepSeek has no mid-tier. No cache-write fee and no batch discount appear on the page.

## Open-weight model on a hosted provider (Groq or Together)
Not settled. Open https://groq.com/pricing yourself and choose three open-weight models (large, mid, small) with a published price. Third-party sources listed these candidates, all TO VERIFY: Llama 3.3 70B Versatile $0.59 / $0.79; Llama 4 Scout $0.11 / $0.34; Llama 3.1 8B Instant $0.05 / $0.08; GPT-OSS 120B $0.15 / $0.60; GPT-OSS 20B $0.075 / $0.30. Groq batch: 50% off per third-party sources, TO VERIFY.
