# Haggle

**Your LLM bill is negotiable.**

Haggle is a free LLM cost optimizer built for Meterline (the fictional company offering committed-use API capacity at a discount). Enter your current models, monthly request volumes, and token counts to get a deterministic savings breakdown across model tiering, prompt caching, batch pricing, and routing — with no login required.

## Quick start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Checks

```bash
npm test
npm run typecheck
npm run lint
```

## Notes

- All pricing sources and verification dates live in [`PRICING_SOURCES.md`](./PRICING_SOURCES.md).
- Model quality tiers and task minimums live in [`MODEL_TIERS.md`](./MODEL_TIERS.md).
- Meterline's assumed flat 20% committed-capacity discount is calculated separately after list-price levers.
