"""
Fatture Acquisto (Purchase Invoices) Router - EURO SISTEM
Extracted from server.py for better modularity
"""

from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional
from pydantic import BaseModel
from datetime import datetime, timezone
import uuid

from core.database import db
from core.security import require_role

router = APIRouter(prefix="/fatture-acquisto", tags=["Fatture Acquisto"])


# ============ MODELS ============

class FatturaAcquistoItemCreate(BaseModel):
    code: Optional[str] = None
    description: str
    quantity: float
    unit_price: float
    unit: str = "pz"
    destination_type: str = "magazzino"  # magazzino or cantiere
    destination_id: str

class FatturaAcquistoCreate(BaseModel):
    fornitore_id: str
    number: Optional[str] = None
    invoice_date: Optional[str] = None
    items: List[FatturaAcquistoItemCreate]
    vat_rate: Optional[float] = 20.0
    notes: Optional[str] = None
    cantiere_id: Optional[str] = None  # For cost allocation
    payment_status: str = "pending"


# ============ ROUTES ============

@router.get("")
async def get_fatture_acquisto(
    fornitore_id: Optional[str] = None,
    status: Optional[str] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get all purchase invoices"""
    query = {}
    if fornitore_id:
        query["fornitore_id"] = fornitore_id
    if status:
        query["status"] = status
    
    fatture = await db.fatture_acquisto.find(query, {"_id": 0}).to_list(1000)
    
    # Add fornitore names
    for f in fatture:
        fornitore = await db.fornitori.find_one({"id": f["fornitore_id"]}, {"_id": 0, "name": 1})
        f["fornitore_name"] = fornitore["name"] if fornitore else "N/A"
    
    return fatture


@router.get("/{fattura_id}")
async def get_fattura_acquisto(fattura_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get single purchase invoice"""
    fattura = await db.fatture_acquisto.find_one({"id": fattura_id}, {"_id": 0})
    if not fattura:
        raise HTTPException(status_code=404, detail="Fattura acquisto non trovata")
    
    fornitore = await db.fornitori.find_one({"id": fattura["fornitore_id"]}, {"_id": 0})
    fattura["fornitore"] = fornitore
    
    # Add destination names to items
    for item in fattura.get("items", []):
        if item.get("destination_type") == "cantiere":
            cantiere = await db.cantieri.find_one({"id": item["destination_id"]}, {"_id": 0, "name": 1})
            item["destination_name"] = cantiere["name"] if cantiere else "N/A"
        else:
            magazzino = await db.magazzini.find_one({"id": item["destination_id"]}, {"_id": 0, "name": 1})
            item["destination_name"] = magazzino["name"] if magazzino else "N/A"
    
    return fattura


@router.post("")
async def create_fattura_acquisto(data: FatturaAcquistoCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create a new purchase invoice and update stock"""
    
    # Verify fornitore exists
    fornitore = await db.fornitori.find_one({"id": data.fornitore_id}, {"_id": 0})
    if not fornitore:
        raise HTTPException(status_code=404, detail="Fornitore non trovato")
    
    # Calculate subtotal
    subtotal = sum(item.quantity * item.unit_price for item in data.items)
    
    # Calculate VAT
    vat_rate = data.vat_rate if data.vat_rate else 20.0
    vat_amount = subtotal * (vat_rate / 100)
    total_with_vat = subtotal + vat_amount
    
    # Prepare items with destination info
    items = []
    for item in data.items:
        item_dict = {
            "code": item.code,
            "description": item.description,
            "quantity": item.quantity,
            "unit_price": item.unit_price,
            "unit": item.unit,
            "destination_type": item.destination_type,
            "destination_id": item.destination_id,
            "total": item.quantity * item.unit_price
        }
        
        # Get destination name
        if item.destination_type == "cantiere":
            cantiere = await db.cantieri.find_one({"id": item.destination_id}, {"_id": 0, "name": 1})
            item_dict["destination_name"] = cantiere["name"] if cantiere else "N/A"
        else:
            magazzino = await db.magazzini.find_one({"id": item.destination_id}, {"_id": 0, "name": 1})
            item_dict["destination_name"] = magazzino["name"] if magazzino else "N/A"
        
        items.append(item_dict)
        
        # AUTO-ADD PRODUCT TO CATALOG if code is provided
        if item.code:
            existing_product = await db.prodotti.find_one({"code": item.code})
            if not existing_product:
                new_product = {
                    "id": str(uuid.uuid4()),
                    "code": item.code,
                    "name": item.description,
                    "description": item.description,
                    "unit": item.unit,
                    "unit_price": item.unit_price,
                    "category": "Materiali",
                    "fornitore_id": data.fornitore_id,
                    "fornitore_name": fornitore["name"],
                    "active": True,
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                await db.prodotti.insert_one(new_product)
        
        # Update stock based on destination
        if item.destination_type == "magazzino":
            existing_stock = await db.stock.find_one({
                "magazzino_id": item.destination_id,
                "product_name": item.description
            })
            
            if existing_stock:
                await db.stock.update_one(
                    {"id": existing_stock["id"]},
                    {"$inc": {"quantity": item.quantity}}
                )
            else:
                new_stock = {
                    "id": str(uuid.uuid4()),
                    "magazzino_id": item.destination_id,
                    "product_code": item.code,
                    "product_name": item.description,
                    "quantity": item.quantity,
                    "unit": item.unit,
                    "unit_price": item.unit_price,
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                await db.stock.insert_one(new_stock)
        
        elif item.destination_type == "cantiere":
            existing_material = await db.cantiere_materiali.find_one({
                "cantiere_id": item.destination_id,
                "name": item.description
            })
            
            if existing_material:
                await db.cantiere_materiali.update_one(
                    {"id": existing_material["id"]},
                    {"$inc": {"quantity": item.quantity}}
                )
            else:
                new_material = {
                    "id": str(uuid.uuid4()),
                    "cantiere_id": item.destination_id,
                    "code": item.code,
                    "name": item.description,
                    "quantity": item.quantity,
                    "unit": item.unit,
                    "unit_price": item.unit_price,
                    "invoiced": True,
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                await db.cantiere_materiali.insert_one(new_material)
    
    # Create fattura record
    new_fattura = {
        "id": str(uuid.uuid4()),
        "fornitore_id": data.fornitore_id,
        "fornitore_name": fornitore["name"],
        "number": data.number or f"FA-{datetime.now().year}-{str(uuid.uuid4())[:4].upper()}",
        "invoice_date": data.invoice_date or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "items": items,
        "subtotal": subtotal,
        "vat_rate": vat_rate,
        "vat_amount": vat_amount,
        "total": total_with_vat,
        "notes": data.notes,
        "cantiere_id": data.cantiere_id,
        "payment_status": data.payment_status,
        "status": "registered",
        "created_by": user["id"],
        "created_by_name": user["full_name"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.fatture_acquisto.insert_one(new_fattura)
    new_fattura.pop("_id", None)
    
    return new_fattura


@router.put("/{fattura_id}")
async def update_fattura_acquisto(fattura_id: str, data: dict, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update purchase invoice"""
    existing = await db.fatture_acquisto.find_one({"id": fattura_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Fattura acquisto non trovata")
    
    update_fields = {
        "notes": data.get("notes", existing.get("notes")),
        "payment_status": data.get("payment_status", existing.get("payment_status")),
        "cantiere_id": data.get("cantiere_id", existing.get("cantiere_id")),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.fatture_acquisto.update_one({"id": fattura_id}, {"$set": update_fields})
    return {"message": "Fattura acquisto aggiornata"}


@router.delete("/{fattura_id}")
async def delete_fattura_acquisto(fattura_id: str, user: dict = Depends(require_role("dirigente"))):
    """Delete purchase invoice (dirigente only)"""
    fattura = await db.fatture_acquisto.find_one({"id": fattura_id}, {"_id": 0})
    if not fattura:
        raise HTTPException(status_code=404, detail="Fattura acquisto non trovata")
    
    await db.fatture_acquisto.delete_one({"id": fattura_id})
    return {"message": "Fattura acquisto eliminata"}


@router.put("/{fattura_id}/payment-status")
async def update_payment_status(fattura_id: str, data: dict, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update payment status of purchase invoice"""
    fattura = await db.fatture_acquisto.find_one({"id": fattura_id}, {"_id": 0})
    if not fattura:
        raise HTTPException(status_code=404, detail="Fattura acquisto non trovata")
    
    new_status = data.get("payment_status", "pending")
    if new_status not in ["pending", "partial", "paid"]:
        raise HTTPException(status_code=400, detail="Status non valido")
    
    update_fields = {
        "payment_status": new_status,
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    
    if new_status == "paid":
        update_fields["paid_date"] = data.get("paid_date", datetime.now(timezone.utc).strftime("%Y-%m-%d"))
    
    await db.fatture_acquisto.update_one({"id": fattura_id}, {"$set": update_fields})
    return {"message": f"Status pagamento aggiornato a {new_status}"}
