# StockSwap B2B — Dead-Stock Barter & Liquidation Engine

A full-stack B2B dead-stock liquidation and barter matching platform built with **FastAPI** and **React + TypeScript + Vite**.

## Core Features
- **Smart Batch Matching (`matcher.py`):** Expiry window, discount, quantity, and cash/barter swap scoring.
- **Buyer & Seller Workflows (`workflow_v2.py`):** Custom listings for medicines & hospital instruments, scheduled delivery, and UPI/QR/advance payments.
- **Company Profile & Scheme Guard:** Business verification, compliance checks, and ERP XML exports.

## Tech Stack
- **Backend:** Python 3.9+, FastAPI, Uvicorn, SQLite / PostgreSQL
- **Frontend:** React, TypeScript, Vite, Tailwind CSS

## Local Run

### Backend
```bash
cd backend
source .venv/bin/activate
python -m uvicorn app.main:app --reload --port 8000
```

### Frontend
```bash
cd frontend
npm run dev
```
