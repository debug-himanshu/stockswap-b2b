# StockSwap B2B (`deadstock-engine`)

Full-stack B2B medical deadstock exchange, hospital instruments marketplace, 30–40 km emergency blood dispatch network, and role-aware AI copilot built with **FastAPI + SQLite (`stockswap.db`)** and **React + TypeScript + Vite + Tailwind CSS + Three.js**.

---

## Tech Stack & System Architecture

* **Frontend**: React, TypeScript, Vite, Tailwind CSS, Three.js (`LoginPage.tsx`, `Landbook3DShell.tsx`, `BloodQuickPage.tsx`, `stockswapAgent.tsx`, `api.ts`)
* **Backend**: Python FastAPI (`backend/app/main.py`) with CORS middleware and Pydantic request models
* **Database**: Persistent SQLite (`backend/stockswap.db`) storing `listings` and `orders` across server restarts
* **AI Copilot**: Role-aware (`Buyer` / `Seller`) assistant using Gemini with fallback support for medicine/formula search, 30–40 km blood dispatch, and payment queries

---

## Implemented Features (Latest Updates)

### 1. First-Entry 3D Medical Login & Create Account Gate

* Opens directly on a **3D Medical Login & Create Account** screen whenever the website loads, and returns to the login screen on logout.
* Centered auth card with **Sign in** and **Create Account** tabs in one view (no separate page jump), plus **Demo Buyer** and **Demo Seller** quick-access buttons.
* Interactive **Three.js 3D floating stage** with two switchable themes:
  * **Medicines & Blood Bank** (`#0f9d87`) — 3D capsules, tablets, bottles, blood bags, drops, and crosses.
  * **Instruments** (`#2b6cff`) — 3D syringes, thermometers, and medical crosses.

### 2. Seller Listing Workflow & Inventory Badges

* **Clean Seller Form**: Sellers publish medicines or hospital instruments (`Name`, `Medicine/Instrument`, `Batch/Code`, `Expiry`, `City`, `Qty`, `Rate`, `Salt/Uses`) without default payment inputs on the listing creation form.
* **Expiry & Cold-Chain Indicators**: Catalog cards display **Near-Expiry Salvage** (`<= 60 days` countdown) and **Cold-Chain (`2°C–8°C`)** badges.

### 3. 3-Step Buyer Checkout Flow (`Cart → Delivery Address → Payment`)

1. **Step 1 — Order Cart**: Search by medicine name, formula/salt, or city, add multiple items to cart, and adjust quantities.
2. **Step 2 — Delivery Address Page**: Dedicated step after clicking **Proceed to Payment →** to enter recipient/hospital name, phone, street address, landmark, city, and pincode.
3. **Step 3 — Payment & UPI Settlement Page**:
   * Supports **40% Advance + 60% Delivery** or **100% Upfront**.
   * UPI app options (**Paytm**, **Google Pay**, **PhonePe**, **BHIM / Other UPI**) and QR settlement defaulting to `kushwaha36@ptyes` (`Himanshu Kushwaha`) with optional custom UPI/QR override.

### 4. 30–40 km Emergency Blood Dispatch & OTP Verification

* Dedicated quick blood modal for **30–40 km** nearby availability and donation (`O+`, `A+`, `B+`, PRBC, FFP/Platelets) with pickup/drop points and **Pickup/Drop OTP** tracking.

---

## Project Structure

```text
deadstock-engine/
├── backend/
│   ├── app/
│   │   └── main.py              # FastAPI routes, SQLite persistence, auth, blood & AI copilot
│   └── stockswap.db             # Persistent SQLite DB (ignored via *.db)
├── frontend/
│   └── src/
│       ├── LoginPage.tsx        # Centered 3D MedStore Login & Create Account page
│       ├── Landbook3DShell.tsx  # Main app, 3D motion stage, seller form, 3-step checkout
│       ├── BloodQuickPage.tsx   # 30-40 km blood availability & dispatch
│       ├── stockswapAgent.tsx   # Role-aware Buyer/Seller AI Copilot
│       └── api.ts               # Backend API client
└── README.md
