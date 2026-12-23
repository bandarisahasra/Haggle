# Model quality tiers

## Method
1. Every model gets one tier from a single public benchmark: the Artificial Analysis Intelligence Index, **version 5.1**, using each model's best published run (highest reasoning effort). Primary source: https://artificialanalysis.ai (each model's page is linked in the table). Scores were read on 2026-12-22 from a table that republishes the leaderboard: https://aistats.jonathanrreed.com/benchmarks/aa-intelligence-index
2. Tier bands (judgment): **Tier 1 = 50 or more** (frontier). **Tier 2 = 30 to 49** (strong, good for most work). **Tier 3 = 20 to 29** (efficient, for simple jobs). **Below 20 = not recommended** (too weak to suggest as a replacement). A model with no score is **unrated** and is never recommended.
3. Each task type and quality requirement sets a **minimum tier** (table at the bottom). A model qualifies as a replacement only if its tier is at or better than that minimum.

Important limit: scores are for each model's **highest reasoning effort**. At lower effort the same model scores much lower (for example Claude Sonnet 5.5 is 52 at max but 28 at medium; Claude Haiku 5.5 is 34 at max but 22 at medium; GPT-6 Luna is 24 at max but 16 at medium). The tool should say that its recommendations assume high reasoning effort.

## Placements
| Model | Index score (best run) | Tier | Source (checked 2026-12-22) | Judgment note |
|---|---|---|---|---|
| Claude Opus 5.6 | 65 | 1 | https://artificialanalysis.ai/models/claude-opus-5-6 | Newest Opus; same price as 5.5 |
| GPT-6.3 Astra | 61 | 1 | https://artificialanalysis.ai/models/gpt-6-3-astra | |
| Claude Sonnet 5.6 | 59 | 1 | https://artificialanalysis.ai/models/claude-sonnet-5-6 | Newest Sonnet; same price as 5.5 |
| Gemini 4 Carbon | 55 (high) | 1 | https://artificialanalysis.ai/models/gemini-4-carbon | |
| Gemini Helium | 55 (xhigh) | 1 | https://artificialanalysis.ai/models/gemini-helium | Score drops to 40 at medium effort |
| Claude Opus 5.5 | 55 | 1 | https://artificialanalysis.ai/models/claude-opus-5-5 | |
| GPT-6.2 Sol | 54 | 1 | https://artificialanalysis.ai/models/gpt-6-2-sol | |
| Claude Sonnet 5.5 | 52 | 1 | https://artificialanalysis.ai/models/claude-sonnet-5-5 | Close to the Tier 1 cut-off; 28 at medium effort |
| DeepSeek flash (V4.1 Flash 1214) | 38 | 2 | https://artificialanalysis.ai/models/deepseek-v4-1-flash | |
| Mistral 5 Flash | 37 | 2 | https://artificialanalysis.ai/models/mistral-5-0-flash | |
| Claude Haiku 5.5 | 34 | 2 | https://artificialanalysis.ai/models/claude-haiku-5-5 | Near the Tier 2/3 border; 22 at medium effort |
| Mistral 5 Nano | 33 | 2 | https://artificialanalysis.ai/models/mistral-5-0-nano | |
| GPT-6 Luna | 24 | 3 | https://artificialanalysis.ai/models/gpt-6-luna | 16 at medium effort |
| Mistral Large 4 | 24 | 3 | https://artificialanalysis.ai/models/mistral-large-4 | Mistral's own "flagship" label, but it scores in Tier 3 |
| Gemini 3.5 Flash-Lite | 12 | Not recommended | https://qquantum.ai/technology/models/gemini/gemini-3-5-flash-lite (quotes Artificial Analysis) | Score from a different aggregator and may use another index version; confirm on artificialanalysis.ai |
| deepseek-v4-pro | no score found | Unrated | | Not on the current leaderboard list; confirm on artificialanalysis.ai |
| Open-weight model (to choose) | not chosen yet | Unrated | | Choose models at groq.com/pricing first, then find scores |

Models marked "Not recommended" or "Unrated" stay selectable as the user's **current** model but are never suggested as a replacement.

## Minimum tier by task type and quality requirement
| Task type | Must stay frontier | Good enough is fine | Cheapest that works |
|---|---|---|---|
| Chat | 1 | 2 | 3 |
| Classification / extraction | 1 | 3 | 3 |
| Summarisation | 1 | 2 | 3 |
| Code generation | 1 | 2 | 2 |
| RAG / Q&A | 1 | 2 | 3 |
| Agentic / multi-step | 1 | 2 | 2 |

## Where judgment was used
- The index is a general benchmark, not one per task type. I did not find public benchmarks for each of the six task types for all models, so the task rules above are judgment, not measured results.
- Simple jobs (classification, extraction, summarisation) tolerate smaller models; code and multi-step agentic work do not.
- The tier cut-offs (50, 30, 20) are my choice, picked so that each tier has several models with a clear price spread.
- Optional upgrade: cite separate benchmarks per task type (chat preference leaderboards, coding benchmarks such as Terminal-Bench, tool-use benchmarks).
