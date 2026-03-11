"""
Fatture (Sales Invoices) Router - EURO SISTEM
Extracted from server.py for better modularity
"""

from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import StreamingResponse
from typing import List, Optional
from pydantic import BaseModel
from datetime import datetime, timezone
import uuid
import io

from core.database import db
from core.security import require_role

router = APIRouter(prefix="/fatture", tags=["Fatture"])


# ============ MODELS ============

class FatturaItemCreate(BaseModel):
    description: str
    quantity: float
    unit_price: float
    unit: str = "pz"
    material_id: Optional[str] = None

class FatturaCreate(BaseModel):
    cantiere_id: str
    client_name: str
    client_address: Optional[str] = None
    client_vat: Optional[str] = None
    invoice_type: str = "F"  # F = Fornitura, FV = Fornitura+Vendita
    items: List[FatturaItemCreate]
    labor_hours: Optional[float] = None
    labor_rate: Optional[float] = None
    notes: Optional[str] = None
    due_date: Optional[str] = None
    payment_method: Optional[str] = None
    is_situazione: bool = False

class FatturaResponse(BaseModel):
    id: str
    number: str
    situazione_number: Optional[int] = None
    is_situazione: bool = False
    cantiere_id: str
    cantiere_name: str
    client_name: str
    client_address: Optional[str] = None
    client_vat: Optional[str] = None
    invoice_type: str = "F"
    items: List[dict]
    labor_hours: Optional[float] = None
    labor_rate: Optional[float] = None
    labor_total: Optional[float] = None
    subtotal: float
    tax_rate: float = 20.0
    tax_amount: float
    admin_costs_amount: float = 0
    total: float
    currency: str = "EUR"
    notes: Optional[str] = None
    status: str = "draft"
    due_date: Optional[str] = None
    payment_method: Optional[str] = None
    created_at: str


# ============ ROUTES ============

@router.post("", response_model=FatturaResponse)
async def create_fattura(data: FatturaCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create a new sales invoice"""
    cantiere = await db.cantieri.find_one({"id": data.cantiere_id}, {"_id": 0})
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    # Generate invoice number (starting from 1000)
    last_fattura = await db.fatture.find_one({}, {"_id": 0, "number": 1}, sort=[("created_at", -1)])
    if last_fattura and last_fattura.get("number"):
        try:
            last_num = int(last_fattura["number"].split("-")[-1])
            next_num = max(last_num + 1, 1000)
        except:
            next_num = 1000
    else:
        next_num = 1000
    
    year = datetime.now().year
    number = f"FT-{year}-{str(next_num).zfill(4)}"
    
    # Handle situazione number for this cantiere
    situazione_number = None
    if data.is_situazione:
        last_situazione = await db.fatture.find_one(
            {"cantiere_id": data.cantiere_id, "is_situazione": True},
            {"_id": 0, "situazione_number": 1},
            sort=[("situazione_number", -1)]
        )
        if last_situazione and last_situazione.get("situazione_number"):
            situazione_number = last_situazione["situazione_number"] + 1
        else:
            situazione_number = 1
    
    # Calculate totals
    items = [item.model_dump() for item in data.items]
    subtotal = sum(item["quantity"] * item["unit_price"] for item in items)
    
    # Mark materials as invoiced
    for item in data.items:
        if item.material_id:
            await db.cantiere_materiali.update_one(
                {"id": item.material_id},
                {"$set": {"invoiced": True, "invoiced_fattura_id": None}}
            )
    
    # Calculate labor total for FV invoices
    labor_total = None
    if data.invoice_type == "FV" and data.labor_hours and data.labor_rate:
        labor_total = data.labor_hours * data.labor_rate
    
    # Calculate tax on materials + labor
    base_for_tax = subtotal + (labor_total or 0)
    tax_rate = 20.0
    tax_amount = base_for_tax * (tax_rate / 100)
    total = base_for_tax + tax_amount
    
    new_fattura = {
        "id": str(uuid.uuid4()),
        "number": number,
        "situazione_number": situazione_number,
        "is_situazione": data.is_situazione,
        "cantiere_id": data.cantiere_id,
        "cantiere_name": cantiere["name"],
        "client_name": data.client_name,
        "client_address": data.client_address,
        "client_vat": data.client_vat,
        "invoice_type": data.invoice_type,
        "items": items,
        "labor_hours": data.labor_hours if data.invoice_type == "FV" else None,
        "labor_rate": data.labor_rate if data.invoice_type == "FV" else None,
        "labor_total": labor_total,
        "subtotal": subtotal,
        "tax_rate": tax_rate,
        "tax_amount": tax_amount,
        "total": total,
        "notes": data.notes,
        "status": "draft",
        "due_date": data.due_date,
        "payment_method": data.payment_method,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.fatture.insert_one(new_fattura)
    
    # Update material references with fattura id
    for item in data.items:
        if item.material_id:
            await db.cantiere_materiali.update_one(
                {"id": item.material_id},
                {"$set": {"invoiced_fattura_id": new_fattura["id"]}}
            )
    
    new_fattura.pop("_id", None)
    return FatturaResponse(**new_fattura)


@router.get("", response_model=List[FatturaResponse])
async def list_fatture(
    cantiere_id: Optional[str] = None, 
    status: Optional[str] = None, 
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """List all sales invoices with optional filters"""
    query = {}
    if cantiere_id:
        query["cantiere_id"] = cantiere_id
    if status:
        query["status"] = status
    
    fatture = await db.fatture.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return [FatturaResponse(**f) for f in fatture]


@router.get("/{fattura_id}", response_model=FatturaResponse)
async def get_fattura(fattura_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get a single invoice by ID"""
    fattura = await db.fatture.find_one({"id": fattura_id}, {"_id": 0})
    if not fattura:
        raise HTTPException(status_code=404, detail="Fattura non trovata")
    return FatturaResponse(**fattura)


@router.put("/{fattura_id}")
async def update_fattura(fattura_id: str, data: dict, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update an existing invoice"""
    existing = await db.fatture.find_one({"id": fattura_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Fattura non trovata")
    
    update_data = {
        "cantiere_id": data.get("cantiere_id", existing.get("cantiere_id")),
        "client_name": data.get("client_name", existing.get("client_name")),
        "client_address": data.get("client_address", existing.get("client_address")),
        "client_vat": data.get("client_vat", existing.get("client_vat")),
        "items": data.get("items", existing.get("items")),
        "subtotal": data.get("subtotal", existing.get("subtotal")),
        "tax_rate": data.get("tax_rate", existing.get("tax_rate")),
        "tax_amount": data.get("tax_amount", existing.get("tax_amount")),
        "admin_costs_amount": data.get("admin_costs_amount", 0),
        "total": data.get("total", existing.get("total")),
        "currency": data.get("currency", existing.get("currency", "EUR")),
        "notes": data.get("notes", existing.get("notes")),
        "due_date": data.get("due_date", existing.get("due_date")),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    
    # Update cantiere name if cantiere_id changed
    if update_data["cantiere_id"]:
        cantiere = await db.cantieri.find_one({"id": update_data["cantiere_id"]}, {"_id": 0, "name": 1})
        if cantiere:
            update_data["cantiere_name"] = cantiere["name"]
    
    await db.fatture.update_one({"id": fattura_id}, {"$set": update_data})
    return {"message": "Fattura aggiornata"}


@router.delete("/{fattura_id}")
async def delete_fattura(fattura_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Delete an invoice (only drafts can be deleted by finanze)"""
    fattura = await db.fatture.find_one({"id": fattura_id}, {"_id": 0})
    if not fattura:
        raise HTTPException(status_code=404, detail="Fattura non trovata")
    
    if fattura.get("status") != "draft" and user["role"] != "dirigente":
        raise HTTPException(status_code=403, detail="Solo il Dirigente può eliminare fatture non in bozza")
    
    await db.fatture.delete_one({"id": fattura_id})
    return {"message": "Fattura eliminata"}


@router.put("/{fattura_id}/status")
async def update_fattura_status(fattura_id: str, data: dict, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update invoice status (draft, sent, paid, cancelled)"""
    fattura = await db.fatture.find_one({"id": fattura_id}, {"_id": 0})
    if not fattura:
        raise HTTPException(status_code=404, detail="Fattura non trovata")
    
    new_status = data.get("status")
    if new_status not in ["draft", "sent", "paid", "cancelled"]:
        raise HTTPException(status_code=400, detail="Status non valido")
    
    update_fields = {"status": new_status, "updated_at": datetime.now(timezone.utc).isoformat()}
    
    if new_status == "paid":
        update_fields["paid_date"] = data.get("paid_date", datetime.now(timezone.utc).strftime("%Y-%m-%d"))
    
    await db.fatture.update_one({"id": fattura_id}, {"$set": update_fields})
    return {"message": f"Status aggiornato a {new_status}"}
