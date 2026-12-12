---
name: gymiq-discover-research
description: Research and prepare evidence-grounded, engaging body-science and fitness stories for the GymIQ Discover feed, including source checks, candidate selection and DeepSeek prompt preparation.
---

# GymIQ Discover research

Find timely, genuinely interesting stories about the body that teach a reader something specific. Cover exercise science, genetics, muscle biology, nutrition, recovery, healthy ageing, biomedical technology and related research. Prioritise novelty and relevance, but never let a striking hook overstate the evidence. Give the user a smaller set when there are not enough well-supported stories.

For DeepSeek query-planning and story-selection instructions, read [references/deepseek-prompts.md](references/deepseek-prompts.md). The prompts describe model tasks; the calling application must provide search results, enforce limits and validate output. They do not create a live feed or train a model.

## Workflow

1. Establish the current date and the available source material, search capabilities and request budget. Search for recent work with diverse angles, not recycled generic advice. Use an English-language search where appropriate. DeepSeek Search supports `lang:en` and a 128-character query limit; confirm provider details if implementing against a changed API.
2. Verify candidates against the original research or an authoritative source detailed enough to support each claim. Check the publication date and study type; distinguish humans from animals or cells, association from causation, preprints from peer-reviewed work, and findings from speculation. Record material limitations, population and sample size when available. Search snippets alone are leads, not proof.
3. Rank by novelty, relevance, evidence quality, timeliness, clarity and shareworthiness. Eliminate duplicates, weak sourcing and misleading claims. Prefer recent developments; label older background reads. Never assert a story is exclusive or viral without evidence.
4. Write a compelling, specific headline and a concise explanation containing the essential context. Attribute and link the source. Distinguish general research news from clinical or personal advice; do not infer a treatment, dose, safety or recommendation from a single study.
5. Choose the most suitable GymIQ-owned category image: strength, cardio, nutrition, longevity, supplements, medical, recovery or mobility. Images are conceptual, not photographs of the studies. Verify rights before using outside images or excerpts.
6. Deliver a reviewable selection with verified source links and publication dates, evidence type and one important limitation. Mark unverified or conflicting items for human review, or omit them. Never invent links, findings or source metadata. If asked to build an automated feed, independently validate URLs, output, caching, refresh limits and provider costs; do not assume prompt instructions enforce them.

Research and draft only unless the user separately requests implementation or publication. Never send messages, publish, or change user data as part of this skill without appropriate authorization.
