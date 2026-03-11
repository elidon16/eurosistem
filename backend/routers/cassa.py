"""
Cassa (Cash Management) Router - EURO SISTEM
Extracted from server.py for better modularity
"""

from fastapi import APIRouter, HTTPException, Depends
from typing import List, Optional
from pydantic import BaseModel
from datetime import datetime, timezone
import uuid

from core.database import db
from core.security import require_role

router = APIRouter(prefix="/cassa", tags=["Cassa"])

# Supported banks
BANCHE_SUPPORTATE = [
    "Intesa San Paolo",
    "BKT Bank",
    "Raiffeisen Bank",
    "Alpha Bank",
    "OTP Bank",
    "Credins Bank",
    "Tirana Bank",
    "ProCredit Bank",
    "Union Bank"
]


# ============ MODELS ============

class MovimentoCassaCreate(BaseModel):
    tipo: str  # entrata/uscita
    importo: float
    valuta: str = "EUR"
    metodo: str = "contanti"  # contanti/banca
    banca_nome: Optional[str] = None
    descrizione: str
    categoria: Optional[str] = None
    riferimento_id: Optional[str] = None
    riferimento_tipo: Optional[str] = None
    data_movimento: str
    notes: Optional[str] = None


# ============ ROUTES ============

@router.get("/saldo")
async def get_saldo_cassa(user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get current cash balances for EUR and LEK, both cash and bank (per bank)"""
    pipeline_totals = [
        {"$group": {
            "_id": {"valuta": "$valuta", "metodo": "$metodo"},
            "entrate": {"$sum": {"$cond": [{"$eq": ["$tipo", "entrata"]}, "$importo", 0]}},
            "uscite": {"$sum": {"$cond": [{"$eq": ["$tipo", "uscita"]}, "$importo", 0]}}
        }}
    ]
    
    pipeline_banche = [
        {"$match": {"metodo": "banca", "banca_nome": {"$ne": None}}},
        {"$group": {
            "_id": {"valuta": "$valuta", "banca": "$banca_nome"},
            "entrate": {"$sum": {"$cond": [{"$eq": ["$tipo", "entrata"]}, "$importo", 0]}},
            "uscite": {"$sum": {"$cond": [{"$eq": ["$tipo", "uscita"]}, "$importo", 0]}}
        }}
    ]
    
    totals_results = await db.cassa_movimenti.aggregate(pipeline_totals).to_list(None)
    banche_results = await db.cassa_movimenti.aggregate(pipeline_banche).to_list(None)
    
    saldo = {
        "EUR": {"contanti": 0, "banca": 0, "totale": 0, "banche": {}},
        "LEK": {"contanti": 0, "banca": 0, "totale": 0, "banche": {}}
    }
    
    for banca in BANCHE_SUPPORTATE:
        saldo["EUR"]["banche"][banca] = 0
        saldo["LEK"]["banche"][banca] = 0
    
    for r in totals_results:
        valuta = r["_id"]["valuta"]
        metodo = r["_id"]["metodo"]
        balance = r["entrate"] - r["uscite"]
        if valuta in saldo:
            if metodo == "contanti":
                saldo[valuta]["contanti"] = balance
            elif metodo == "banca":
                saldo[valuta]["banca"] = balance
    
    for r in banche_results:
        valuta = r["_id"]["valuta"]
        banca = r["_id"]["banca"]
        balance = r["entrate"] - r["uscite"]
        if valuta in saldo and banca:
            saldo[valuta]["banche"][banca] = balance
    
    saldo["EUR"]["totale"] = saldo["EUR"]["contanti"] + saldo["EUR"]["banca"]
    saldo["LEK"]["totale"] = saldo["LEK"]["contanti"] + saldo["LEK"]["banca"]
    
    return saldo


@router.get("/movimenti")
async def get_movimenti_cassa(
    valuta: Optional[str] = None,
    tipo: Optional[str] = None,
    metodo: Optional[str] = None,
    data_da: Optional[str] = None,
    data_a: Optional[str] = None,
    limit: int = 100,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get cash movements with filters"""
    query = {}
    if valuta:
        query["valuta"] = valuta
    if tipo:
        query["tipo"] = tipo
    if metodo:
        query["metodo"] = metodo
    if data_da:
        query["data_movimento"] = {"$gte": data_da}
    if data_a:
        if "data_movimento" in query:
            query["data_movimento"]["$lte"] = data_a
        else:
            query["data_movimento"] = {"$lte": data_a}
    
    movimenti = await db.cassa_movimenti.find(query, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit)
    return movimenti


@router.post("/movimenti")
async def create_movimento_cassa(data: MovimentoCassaCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create a new cash movement"""
    if data.tipo not in ["entrata", "uscita"]:
        raise HTTPException(status_code=400, detail="Tipo deve essere 'entrata' o 'uscita'")
    
    if data.metodo not in ["contanti", "banca"]:
        raise HTTPException(status_code=400, detail="Metodo deve essere 'contanti' o 'banca'")
    
    if data.metodo == "banca" and not data.banca_nome:
        raise HTTPException(status_code=400, detail="Banca richiesta per pagamenti bancari")
    
    new_movimento = {
        "id": str(uuid.uuid4()),
        "tipo": data.tipo,
        "importo": data.importo,
        "valuta": data.valuta,
        "metodo": data.metodo,
        "banca_nome": data.banca_nome if data.metodo == "banca" else None,
        "descrizione": data.descrizione,
        "categoria": data.categoria,
        "riferimento_id": data.riferimento_id,
        "riferimento_tipo": data.riferimento_tipo,
        "data_movimento": data.data_movimento,
        "notes": data.notes,
        "created_by": user["id"],
        "created_by_name": user["full_name"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.cassa_movimenti.insert_one(new_movimento)
    new_movimento.pop("_id", None)
    return new_movimento


@router.delete("/movimenti/{movimento_id}")
async def delete_movimento_cassa(movimento_id: str, user: dict = Depends(require_role("dirigente"))):
    """Delete a cash movement (dirigente only)"""
    movimento = await db.cassa_movimenti.find_one({"id": movimento_id}, {"_id": 0})
    if not movimento:
        raise HTTPException(status_code=404, detail="Movimento non trovato")
    
    await db.cassa_movimenti.delete_one({"id": movimento_id})
    return {"message": "Movimento eliminato"}


@router.get("/report")
async def get_cassa_report(
    year: Optional[int] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get cash report with monthly aggregations"""
    if not year:
        year = datetime.now().year
    
    pipeline_monthly = [
        {
            "$match": {
                "data_movimento": {
                    "$gte": f"{year}-01-01",
                    "$lte": f"{year}-12-31"
                }
            }
        },
        {
            "$addFields": {
                "month": {"$substr": ["$data_movimento", 5, 2]}
            }
        },
        {
            "$group": {
                "_id": {
                    "month": "$month",
                    "valuta": "$valuta",
                    "tipo": "$tipo"
                },
                "totale": {"$sum": "$importo"}
            }
        },
        {"$sort": {"_id.month": 1}}
    ]
    
    results = await db.cassa_movimenti.aggregate(pipeline_monthly).to_list(None)
    
    # Organize by month
    months = {}
    for i in range(1, 13):
        m = str(i).zfill(2)
        months[m] = {
            "EUR": {"entrate": 0, "uscite": 0, "saldo": 0},
            "LEK": {"entrate": 0, "uscite": 0, "saldo": 0}
        }
    
    for r in results:
        month = r["_id"]["month"]
        valuta = r["_id"]["valuta"]
        tipo = r["_id"]["tipo"]
        if month in months and valuta in months[month]:
            if tipo == "entrata":
                months[month][valuta]["entrate"] = r["totale"]
            else:
                months[month][valuta]["uscite"] = r["totale"]
            months[month][valuta]["saldo"] = months[month][valuta]["entrate"] - months[month][valuta]["uscite"]
    
    return {
        "year": year,
        "monthly": months,
        "totals": {
            "EUR": {
                "entrate": sum(m["EUR"]["entrate"] for m in months.values()),
                "uscite": sum(m["EUR"]["uscite"] for m in months.values()),
            },
            "LEK": {
                "entrate": sum(m["LEK"]["entrate"] for m in months.values()),
                "uscite": sum(m["LEK"]["uscite"] for m in months.values()),
            }
        }
    }


@router.get("/banche")
async def get_banche_supportate(user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get list of supported banks"""
    return BANCHE_SUPPORTATE
