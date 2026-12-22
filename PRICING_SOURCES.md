# Pricing sources

All prices are USD per 1M tokens. **Re-open every official URL yourself, compare each number, and change the "checked" date to the day you verify it.** Lines marked TO VERIFY have not been confirmed against an official page by you yet.

## Anthropic
Official page: https://platform.claude.com/docs/en/about-claude/pricing

- Claude Haiku 5.5: input $0.10 / output $0.50 (prompts up to 100K tokens); above 100K: input $0.50 / output $2.50 — checked 2026-12-21
- Claude Sonnet 5.5: input $2 / output $10 — checked 2026-12-21
- Claude Opus 5.5: input $4 / output $20 — checked 2026-12-21
- Prompt caching, 5-minute write / read (TO VERIFY): Haiku 5.5 $0.125 / $0.01; Sonnet 5.5 $2.50 / $0.10; Opus 5.5 $5 / $0.20
- Batch: 50% off standard rates (TO VERIFY)

## OpenAI
Official page: PASTE THE OFFICIAL OPENAI PRICING URL HERE (not yet opened; figures below come from third-party trackers that agreed with each other)

- GPT-6.3 Astra (flagship): input $8 / cached input $0.40 / 30-min cache write $10 / output $40 — TO VERIFY
- GPT-6.2 Sol (mid): input $2 / cached input $0.10 / 30-min cache write $2.50 / output $10 — TO VERIFY
- GPT-6 Luna (small): input $0.10 / cached input $0.01 / 30-min cache write $0.125 / output $0.50 — TO VERIFY
- Prompts over 272K input tokens cost more for the whole request (Astra 6.3: $16 in / $60 out; Sol 6.2: $4 in / $15 out; Luna: $0.20 in / $0.75 out) — TO VERIFY
- Batch API: 50% off standard rates, 24-hour window — TO VERIFY

## Google (Gemini)
Official page: https://ai.google.dev/gemini-api/docs/pricing (read in full on 2026-12-22; prices below are Standard paid tier)

- Gemini Carbon (`gemini-4-carbon`, flagship): input $4.00 / output $20.00; cached input $0.20 (implicit caching only); Batch $2.00 / $10.00 — checked 2026-12-22
- Gemini Helium (`gemini-helium`, mid): input $1.50 / output $7.50; cached input $0.075 (implicit caching only); Batch $0.75 / $3.75 — checked 2026-12-22
- Gemini 3.5 Flash-Lite (`gemini-3.5-flash-lite`, smallest): input $0.30 / output $2.50; cached input $0.03 plus storage $1.00 per 1M tokens per hour; Batch $0.15 / $1.25 — checked 2026-12-22
- Batch API gives a 50% cost reduction (stated on the same page)
- Upcoming change: from 2027-01-12, cache writes on Gemini 4 models cost 1.25x the base input rate (stated on the same page)
- Judgment call: Gemini Neon ($3 / $15, cached $0.15) also exists between Carbon and Helium. Decide which one you call "mid" and say why in MODEL_TIERS.md.

## Mistral
Official page: https://docs.mistral.ai/inference/pricing (I could not open it; sources conflict, so this section needs your check)

- Mistral Large 4 (flagship): input $0.70 / output $2.10; cached input $0.07 — TO VERIFY. An earlier source (October 2026) listed $1.36 / $4.18, and later ones list the lower price after a cut.
- Mistral Medium 3.5 (mid): input $1.50 / output $7.50; cached input $0.15 — TO VERIFY. Note it costs more than Large 4, so decide how to define "mid".
- Ministral 3 3B (smallest): input $0.10 / output $0.10 — TO VERIFY. Mistral Small 4 ($0.15 / $0.60, cached $0.015) is the next size up.
- Batch: 50% off; cached input up to 90% off (mistral.ai/pricing FAQ) — TO VERIFY

## DeepSeek
Official page: https://api-docs.deepseek.com/quick_start/pricing (the page snapshots I saw differed in date; confirm the current table)

Billing has peak and off-peak rates (off-peak is half of peak). Decide which one your engine uses and say so; I suggest peak as the conservative list price.

- deepseek-v4-pro (flagship): cache-hit input $0.044 peak / $0.022 off-peak; cache-miss input $1.32 peak / $0.66 off-peak; output $3.96 peak / $1.98 off-peak — TO VERIFY
- deepseek-flash (small): cache-hit input $0.006 peak / $0.003 off-peak; cache-miss input $0.30 peak / $0.15 off-peak; output $1.20 peak / $0.60 off-peak — TO VERIFY
- DeepSeek currently lists only these two models, so it has no mid-tier. Say this in MODEL_TIERS.md.
- No separate cache-write fee seen; no batch discount seen — TO VERIFY

## Open-weight model on a hosted provider (Groq or Together)
Not settled. Sources disagree about whether Groq still publishes Llama prices. Open https://groq.com/pricing yourself and choose three open-weight models (large, mid, small) that have a published price. Candidates seen in third-party sources:

- Llama 3.3 70B Versatile $0.59 / $0.79; Llama 4 Scout $0.11 / $0.34; Llama 3.1 8B Instant $0.05 / $0.08; GPT-OSS 120B $0.15 / $0.60; GPT-OSS 20B $0.075 / $0.30 — all TO VERIFY
- Groq batch: 50% off, reported by third-party sources — TO VERIFY
