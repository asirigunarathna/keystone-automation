---
name: keystone-product
description: Apply Keystone's approved value proposition, objectives, QA/QE strategy, capabilities, requirements and release plan. Use when shaping Keystone work, reviewing a proposed capability, resolving product-scope questions, or checking whether new learning fits the product.
metadata:
  version: '1.0.0'
  trust: reviewed
  category: product-governance
---

# Apply Keystone product direction

This skill is an internal Keystone workflow. It is not part of client deliveries.

1. Read [the product set index](references/README.md) for the authoritative chapter and requirement relevant to the question.
2. Check proposals against the vision, value proposition, objectives, strategy, accepted ADRs and release plan. Do not infer owner approval from market evidence or an existing implementation.
3. Keep product direction and implementation maturity separate: the SRS says what is built and proven; the catalogue says what tools/capabilities exist; the rules say what the deterministic engine enforces.
4. For a new capability, cite the relevant SRS requirement and plan/card. If there is no fit, prepare a proposal for the owner rather than silently changing direction.
5. For product or strategy changes, request the owner's decision first; then update the canonical product source and regenerate `docs/product/` and the versioned book.
6. Treat `docs/product/` as generated output. Edit the canonical references in this skill package, then run `npm run product:docs`; use `npm run product:book` to publish a versioned PDF.

The product chapters and structured sources are canonical; this skill only describes how to apply them.
