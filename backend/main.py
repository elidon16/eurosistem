"""
EURO SISTEM Backend - Modular Architecture
==========================================
This file provides the new modular entry point.
The old server.py is kept for backward compatibility during migration.

To use the new modular structure:
1. Import routers from routers/
2. Import models from models/
3. Import core utilities from core/

Migration Strategy:
- Phase 1: Extract core utilities (database, security, config) ✓
- Phase 2: Extract models to models/ ✓
- Phase 3: Extract routers incrementally to routers/ ✓
- Phase 4: Replace server.py with main.py (IN PROGRESS)

Current Status: Phase 4 (in progress)
Migrated routers:
- auth.py: ✓ Complete (login, register, refresh, current user)
- hr.py: ✓ Complete (documents, advances, bonuses, payslips)
- cantieri.py: ✓ Complete (CRUD cantieri)
- fatture.py: ✓ Complete (sales invoices)
- fatture_acquisto.py: ✓ Complete (purchase invoices)
- cassa.py: ✓ Complete (cash management)
"""

from fastapi import FastAPI
from starlette.middleware.cors import CORSMiddleware
import logging
import sys

# Add backend to path for imports
sys.path.insert(0, '/app/backend')

from core.database import db, shutdown_db_client
from core.config import CORS_ORIGINS

# Import routers (new modular structure)
from routers.auth import router as auth_router
from routers.hr import router as hr_router
from routers.cantieri import router as cantieri_router
from routers.fatture import router as fatture_router
from routers.fatture_acquisto import router as fatture_acquisto_router
from routers.cassa import router as cassa_router

# Create FastAPI app
app = FastAPI(
    title="EURO SISTEM API",
    description="Sistema gestionale per impresa edile EURO SISTEM - Architettura Modulare",
    version="4.1.0"
)

# Include modular routers with /api prefix
app.include_router(auth_router, prefix="/api")
app.include_router(hr_router, prefix="/api")
app.include_router(cantieri_router, prefix="/api")
app.include_router(fatture_router, prefix="/api")
app.include_router(fatture_acquisto_router, prefix="/api")
app.include_router(cassa_router, prefix="/api")

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown():
    """Clean up on shutdown"""
    await shutdown_db_client()

@app.get("/api/health")
async def health_check():
    """Health check endpoint"""
    return {"status": "healthy", "version": "4.1.0-modular", "routers": 6}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)
