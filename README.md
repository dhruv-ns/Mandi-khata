# Mandi Khata

**Voice-First Inventory & Digital Accounting Assistant for Indian Mandi Traders**  
Built for the **Scaler × Wispr "India Runs on Voice" Hackathon**.

> **One spoken transaction = One inventory update + One party ledger update + One auditable transaction record.**

Mandi Khata converts natural Hindi, Hinglish, and English mandi commands into synchronized inventory movements, party khata (receivable/payable) updates, and auditable transaction records — without requiring external AI API keys, paid cloud services, or mandatory environment variables.

---

## Architecture & Component Responsibilities

| Component | Responsibility |
| --- | --- |
| **Wispr Flow** (external desktop/mobile app) | Speech-to-text dictation into the focused Mandi Khata command input |
| **Mandi Khata Deterministic Parser** | Understands Hindi, Hinglish & English business commands, fractions (`dedh`, `dhai`, `sawa`, `paune`, `saadhe`), units, and queries locally without an LLM |
| **Transaction Engine** | Validates stock/bori rules, computes totals server-side, and executes atomic SQLite updates |
| **SQLite (`node:sqlite`)** | Persists businesses, parties, commodities, transactions, payments, inventory movements, and audit logs |
| **Express + React (Vite + Tailwind + Recharts)** | Serves the REST API and mobile-first UI on port `3000` |
| **Docker & Docker Compose** | Runs the complete production stack with one command and a persistent SQLite volume |

---

## Quick Start with Docker (Recommended for Evaluators)

No `.env` file, API keys, or local database installation required:

```bash
git clone <your-repo-url>
cd mandi-khata
docker-compose up --build
```

Then open **http://localhost:3000** in your browser.

On first startup, Mandi Khata automatically:
1. Initializes the SQLite schema in `/app/data/mandi-khata.sqlite` (persisted via the `mandi_khata_data` Docker volume).
2. Seeds demonstration mandi data idempotently (5 parties, 5 commodities, and sample transactions).
3. Serves the compiled React frontend and REST API on port `3000`.

---

## Local Development Setup (Node.js >= 22.5 / 24)

```bash
# 1. Install backend and frontend dependencies
npm run install:all

# 2. Build React production assets (optional for prod preview)
npm run build

# 3. Run unit & integration tests (40 tests)
npm test

# 4. Start production server on http://localhost:3000
npm start
```

For hot-reload development (backend on `:3000`, Vite dev server on `:5173`):
```bash
npm install
npm run dev
```

---

## Wispr Flow Integration & Text Fallback

Mandi Khata uses **Wispr Flow** as its primary voice-dictation layer:
1. Open the **Voice Assistant** tab and click **Focus Input for Wispr Flow** (or click directly in the command box).
2. Activate Wispr Flow using your configured shortcut (e.g., `Ctrl + Win` on Windows by default).
3. Speak naturally in Hindi, Hinglish, or English — Wispr Flow inserts the transcribed text into the focused input.
4. Review or edit the transcript if needed, then click **Send Command**.
5. Review the parsed preview card and click **Confirm & Save** (nothing commits to SQLite until confirmed).

### External Prerequisites for Wispr Flow
Wispr Flow is an external dictation application and requires its own installation, account setup, microphone permissions, and internet connection on the user's device. Mandi Khata does not depend on Wispr Flow APIs or detect Wispr Flow installation status.

### Full Manual Text Fallback
If Wispr Flow is unavailable (or inside headless/Docker evaluation environments), traders can type any command directly into the exact same input field. Dictated and typed commands go through the **identical deterministic parser and transaction engine**.

Optional browser `SpeechSynthesis` is used purely to read confirmation summaries aloud when browser voices are available, and degrades gracefully if unsupported.

---

## Supported Hindi / Hinglish / English Commands

### Transactions
- **Sale (Credit / Partial / Cash):**
  - `"Ramesh ko 60 kilo aloo diye, rate 25 rupaye kilo."`
  - `"Ramesh ko 50 kilo aloo diye 24 rupaye kilo, 500 rupaye jama kiye."`
  - `"Rajesh Agro ko 40 kilo pyaz becha 35 rupaye kilo cash."`
  - `"रमेश को ६० किलो आलू दिए, २५ रुपये किलो"`
- **Purchase:**
  - `"Suresh se 2 quintal gehun kharida 2600 rupaye quintal."`
  - `"Gupta ji se 10 bori chawal kharida 50 rupaye kilo."`
- **Payments:**
  - `"Ramesh ne 2000 rupaye diye."`
  - `"Mohan ko 1500 rupaye diye."`
- **Stock Arrival:**
  - `"Aaj 20 bori gehun aaya."`

### Fractions & Units
- **Fractions:** `dedh` (1.5), `dhai` (2.5), `sawa` (1.25), `paune do` (1.75), `saadhe teen` (3.5), `aadha` (0.5), `paav` (0.25)
- **Units:** `kg`/`kilo`, `gram`, `quintal` (100 kg), `ton` (1000 kg), `bori` (converted **only** when a commodity-specific `bori_weight_kg` is configured), `piece`

### Business Queries (Live SQLite Data)
- `"Ramesh ka kitna balance hai?"`
- `"Kitna aloo bacha hai?"`
- `"Aaj ki total sale batao."`
- `"Kal kitni purchase hui thi?"`
- `"Mohan ki last entry dikhao."`

### Corrections & Auditable Undo
- **Pending Draft Correction:** `"Nahi, 60 kilo nahi, 50 kilo."`
- **Undo / Reversal:** `"Undo karo."` / `"Last transaction cancel karo."` / `"Pichli entry hatao."`

---

## Project Structure

```text
mandi-khata/
├── client/
│   ├── src/
│   │   ├── components/       # ReceiptModal
│   │   ├── hooks/            # useSpeechReadback (optional SpeechSynthesis)
│   │   ├── layouts/          # AppLayout (responsive sidebar + mobile nav)
│   │   ├── pages/            # Dashboard, VoiceAssistant, Inventory, Parties, Transactions, Reports, Settings
│   │   ├── services/         # REST API client
│   │   ├── styles/           # Tailwind & theme tokens
│   │   └── utils/            # INR & date formatting
│   ├── index.html
│   └── package.json
├── server/
│   ├── src/
│   │   ├── config/           # Environment defaults (no mandatory env vars)
│   │   ├── database/         # SQLite connection, schema, idempotent seed data
│   │   ├── middleware/       # Request logging & safe error handling
│   │   ├── parser/           # Deterministic Hindi/Hinglish number, unit & command parser
│   │   ├── routes/           # Express REST endpoints
│   │   ├── services/         # Atomic transaction engine, ledger builder & query engine
│   │   ├── utils/            # AppError & formatting helpers
│   │   ├── app.js
│   │   └── index.js
│   └── package.json
├── tests/
│   ├── parser.test.js        # 32 deterministic parser & fraction tests
│   └── transactions.test.js  # 8 atomic transaction, ledger & reversal integration tests
├── Dockerfile
├── docker-compose.yml
├── .dockerignore
├── .gitignore
├── .env.example
└── README.md
```

---

## Pitch Deck 

### Problem & Solution
- **Validated Workflow Pain:** Indian mandi traders manage high-velocity credit and cash trades while physically handling produce, weighing crates, and negotiating prices. Paper ledgers (`bahikhata`) are slow to reconcile and easy to miscalculate; conventional typing-heavy accounting apps force traders to stop work and fill multi-field forms.
- **Mandi Khata Solution:** One natural spoken or typed command in Hindi/Hinglish (`"Ramesh ko 60 kilo aloo diye, 25 rupaye kilo"`) becomes one inventory update, one party khata entry, and one auditable receipt — always verified via a clear confirmation card before committing.

### Who It Is For
- **Mandi Traders & Arhatiyas (Commission Agents):** Daily bulk commodity sales, purchases, and credit tracking.
- **Local Kirana & Sabzi Shopkeepers:** Fast billing, fractional weights (`dedh`, `paune do`, `saadhe teen`), and customer udhaar tracking.
- **Agricultural Merchants & Aggregators:** Multi-unit handling (`kg`, `quintal`, `ton`, commodity-specific `bori` weights) and supplier payables.
- **Farmers & Small Producers:** Simple WhatsApp bill receipts for transparent settlement.

### What It Depends On & Fallback Behavior
- **Wispr Flow (External Dictation):** Provides fast, accurate Hindi/Hinglish speech-to-text into the focused command box (requires Wispr Flow installation, account, mic permission, and internet).
- **Mandi Khata Deterministic Parser (Zero-LLM):** Custom regex, Hindi number/fraction normalizer, and entity matcher running 100% locally — no OpenAI/Gemini API keys required.
- **Optional Browser SpeechSynthesis:** Reads confirmation messages aloud when supported; silently skips if unavailable without blocking workflows.
- **Manual Text Fallback:** Typing into the same command box runs the exact same parser and transaction engine if Wispr Flow is unavailable.
- **Local SQLite & Docker:** All business state persists locally in SQLite inside a Docker volume with atomic transactions.
- *Future Assumption (clearly labeled):* Optional cloud sync or an LLM fallback for rare regional dialects can be layered on later if traders request it, without changing the core deterministic safety guarantees.

### Launch Plan
- **Phase 1 — Local Mandi Onboarding (Assumption/Plan):** Pilot directly with 5–10 wholesale vegetable and grain traders in one local mandi yard to observe real slang, unit shortcuts, and bori weights.
- **Phase 2 — Early Trader Partnerships:** Add commodity/party alias presets tailored to each mandi's vocabulary based on observed pilot transcripts.
- **Phase 3 — WhatsApp Receipt Adoption:** Leverage trader-to-customer `wa.me` bill sharing as an organic trust and discovery loop.
- **Phase 4 — Regional Language Expansion & Iteration:** Expand deterministic keyword/number dictionaries (e.g., Marathi, Gujarati, Punjabi, Tamil transliterations) driven by real trader feedback.

---

## GitHub Publishing Instructions

```bash
git init
git add .
git commit -m "feat: build Mandi Khata voice-first inventory and accounting MVP"
git branch -M main
git remote add origin https://github.com/<your-username>/mandi-khata.git
git push -u origin main
```

