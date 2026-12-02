# StockSwap B2B (`deadstock-engine`)

**StockSwap B2B** is a full-stack B2B medical & hospital deadstock exchange, 30–40 km emergency Blood SOS network, and AI-assisted healthcare procurement platform built with **FastAPI**, **SQLite**, **React (TypeScript + Vite)**, and **Google Gemini Function Calling**.

---

## Key Features

### 1. Dual-Mode Gemini AI Copilot (Buyer & Seller)

An embedded, context-aware AI assistant (`StockSwap AI`) powered by the `google-genai` SDK with live SQLite tool calling against `stockswap.db`:

- **Buyer / Customer Mode:**
  - **Medicine & Salt Formula Search:** Queries `seller_catalog` by medicine name, clinical use, salt/details, batch code (`code_or_batch`), or city.
  - **Blood SOS & Component Finder:** Checks `blood_requests` by blood group, component type, urgency, and delivery options within a 30–40 km radius.
  - **Order & 40% Advance Calculator:** Fetches order/payment records (`orders`) and computes `ADVANCE_40_DELIVERY_60` splits (40% advance via UPI/QR, 60% on delivery).
- **Seller Mode:**
  - **Near-Expiry Deadstock Advisor:** Scans `seller_catalog` for items expiring within a configurable window (default 60 days) and suggests tiered clearance discounts (25%–35%).
  - **Auto-Listing Draft & KYC Verification:** Validates Drug License numbers and 15-character Indian GSTINs against the `users` table, flags cold-chain requirements, and generates ready-to-publish catalog drafts.

### 2. Core B2B Exchange & Blood SOS Workflows

- **Separate Buyer & Seller Accounts:** Role-based onboarding with Drug License and GSTIN tracking.
- **Medical & Instrument Catalog:** Batch-level tracking, expiry countdowns (`days_to_expiry`), cold-chain indicators, and hospital equipment listings.
- **30–40 km Blood Availability & SOS:** Component-level requests (`Whole Blood`, `Packed RBC`, `Platelets / SDP`) with scheduled delivery and pickup/drop points.
- **Flexible B2B Payments & OTP Handoff:** Supports `FULL_100` and `ADVANCE_40_DELIVERY_60` plans via custom UPI IDs and QR codes, paired with pickup/drop OTP verification.

---

## Tech Stack

- **Backend:** Python 3.9+, FastAPI, Uvicorn, SQLite (`stockswap.db`), Pydantic, `google-genai`
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Three.js / 3D UI components
- **AI Engine:** Gemini (`gemini-2.5-flash`) with multi-turn Python function calling

---

## Project Structure

~~~~text
deadstock-engine/
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI entrypoint, CORS, routers & /api/agent/chat
│   │   ├── agent.py           # Gemini AI Copilot & SQLite tool definitions
│   │   ├── workflow_v2.py     # Catalog, Blood SOS, Payments & OTP workflows
│   │   ├── db.py              # SQLite database initialization & helpers
│   │   └── matcher.py         # Peer & inventory matching logic
│   ├── stockswap.db           # SQLite database
│   └── requirements.txt
└── frontend/
    └── src/
        ├── App.tsx            # Main application shell & Buyer/Seller flows
        ├── stockswapAgent.tsx # Floating Dual-Mode AI Copilot chat widget
        ├── api.ts             # Typed API client (inventory, blood, payments, agent)
        ├── BloodQuickPage.tsx # 30-40 km Blood SOS & donation workflow
        └── LoginModal.tsx     # Role-based authentication & KYC modal
~~~~

---

## Local Setup & Running

### 1. Backend Setup

~~~~bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
pip install google-genai python-dotenv
~~~~

Create `backend/app/.env` (or `backend/.env`) and add your Gemini API key:

~~~~env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
~~~~

Start the FastAPI server:

~~~~bash
uvicorn app.main:app --reload --port 8000
~~~~

### 2. Frontend Setup

~~~~bash
cd frontend
npm install
npm run dev
~~~~

Open `http://localhost:5173` in your browser and click the **StockSwap AI** button in the bottom-right corner to switch between **Buyer / Customer** and **Seller** modes.

---

## AI Copilot API Reference

### `POST /api/agent/chat` (also aliased at `POST /api/v1/agent/chat`)

**Request Body:**

~~~~json
{
  "message": "Agle 60 din mein expire hone wala stock aur discount suggest karo",
  "role": "seller",
  "history": []
}
~~~~

**Response Body:**

~~~~json
{
  "reply": "...",
  "role": "seller",
  "tools_used": [
    {
      "tool": "get_seller_deadstock_alerts",
      "args": { "max_days_to_expiry": 60 },
      "result": { "alert_count": 2, "items": [] }
    }
  ]
}
