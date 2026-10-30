# Apollo Leads Pipeline & Network Interceptor

<p align="center">
  <strong>Chrome Extension (Manifest V3) for Passive B2B Lead Extraction, Dual-World In-Flight Network Interception & Deduplication.</strong>
</p>

---

## Key Capabilities

- **Dual-World Manifest V3 Architecture:** Intercepts raw JSON response streams directly inside the page's `MAIN` execution world while isolating storage and extension APIs in the `ISOLATED` world.
- **Zero-Scrape Stability:** Bypasses brittle HTML / CSS selector scraping by reading clean in-flight API payloads directly from network streams.
- **Multi-Level Deduplication ($O(1)$ Hash Map):** Intelligently merges fragmented prospect data across page views using a hierarchical key priority (LinkedIn URL > Verified Email > Name + Company).
- **Virtual Table Auto-Collector:** Automatically handles virtualized table scroll triggers and multi-page pagination with natural randomized jitter delays.
- **RFC 4180 CSV Export:** Exports clean, validated prospect CSVs formatted with verified email status, titles, company domains, and geographic coordinates.

---

## System Architecture

```mermaid
flowchart LR
    A[Apollo In-Flight API Response] --> B[MAIN World Interceptor: injected.js]
    B --> C[Internal Event Bridge: postMessage]
    C --> D[ISOLATED World: content.js]
    D --> E[Deduplication & Field Merger]
    E --> F[(chrome.storage.local)]
    F --> G[Popup UI: Live Telemetry & CSV Export]
```

For the complete architectural design and technical specification, see [ARCHITECTURE.md](./ARCHITECTURE.md).

---

## Data Schema

Captured prospects conform to the clean TypeScript contract in `src/schema.ts`:

```typescript
export interface LeadEntity {
  id: string;
  name: string;
  title: string;
  company: string;
  email: string;
  email_status: 'verified' | 'unlocked' | 'extrapolated' | 'unavailable';
  linkedin: string;
  location: string;
  employees: string | number;
  website: string;
}
```

---

## Directory Structure

```text
├── ARCHITECTURE.md          # Complete technical specification and dual-world security
├── LICENSE                  # Strict Proprietary & Confidential Showcase License
├── manifest.json            # Manifest V3 configuration with dual-world declarations
├── popup.html / popup.css   # Dark-mode telemetry dashboard and export UI
├── popup.js                 # Dashboard event dispatcher and metrics aggregator
└── src/
    ├── schema.ts            # Prospect data models and message schemas
    ├── injected.ts          # Main-world prototype network hook interface
    └── content.ts           # Storage bridge, deduplication, and CSV export
```

---

## Showcase Edition Notice

> **Note:** This repository is an architectural showcase and design portfolio piece. Proprietary network hooks, internal GraphQL schema mappings, and scraping heuristics are stubbed in accordance with the [LICENSE](./LICENSE). Direct execution or cloning for commercial scraping is prohibited without prior written authorization.

---

## Author & Copyright

**Created by Kartik**  
Copyright (c) 2026 Kartik. All Rights Reserved.
