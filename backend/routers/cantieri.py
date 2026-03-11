"""
Cantieri Router - Construction Sites CRUD
Extracted from server.py during refactoring
"""
from fastapi import APIRouter, Depends, HTTPException
from typing import List, Optional
import uuid
from datetime import datetime, timezone

from core.database import db
from core.security import get_current_user, require_role, can_view_finances
from models.cantiere import CantiereCreate, CantiereResponse


router = APIRouter(prefix="/cantieri", tags=["cantieri"])


@router.post("", response_model=CantiereResponse)
async def create_cantiere(data: CantiereCreate, user: dict = Depends(require_role("dirigente", "supervisor"))):
    """Create a new cantiere (construction site)"""
    capo_name = None
    if data.capo_cantiere_id:
        capo = await db.users.find_one({"id": data.capo_cantiere_id}, {"_id": 0})
        if capo:
            capo_name = capo["full_name"]
    
    new_cantiere = {
        "id": str(uuid.uuid4()),
        "name": data.name,
        "address": data.address,
        "client_name": data.client_name,
        "client_phone": data.client_phone,
        "capo_cantiere_id": data.capo_cantiere_id,
        "capo_cantiere_name": capo_name,
        "start_date": data.start_date,
        "estimated_end_date": data.estimated_end_date,
        "budget": data.budget,
        "description": data.description,
        "latitude": data.latitude,
        "longitude": data.longitude,
        "status": "attivo",
        "progress": 0,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.cantieri.insert_one(new_cantiere)
    return CantiereResponse(**new_cantiere)


@router.get("", response_model=List[CantiereResponse])
async def list_cantieri(status: Optional[str] = None, user: dict = Depends(get_current_user)):
    """List all cantieri, filtered by role and optional status"""
    query = {}
    if status:
        query["status"] = status
    
    # Capo cantiere vede solo i suoi cantieri
    if user["role"] == "capo_cantiere":
        query["capo_cantiere_id"] = user["id"]
    
    cantieri = await db.cantieri.find(query, {"_id": 0}).to_list(1000)
    
    # Nascondi budget se non autorizzato
    if not can_view_finances(user["role"]) and user["role"] != "dirigente":
        for c in cantieri:
            c["budget"] = None
    
    return [CantiereResponse(**c) for c in cantieri]


@router.get("/{cantiere_id}", response_model=CantiereResponse)
async def get_cantiere(cantiere_id: str, user: dict = Depends(get_current_user)):
    """Get a single cantiere by ID with preventivo items if linked"""
    cantiere = await db.cantieri.find_one({"id": cantiere_id}, {"_id": 0})
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    if not can_view_finances(user["role"]) and user["role"] not in ["dirigente"]:
        cantiere["budget"] = None
    
    # Populate preventivo items if cantiere has a linked preventivo
    if cantiere.get("preventivo_id"):
        preventivo = await db.preventivi.find_one({"id": cantiere["preventivo_id"]}, {"_id": 0})
        if preventivo:
            cantiere["preventivo_items"] = preventivo.get("items", [])
            cantiere["preventivo_number"] = preventivo.get("number")
    
    return CantiereResponse(**cantiere)


@router.put("/{cantiere_id}", response_model=CantiereResponse)
async def update_cantiere(
    cantiere_id: str, 
    data: CantiereCreate, 
    user: dict = Depends(require_role("dirigente", "supervisor", "capo_cantiere"))
):
    """Update an existing cantiere"""
    update_data = data.model_dump(exclude_unset=True)
    
    if data.capo_cantiere_id:
        capo = await db.users.find_one({"id": data.capo_cantiere_id}, {"_id": 0})
        if capo:
            update_data["capo_cantiere_name"] = capo["full_name"]
    
    result = await db.cantieri.update_one({"id": cantiere_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    updated = await db.cantieri.find_one({"id": cantiere_id}, {"_id": 0})
    return CantiereResponse(**updated)


@router.delete("/{cantiere_id}")
async def delete_cantiere(cantiere_id: str, user: dict = Depends(require_role("dirigente", "supervisor"))):
    """Soft delete - marks cantiere as 'chiuso'"""
    result = await db.cantieri.update_one({"id": cantiere_id}, {"$set": {"status": "chiuso"}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    return {"message": "Cantiere chiuso"}


@router.put("/{cantiere_id}/preventivo")
async def update_cantiere_preventivo(
    cantiere_id: str, 
    data: dict, 
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Update preventivo (quote) for a cantiere"""
    preventivo_items = data.get("preventivo_items", [])
    preventivo_total = data.get("preventivo_total", 0)
    
    result = await db.cantieri.update_one(
        {"id": cantiere_id},
        {"$set": {
            "preventivo_items": preventivo_items,
            "preventivo_total": preventivo_total
        }}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    return {"message": "Preventivo aggiornato"}
