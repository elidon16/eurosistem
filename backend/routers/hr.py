"""HR Router: Documenti dipendenti, Anticipi, Bonus"""
from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional
from datetime import datetime, timezone, timedelta
import uuid

from core.database import db
from core.security import get_current_user, require_role
from core.config import CATEGORIE_DOCUMENTI, TIPI_BONUS
from models.hr import DocumentoDipendenteCreate, AnticipoStipendioCreate, BonusDipendenteCreate

router = APIRouter(prefix="/api", tags=["hr"])

# ============ DOCUMENTI DIPENDENTE ROUTES ============

@router.get("/documenti-dipendente")
async def get_documenti_dipendente(
    user_id: Optional[str] = None,
    categoria: Optional[str] = None,
    scaduti: Optional[bool] = None,
    user: dict = Depends(require_role("dirigente", "finanze", "supervisor"))
):
    """Get employee documents with filters"""
    query = {}
    if user_id:
        query["user_id"] = user_id
    if categoria:
        query["categoria"] = categoria
    
    documenti = await db.documenti_dipendente.find(query, {"_id": 0}).sort("data_scadenza", 1).to_list(500)
    
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    for doc in documenti:
        if doc.get("data_scadenza"):
            doc["scaduto"] = doc["data_scadenza"] < today
        else:
            doc["scaduto"] = False
        
        # Get user name
        user_doc = await db.users.find_one({"id": doc["user_id"]}, {"_id": 0, "full_name": 1})
        doc["user_name"] = user_doc["full_name"] if user_doc else None
    
    if scaduti is not None:
        documenti = [d for d in documenti if d.get("scaduto") == scaduti]
    
    return documenti

@router.get("/documenti-dipendente/in-scadenza")
async def get_documenti_in_scadenza(
    giorni: int = 30,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get documents expiring within X days"""
    today = datetime.now(timezone.utc)
    target_date = (today + timedelta(days=giorni)).strftime("%Y-%m-%d")
    today_str = today.strftime("%Y-%m-%d")
    
    documenti = await db.documenti_dipendente.find({
        "data_scadenza": {"$gte": today_str, "$lte": target_date}
    }, {"_id": 0}).sort("data_scadenza", 1).to_list(100)
    
    for doc in documenti:
        user_doc = await db.users.find_one({"id": doc["user_id"]}, {"_id": 0, "full_name": 1})
        doc["user_name"] = user_doc["full_name"] if user_doc else None
        days_left = (datetime.strptime(doc["data_scadenza"], "%Y-%m-%d") - today).days
        doc["giorni_rimanenti"] = days_left
    
    return documenti

@router.post("/documenti-dipendente")
async def create_documento_dipendente(data: DocumentoDipendenteCreate, user: dict = Depends(require_role("dirigente", "finanze", "supervisor"))):
    """Create a new employee document"""
    documento = {
        "id": str(uuid.uuid4()),
        **data.dict(),
        "created_by": user["id"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.documenti_dipendente.insert_one(documento)
    documento.pop("_id", None)
    return documento

@router.delete("/documenti-dipendente/{doc_id}")
async def delete_documento_dipendente(doc_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Delete an employee document"""
    result = await db.documenti_dipendente.delete_one({"id": doc_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Documento non trovato")
    return {"message": "Documento eliminato"}

@router.get("/categorie-documenti")
async def get_categorie_documenti(user: dict = Depends(get_current_user)):
    """Get available document categories"""
    return CATEGORIE_DOCUMENTI

# ============ ANTICIPI STIPENDIO ROUTES ============

@router.get("/anticipi")
async def get_anticipi(
    user_id: Optional[str] = None,
    mese: Optional[int] = None,
    anno: Optional[int] = None,
    non_recuperati: Optional[bool] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get salary advances with filters"""
    query = {}
    if user_id:
        query["user_id"] = user_id
    if non_recuperati:
        query["recuperato"] = False
    
    anticipi = await db.anticipi.find(query, {"_id": 0}).sort("data_erogazione", -1).to_list(500)
    
    for ant in anticipi:
        user_doc = await db.users.find_one({"id": ant["user_id"]}, {"_id": 0, "full_name": 1})
        ant["user_name"] = user_doc["full_name"] if user_doc else None
    
    return anticipi

@router.get("/anticipi/da-recuperare/{user_id}")
async def get_anticipi_da_recuperare(user_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get non-recovered advances for a user (for payslip calculation)"""
    anticipi = await db.anticipi.find({
        "user_id": user_id,
        "recuperato": False
    }, {"_id": 0}).to_list(100)
    
    totale = sum(a.get("importo", 0) for a in anticipi)
    return {"anticipi": anticipi, "totale_da_recuperare": totale}

@router.post("/anticipi")
async def create_anticipo(data: AnticipoStipendioCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create a salary advance and register cash outflow"""
    # Verify user exists
    dipendente = await db.users.find_one({"id": data.user_id}, {"_id": 0})
    if not dipendente:
        raise HTTPException(status_code=404, detail="Dipendente non trovato")
    
    data_erogazione = data.data_erogazione or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    anticipo = {
        "id": str(uuid.uuid4()),
        "user_id": data.user_id,
        "user_name": dipendente["full_name"],
        "importo": data.importo,
        "valuta": data.valuta,
        "metodo_pagamento": data.metodo_pagamento,
        "banca_nome": data.banca_nome,
        "data_erogazione": data_erogazione,
        "note": data.note,
        "recuperato": False,
        "recuperato_in_payslip_id": None,
        "confermato_dipendente": False,
        "data_conferma": None,
        "created_by": user["id"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.anticipi.insert_one(anticipo)
    
    # Create cash outflow
    movimento = {
        "id": str(uuid.uuid4()),
        "tipo": "uscita",
        "importo": data.importo,
        "valuta": data.valuta,
        "metodo": data.metodo_pagamento,
        "banca_nome": data.banca_nome if data.metodo_pagamento == "banca" else None,
        "descrizione": f"Anticipo stipendio: {dipendente['full_name']}",
        "categoria": "anticipo_stipendio",
        "riferimento_id": anticipo["id"],
        "riferimento_tipo": "anticipo",
        "data_movimento": data_erogazione,
        "notes": data.note,
        "created_by": user["id"],
        "created_by_name": user["full_name"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.cassa_movimenti.insert_one(movimento)
    
    anticipo.pop("_id", None)
    return anticipo

@router.put("/anticipi/{anticipo_id}/conferma-dipendente")
async def conferma_anticipo_dipendente(anticipo_id: str, user: dict = Depends(get_current_user)):
    """Employee confirms receiving the advance"""
    anticipo = await db.anticipi.find_one({"id": anticipo_id}, {"_id": 0})
    if not anticipo:
        raise HTTPException(status_code=404, detail="Anticipo non trovato")
    
    # Only the employee or admin can confirm
    if anticipo["user_id"] != user["id"] and user["role"] not in ["dirigente", "finanze"]:
        raise HTTPException(status_code=403, detail="Non autorizzato")
    
    await db.anticipi.update_one({"id": anticipo_id}, {"$set": {
        "confermato_dipendente": True,
        "data_conferma": datetime.now(timezone.utc).isoformat()
    }})
    
    return {"message": "Anticipo confermato"}

@router.put("/anticipi/{anticipo_id}/recupera")
async def recupera_anticipo(anticipo_id: str, payslip_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Mark advance as recovered in payslip"""
    await db.anticipi.update_one({"id": anticipo_id}, {"$set": {
        "recuperato": True,
        "recuperato_in_payslip_id": payslip_id
    }})
    return {"message": "Anticipo recuperato"}

# ============ BONUS DIPENDENTE ROUTES ============

@router.get("/bonus")
async def get_bonus(
    user_id: Optional[str] = None,
    cantiere_id: Optional[str] = None,
    anno: Optional[int] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get employee bonuses"""
    query = {}
    if user_id:
        query["user_id"] = user_id
    if cantiere_id:
        query["cantiere_id"] = cantiere_id
    
    bonus_list = await db.bonus_dipendenti.find(query, {"_id": 0}).sort("data", -1).to_list(500)
    
    for b in bonus_list:
        user_doc = await db.users.find_one({"id": b["user_id"]}, {"_id": 0, "full_name": 1})
        b["user_name"] = user_doc["full_name"] if user_doc else None
        
        if b.get("cantiere_id"):
            cantiere = await db.cantieri.find_one({"id": b["cantiere_id"]}, {"_id": 0, "name": 1})
            b["cantiere_name"] = cantiere["name"] if cantiere else None
    
    return bonus_list

@router.post("/bonus")
async def create_bonus(data: BonusDipendenteCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create a new bonus for an employee"""
    dipendente = await db.users.find_one({"id": data.user_id}, {"_id": 0})
    if not dipendente:
        raise HTTPException(status_code=404, detail="Dipendente non trovato")
    
    bonus = {
        "id": str(uuid.uuid4()),
        "user_id": data.user_id,
        "cantiere_id": data.cantiere_id,
        "tipo_bonus": data.tipo_bonus,
        "descrizione": data.descrizione,
        "importo": data.importo,
        "data": data.data or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "note": data.note,
        "incluso_in_payslip_id": None,
        "created_by": user["id"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.bonus_dipendenti.insert_one(bonus)
    bonus.pop("_id", None)
    return bonus

@router.get("/bonus/da-includere/{user_id}")
async def get_bonus_da_includere(user_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get bonuses not yet included in a payslip for a user"""
    bonus_list = await db.bonus_dipendenti.find({
        "user_id": user_id,
        "incluso_in_payslip_id": None
    }, {"_id": 0}).to_list(100)
    
    totale = sum(b.get("importo", 0) for b in bonus_list)
    return {"bonus": bonus_list, "totale_bonus": totale}

@router.get("/tipi-bonus")
async def get_tipi_bonus(user: dict = Depends(get_current_user)):
    """Get list of bonus types"""
    return TIPI_BONUS

# ============ CRON JOB: CHECK DOCUMENT EXPIRATION ============

@router.post("/cron/check-scadenze-documenti")
async def check_scadenze_documenti(user: dict = Depends(require_role("dirigente"))):
    """Check for expiring documents and create alerts"""
    today = datetime.now(timezone.utc)
    alert_days = [30, 14, 7, 1]  # Days before expiry to alert
    
    created_alerts = []
    
    for days in alert_days:
        target_date = (today + timedelta(days=days)).strftime("%Y-%m-%d")
        
        expiring_docs = await db.documenti_dipendente.find({
            "data_scadenza": target_date
        }, {"_id": 0}).to_list(100)
        
        for doc in expiring_docs:
            user_doc = await db.users.find_one({"id": doc["user_id"]}, {"_id": 0})
            user_name = user_doc["full_name"] if user_doc else "Dipendente"
            
            # Check if alert already exists
            existing = await db.alerts.find_one({
                "riferimento_tipo": "documento_dipendente",
                "riferimento_id": doc["id"],
                "tipo": f"scadenza_{days}g"
            }, {"_id": 0})
            
            if not existing:
                alert = {
                    "id": str(uuid.uuid4()),
                    "tipo": f"scadenza_{days}g",
                    "titolo": f"Documento in scadenza tra {days} giorni",
                    "messaggio": f"Il documento '{doc['nome_documento']}' di {user_name} scade il {doc['data_scadenza']}",
                    "riferimento_tipo": "documento_dipendente",
                    "riferimento_id": doc["id"],
                    "priorita": "alta" if days <= 7 else "normale",
                    "letto": False,
                    "azione_eseguita": False,
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                await db.alerts.insert_one(alert)
                created_alerts.append(alert["id"])
    
    return {"alerts_created": len(created_alerts)}
