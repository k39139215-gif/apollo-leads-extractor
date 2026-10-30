# Apollo Leads Pipeline & Network Interceptor Architecture

> **Version:** 2.0.1  
> **Target Platform:** Chrome Extension Manifest V3 (MV3)  
> **Security Architecture:** Dual-World Script Execution (MAIN world + ISOLATED world)

---

## 1. System Overview

**Apollo Leads Pipeline** is an in-browser data extraction and lead deduplication pipeline built on Chrome Extension Manifest V3. It intercepts and normalizes B2B prospect records (verified corporate emails, LinkedIn profiles, employee headcounts, and geographic locations) by hooking in-flight API response streams rather than scraping volatile DOM markup.

```mermaid
flowchart TD
    subgraph Target Web Application [Apollo.io Web Client]
        ApolloApp[SPA React Client] -->|XHR / Fetch Request| ApolloAPI[(Apollo REST/GraphQL API)]
        ApolloAPI -->|JSON Response Stream| HookPoint[Hooked window.fetch / XMLHttpRequest]
    end

    subgraph Chrome MV3 MAIN World [injected.js: document_start]
        HookPoint --> PayloadInspector[Stream Response Cloner & JSON Parser]
        PayloadInspector --> EntityNormalizer[Lead Entity Normalizer: Name, Title, Org, Verified Email]
        EntityNormalizer -->|window.postMessage: APOLLO_API_LEADS_CAPTURED| EventBridge[Browser Event Bridge]
    end

    subgraph Chrome MV3 ISOLATED World [content.js: document_idle]
        EventBridge --> BridgeListener[window.addEventListener Message Receiver]
        BridgeListener --> DedupEngine[O(1) Hash Map Deduplication & Field Merging]
        DedupEngine --> LocalVault[(chrome.storage.local Vault)]
    end

    subgraph Extension UI & Export [popup.html]
        LocalVault --> PopupDashboard[Popup Real-Time Telemetry & Counter]
        PopupDashboard --> CSVExport[RFC 4180 CSV Exporter]
        PopupDashboard --> WebhookSync[Local Webhook / CRM Sync Engine]
    end
```

---

## 2. Dual-World Manifest V3 Architecture

In Chrome Manifest V3, standard content scripts run inside an **ISOLATED world**. This sandbox isolates DOM access and `chrome.*` extension APIs from page scripts, but prevents intercepting monkey-patched JavaScript objects (like `window.fetch`).

To achieve non-invasive, zero-scraping data collection:
1. **`world: "MAIN"` (`injected.js`):** Injected at `document_start` directly into the page's global execution context. It wraps `window.fetch` and `XMLHttpRequest.prototype.open/send`, cloning response streams passively without breaking existing client promises.
2. **`world: "ISOLATED"` (`content.js`):** Injected at `document_idle`. It listens for trusted internal `window.postMessage` broadcasts, manages persistent storage in `chrome.storage.local`, and controls DOM virtual scrollers.

---

## 3. Deduplication & Entity Resolution Engine

Prospect lists across multi-page pagination often contain duplicate entries or progressive detail enrichment (e.g., email discovered after unlocking):

```mermaid
flowchart LR
    A[Incoming Prospect Record] --> B{Primary Key Resolution}
    B -->|Has LinkedIn URL| C[Key: Normalized LinkedIn URL]
    B -->|Has Verified Email| D[Key: Normalized Email Address]
    B -->|Neither| E[Key: Slugified Name + Company]
    C & D & E --> F[Map Lookup in chrome.storage]
    F -->|Exists| G[Non-Destructive Field Merge: Keep Newest / Highest Fidelity]
    F -->|New Entry| H[Append to Local Registry]
```

### Composite Key Priority
1. **Level 1:** Clean LinkedIn Profile URL (Globally unique).
2. **Level 2:** Validated Corporate Email Address (`user@domain.com`).
3. **Level 3:** Composite string: `${first_name}-${last_name}-${organization}`.

---

## 4. Virtual Table Auto-Pagination

Apollo utilizes virtualized infinite tables where rows off-screen are removed from DOM nodes.
- **Scroll Driver:** Smooth programmatic scrolling calculates table container `scrollTop` and triggers native IntersectionObservers to fetch subsequent batch segments.
- **Auto-Paginator:** Detects next-page buttons and triggers subsequent route changes while enforcing random jitter delays ($1.5\text{s} - 3.2\text{s}$) to maintain natural interaction profiles.

---

## 5. Security & Privacy Guarantees

- **Local Storage Vault:** Extracted leads remain in `chrome.storage.local` and are never sent to third-party tracking services.
- **Passive Interception:** No credentials, user session cookies, or authorization tokens are modified or logged.
- **Zero-Scrape Stability:** Since data is gathered from typed JSON payloads rather than HTML class names, interface redesigns do not break extraction pipelines.
