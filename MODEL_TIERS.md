# Model quality tiers

## Method
1. Each model gets one tier from a public benchmark: the Artificial Analysis Intelligence Index (an independent composite of nine evaluations), highest reasoning effort published. Primary source to confirm yourself: https://artificialanalysis.ai (open the Intelligence Index leaderboard and compare each score below).
2. Tier bands (judgment, see notes): Tier 1 = score 55 or more (frontier). Tier 2 = 35 to 54 (strong, good for most work). Tier 3 = below 35 (efficient, for simple jobs). Models scoring under 20 are marked "not recommended" because they are too weak to suggest as replacements.
3. Each task type and quality requirement sets a **minimum tier** (table at the bottom). A model qualifies as a replacement only if its tier meets that minimum.

Scores come from different index versions (v5.0.1, v5.0.2, v5.1) and snapshot dates between November and December 2026, so treat them as approximate. Re-check the leaderboard before submitting and update the "checked" date.

## Tier placements
| Model | Index score | Tier | Source (checked 2026-12-22) | Judgment note |
|---|---|---|---|---|
| GPT-6.3 Astra | 64 (max) | 1 | https://journal.qualiteg.com/gpt-6-3-astra-guide/ (quotes Artificial Analysis, retrieved 2026-12-14) | |
| Gemini Carbon | 60 (high) | 1 | https://theindexofai.com/benchmark/aa-intelligence-index | |
| Claude Opus 5.5 | 59 (max) | 1 | https://journal.qualiteg.com/gpt-6-3-astra-guide/ | Index v5.1 lists it at 55; still tier 1 |
| GPT-6.2 Sol | 57.3 (max) | 1 | https://www.benchmarkalmanac.com/benchmarks/artificial-analysis-intelligence-index/ | Close to the tier 1 cut-off |
| Claude Sonnet 5.5 | 54.7 (max) | 2 | https://modelcap.ai/benchmarks/aa-intelligence-index | Just below the tier 1 cut-off. At medium effort it scores about 28 to 30, so results depend on effort setting |
| DeepSeek flash | 41 (max) | 2 | https://theindexofai.com/benchmark/aa-intelligence-index | Scores above Haiku at far lower price; confirm on the leaderboard |
| Claude Haiku 5.5 | 37 (max) | 2 | https://theindexofai.com/benchmark/aa-intelligence-index | Near the tier 2/3 border |
| GPT-6 Luna | 27.9 (max) | 3 | https://modelcap.ai/benchmarks/aa-intelligence-index | |
| Mistral Large 4 | 26 (high) | 3 | https://modelcap.ai/benchmarks/aa-intelligence-index | Called a "flagship" by Mistral but scores in tier 3 |
| deepseek-v4-pro | 23 to 36 | 3 (provisional) | https://theindexofai.com/benchmark/aa-intelligence-index | Sources disagree (23 vs 36). Check the leaderboard and fix |
| Mistral Medium 3.5 | about 5 | Not recommended | https://modelcap.ai/benchmarks/aa-intelligence-index | Costs $1.50 / $7.50 but scores very low |
| Gemini Helium | NOT YET SOURCED | ? | | Find it on the leaderboard |
| Gemini 3.5 Flash-Lite | NOT YET SOURCED | ? | | Find it on the leaderboard |
| Ministral 3 3B | NOT YET SOURCED | ? | | Find it on the leaderboard |
| Open-weight model (to choose) | NOT YET SOURCED | ? | | Choose models first, then find scores |

Models that cannot be sourced should be left out of recommendations (keep them as "current model" options only), rather than guessed.

## Minimum tier by task type and quality requirement
| Task type | Must stay frontier | Good enough is fine | Cheapest that works |
|---|---|---|---|
| Chat | 1 | 2 | 3 |
| Classification / extraction | 1 | 3 | 3 |
| Summarisation | 1 | 2 | 3 |
| Code generation | 1 | 2 | 2 |
| RAG / Q&A | 1 | 2 | 3 |
| Agentic / multi-step | 1 | 2 | 2 |

Where judgment was used:
- The index is a general benchmark, not one per task type. I did not find separate public benchmarks for each of the six task types for all models, so the task rules above are my judgment, not measured results.
- Simple jobs (classification, extraction, summarisation) tolerate smaller models; code and multi-step agentic work do not. Long multi-step tasks are especially hard on small models, because one early failure can ruin later steps (noted in an Artificial Analysis index v5 commentary: https://capitalandcompute.net/blog/artificial-analysis-index-v5-which-models-dropped/).
- Optional upgrade: for chat use the Arena text leaderboard, for code use Terminal-Bench or SWE-bench, for agentic work use a tool-use benchmark, and cite them per task type.
