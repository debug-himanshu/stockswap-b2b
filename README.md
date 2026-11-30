# MediCare B2B & Blood Cold-Chain Dispatch (`deadstock-engine`)

Full-stack healthcare procurement and emergency blood dispatch platform built with **React, TypeScript, Vite, Tailwind CSS** on the frontend and **FastAPI + SQLite/PostgreSQL** on the backend.

## Completed Features
1. **Healthcare Authentication (`LoginPage.tsx`, `App.tsx`):** Sign In & Create Account tabs with role selection (**Hospital / Buyer** and **Pharma / Blood Bank**), password validation, local account persistence, and demo access.
2. **Custom Seller Profile, Location & Distance:** Sellers set custom name, location/hub, and distance (`km`) with buyer distance badges, radius slider, and nearest-first sorting.
3. **Medicine Name & Formula Search:** Search by **Medicine Name**, **Formula / Salt Composition**, or combined mode with quick formula chips, pickup/drop routing, 40% advance / 100% full payment checkout, and dynamic UPI QR.
4. **Emergency Blood Buy, Sell & Donation + Pickup Map (`BloodQuickPage.tsx`):** Within-40-km blood availability, Buy/Sell/Donate modes, custom seller payment details + custom QR image upload/URL update, and embedded OpenStreetMap + Google Maps directions.
5. **Medical Theme & Full-Page 3D Visuals (`Medical3DBackground.tsx`, `index.css`):** Clinical white/teal theme with a 3D rotating medical node/cross canvas and 3D hover cards.

## Remaining Work (Next Phase Roadmap)
1. **Full Backend Persistence for Blood Stock & Custom QRs:** Persist blood listings, orders, and uploaded custom QR assets in FastAPI SQLite/PostgreSQL endpoints (`/api/blood/...`).
2. **Real Address Geocoding & Autocomplete:** Integrate OpenStreetMap Nominatim / Google Places API for exact pickup/drop coordinates and live driving distance.
3. **Production JWT Auth & Password Hashing:** Replace client-side demo/local accounts with FastAPI JWT authentication and `bcrypt` password hashing.
4. **Automated Payment Gateway Webhooks:** Auto-verify UPI/Razorpay payments via webhooks without manual UTR entry.
5. **Docker & Cloud Deployment:** Containerize FastAPI + React build and deploy with production environment variables.

## Running Locally
- **Backend:** `.venv/bin/uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000`
- **Frontend:** `npm --prefix frontend install && npm --prefix frontend run dev`
