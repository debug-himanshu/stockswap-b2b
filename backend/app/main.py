from __future__ import annotations

import os
from typing import Any, Dict, List, Literal, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .agent import run_stockswap_agent

# Optional DB initialization if db.py exposes init_db / init_tables
try:
    from . import db as stock_db  # type: ignore
except Exception:
    stock_db = None

# Optional existing routers from workflow_v2 / matcher if present
try:
    from .workflow_v2 import router as workflow_v2_router  # type: ignore
except Exception:
    workflow_v2_router = None

try:
    from .matcher import router as matcher_router  # type: ignore
except Exception:
    matcher_router = None


app = FastAPI(
    title="StockSwap B2B API",
    description="B2B Medical & Hospital Deadstock Exchange, Blood SOS (30-40 km), Payments & Gemini AI Agent",
    version="1.2.0",
)

# CORS configuration for local Vite / React frontend & dev tools
env_origins = os.getenv("CORS_ALLOW_ORIGINS", "")
configured_origins = [origin.strip() for origin in env_origins.split(",") if origin.strip()]
allow_origins = configured_origins or [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins if allow_origins else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    if stock_db is not None:
        for init_fn_name in ("init_db", "init_tables", "create_tables"):
            init_fn = getattr(stock_db, init_fn_name, None)
            if callable(init_fn):
                try:
                    init_fn()
                except Exception:
                    pass


# Mount existing routers cleanly if available
if workflow_v2_router is not None:
    app.include_router(workflow_v2_router, prefix="/api")

if matcher_router is not None:
    app.include_router(matcher_router, prefix="/api")


# ---------------------------------------------------------------------------
# Request / Response Schemas for AI Agent
# ---------------------------------------------------------------------------

class ChatTurn(BaseModel):
    role: Literal["user", "assistant", "model"]
    content: str


class AgentChatRequest(BaseModel):
    message: str = Field(..., min_length=1, description="User query for StockSwap B2B AI Agent")
    role: Literal["buyer", "seller"] = Field(
        default="buyer",
        description="Active role: 'buyer' (hospital/pharmacy/recipient) or 'seller' (distributor/supplier/blood bank)",
    )
    history: Optional[List[ChatTurn]] = Field(
        default=None,
        description="Optional recent conversation turns for context",
    )


class AgentChatResponse(BaseModel):
    reply: str
    role: str
    tools_used: List[Dict[str, Any]]


# ---------------------------------------------------------------------------
# Health & AI Agent Endpoints
# ---------------------------------------------------------------------------

@app.get("/")
def root() -> Dict[str, Any]:
    return {
        "status": "ok",
        "app": "StockSwap B2B (deadstock-engine)",
        "agent_endpoint": "/api/agent/chat",
        "health_endpoint": "/health",
    }


@app.get("/health")
def health_check() -> Dict[str, str]:
    return {"status": "ok", "service": "stockswap-b2b-backend"}


@app.post("/api/v1/agent/chat", response_model=AgentChatResponse)
@app.post("/api/agent/chat", response_model=AgentChatResponse)
def agent_chat(payload: AgentChatRequest) -> AgentChatResponse:
    try:
        formatted_history = (
            [{"role": turn.role, "content": turn.content} for turn in payload.history]
            if payload.history
            else []
        )
        outcome = run_stockswap_agent(
            message=payload.message,
            role=payload.role,
            history=formatted_history,
        )
        return AgentChatResponse(
            reply=outcome["reply"],
            role=outcome["role"],
            tools_used=outcome["tools_used"],
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Agent execution failed: {exc}") from exc