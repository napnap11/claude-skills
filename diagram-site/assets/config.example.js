/* config.js — site configuration (copy to config.js and edit).
   Defines window.SITE_CONFIG: brand, altitude, sections, titles, footer. */
window.SITE_CONFIG = {
  title: "My Project — Architecture",      // sidebar brand (h1)
  subtitle: "design overview",             // brand subline
  themeDefault: "dark",                    // "dark" | "light"
  storageKey: "myproj-theme",              // localStorage key for theme

  // ALTITUDE — the single most important knob.
  //   "high"  → HLD / design / business: hides node refs, raw "Source", and layer chips/legend.
  //   "low"   → LLD / review / engineering: shows refs (file:line, spec §), Source, layer chips.
  altitude: "high",
  // Fine-grained overrides (optional; default from altitude):
  // showRefs: false, showSource: false,

  // OPTIONAL architecture layers — colored chips + legend (only useful for system diagrams).
  // Omit entirely for pure business decks. Each: {key, label, match:[substrings]}.
  // Available color keys in CSS: client | go | py | ext  (rename labels freely).
  // layers: [
  //   { key:"client", label:"Client",  match:["browser","mobile app","kiosk"] },
  //   { key:"go",     label:"Backend",  match:["api","service","handler"] },
  //   { key:"py",     label:"ML / OCR", match:["model","python","inference"] },
  //   { key:"ext",    label:"External", match:["third-party","vendor","external"] },
  // ],

  // SECTIONS — the left nav. Each item id must exist in SITE_DATA.
  // Curate per audience: a high-level deck shows few, business-relevant diagrams;
  // a low-level deck shows the full set.
  sections: [
    { id: "overview", label: "Overview", kicker: "What it does",
      intro: "One-line framing of this section.",
      items: ["how-it-works", "why-it-mattered"] },
    { id: "design", label: "How It Works", kicker: "Mechanism",
      intro: "The actual approach, at the right altitude.",
      items: ["field-decision", "confidence-scale"] },
    { id: "roadmap", label: "Roadmap", kicker: "Where it's going",
      intro: "Phases and direction.",
      items: ["phases", "current-planned-target"] },
  ],

  // Plain-language display titles (data.title stays faithful to the source doc).
  titleOverrides: {
    "how-it-works": "How It Works",
    "field-decision": "How a Field Is Decided",
  },

  // Footer: an authority/priority chain + caption. Omit for none.
  footer: {
    eyebrow: "Priority",
    authority: [
      { label: "Primary signal", tone: "1" },
      { label: "Secondary", tone: "2" },
      { label: "Fallback", tone: "3" },
      { label: "Human review", tone: "4" },
    ],
    caption: "Interactive architecture overview.",
  },
};
