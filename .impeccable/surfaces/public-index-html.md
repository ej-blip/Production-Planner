---
version: 1
slug: "public-index-html"
primary_target: "public/index.html"
related_targets: ["public/bench.html","public/board.html","public/summary.html","public/history.html","public/setup.html","public/lists.html"]
---

# Production Planner app screens

Scope: every screen in public/ (Plan steps, floor board, bench iPads, day summary, history, lists, setup). Mode: Operate.
Audience and job: management plans and releases the day at a desk; bench and cage operators read targets, batches and crew and send status and requests on iPads under bright factory light.
Constraints: no gamification, no helper text, status never by colour alone, large touch targets on bench screens, standard web controls. Restyle only: every name, label and piece of wording in the app stays as it is; layouts stay, only the look changes.

## Direction contract

THESIS: The day as a planning timeline: calm white sheets where the bench colours carry the work. It refuses the blueprint grid paper and condensed-capitals drafting look it replaces.
OWN-WORLD: Cool slate-white page (#F8FAFC), white sheets with 1px #E2E8F0 borders and 16px corners, slate ink (#0F172A, #475569). One indigo accent (#4F46E5, wash #EEF2FF) for actions, selection and focus. Pastel bench colours from the team's plan picture (Sub Assembly violet, Assembly red, Testing blue, Hardware Check green, Packaging build-up pink, Packing amber, Cage slate). Plus Jakarta Sans throughout, sentence case, tabular figures.
STORY: Each person sees today's work by bench colour, who is on it and what changed, and acts with plain buttons.
FIRST VIEWPORT: A white header bar: app name, labelled day, plan and target values, live state as a green pill, actions on the right. Below, white sheets on the pale page.
FORM: Pinned by the user (mockup #3, the Kanban/Gantt/Calendar timeline style, approved 2026-12-10 on the design canvas). seed: none (direction pinned by the user; no roll)
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict and a replacement DESIGN.md.
