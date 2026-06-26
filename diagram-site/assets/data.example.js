/* data.js — diagram data (copy to data.js and edit).
   window.SITE_DATA is a map of { diagramId: diagram }.

   Diagram shape:
     id        unique kebab id (matches SITE_CONFIG sections + titleOverrides)
     title     source-doc title (display title comes from titleOverrides if set)
     kind      see KINDS below
     status    optional; "superseded" shows a chip
     summary   one-line description under the card title
     mermaid   Mermaid source (for flow/graph/state/sequence). Node IDs + arrows are
               structure; put rich text in "quoted labels". Use htmlLabels-safe text.
     segments  for kind:"scale" — [{label, threshold?, note?, tone?}], tone ∈ high|medium|low|verify
     nodes     [{ id, label, desc?, ref?, front?, badge? }]
                 - desc shows in the click-through drawer (and in cards/ladders).
                 - ref shows ONLY when altitude=low (a code/spec pointer). Omit for high-level.
                 - front (flip-cards): front-face body; back face uses desc.
     edges     [{from,to,label}] — optional metadata (Mermaid carries its own edges).
     raw_ascii optional verbatim source, shown under "Source" ONLY when altitude=low.

   KINDS → renderer:
     flow | graph | state | sequence  → Mermaid (needs `mermaid`)
     ladder                           → ordered decision rows (outcome chip auto-detected
                                        from HIGH/MEDIUM/LOW/VERIFY/PASS/FAIL/… in text)
     trust-ladder | phase-ladder      → vertical numbered rungs (number parsed from label)
     scale                            → horizontal segmented bar (from `segments`)
     flip-cards                       → problem→fix flip cards (front=label+front, back=desc)
     cards | table | other (default)  → node-card grid

   Clicking any node opens the detail drawer with its desc (+ ref/outcome/layer if present).
*/
window.SITE_DATA = {
  "how-it-works": {
    id: "how-it-works", title: "How It Works", kind: "flow",
    summary: "The end-to-end flow, at a glance.",
    mermaid: `flowchart TD
  A["Step one happens"] --> B["Step two happens"]
  B --> C{"Decision?"}
  C -->|Yes| D["Outcome A"]
  C -->|No| E["Outcome B"]`,
    nodes: [
      { id: "A", label: "Step one", desc: "Plain-English explanation of step one." },
      { id: "B", label: "Step two", desc: "Plain-English explanation of step two." },
      { id: "C", label: "Decision?", desc: "What is being decided here." },
      { id: "D", label: "Outcome A", desc: "What happens on yes." },
      { id: "E", label: "Outcome B", desc: "What happens on no." },
    ],
  },

  "why-it-mattered": {
    id: "why-it-mattered", title: "Root Causes", kind: "graph",
    summary: "Causes mapped to the problems they produced.",
    mermaid: `graph LR
  A["Root cause A"] -->|causes| B1["Problem 1"]
  A -->|causes| B2["Problem 2"]
  B["Root cause B"] -->|causes| B3["Problem 3"]`,
    nodes: [
      { id: "A", label: "Root cause A", desc: "Why this caused failures." },
      { id: "B", label: "Root cause B", desc: "Why this caused failures." },
    ],
  },

  "field-decision": {
    id: "field-decision", title: "Decision Logic", kind: "flow",
    summary: "How a single item is decided.",
    mermaid: `flowchart TD
  R["Read value"] --> CK{"Validates?"}
  CK -->|Yes| OK["Accept — high confidence"]
  CK -->|No| FB["Cross-check another source"]
  FB --> AG{"Confirmed?"}
  AG -->|Yes| OK2["Accept"]
  AG -->|No| FL["Flag for review"]`,
    nodes: [
      { id: "R", label: "Read value", desc: "Where the value comes from." },
      { id: "CK", label: "Validates?", desc: "The check applied." },
      { id: "OK", label: "Accept", desc: "Trusted automatically." },
      { id: "FL", label: "Flag for review", desc: "Sent to a human." },
    ],
  },

  "confidence-scale": {
    id: "confidence-scale", title: "Confidence Levels", kind: "scale",
    summary: "What happens at each confidence level.",
    segments: [
      { label: "HIGH", threshold: "≥ 0.85", note: "auto-accept", tone: "high" },
      { label: "MEDIUM", threshold: "0.60–0.85", note: "accept · audit", tone: "medium" },
      { label: "LOW", threshold: "0.30–0.60", note: "route to human", tone: "low" },
      { label: "VERIFY", threshold: "< 0.30", note: "must confirm", tone: "verify" },
    ],
    nodes: [],
  },

  "phases": {
    id: "phases", title: "Rollout Phases", kind: "trust-ladder",
    summary: "Phased delivery, earliest first.",
    nodes: [
      { id: "p0", label: "Phase 0 — Foundations", desc: "What ships first." },
      { id: "p1", label: "Phase 1 — Core", desc: "The main capability." },
      { id: "p2", label: "Phase 2 — Hardening", desc: "Safety and guards." },
      { id: "p3", label: "Phase 3 — Scale", desc: "Throughput and reach." },
    ],
  },

  "current-planned-target": {
    id: "current-planned-target", title: "Current → Planned → Target", kind: "cards",
    summary: "Where each capability is heading.",
    nodes: [
      { id: "now", label: "TODAY", desc: "What exists now." },
      { id: "plan", label: "PLANNED", desc: "What this plan delivers." },
      { id: "target", label: "TARGET", desc: "The 12-month ideal." },
    ],
  },

  // Example: review findings as flip cards (great for review docs).
  "review-findings": {
    id: "review-findings", title: "Findings", kind: "flip-cards",
    summary: "Each issue and how it was resolved. Tap a card to flip.",
    flipTags: ["ISSUE", "RESOLVED"], flipBackTitle: "Resolution",
    nodes: [
      { id: "f1", label: "Race condition on write", front: "Two requests could both pass the guard.", desc: "Added a row lock so only one write proceeds.", ref: "low-altitude shows refs like file:line" },
      { id: "f2", label: "Unvalidated input", front: "A field was trusted without checking.", desc: "Added validation + a typed error path." },
    ],
  },
};
