"""Preventivi and Clienti models"""
from pydantic import BaseModel
from typing import List, Optional

# ============ CLIENTI MODELS ============

class ClienteCreate(BaseModel):
    nome: str
    indirizzo: Optional[str] = None
    citta: Optional[str] = None
    piva: Optional[str] = None
    telefono: Optional[str] = None
    email: Optional[str] = None
    referente: Optional[str] = None
    note: Optional[str] = None

# ============ PREVENTIVI MODELS ============

class PreventivoLineItem(BaseModel):
    nr: int
    fv_type: str = "FV"  # FV = Fornitura+Vendita, V = Solo Vendita
    codice: Optional[str] = None
    descrizione: str
    unita_misura: str = "pz"
    quantita: float
    prezzo_unitario: float
    totale: float

class PreventivoCreate(BaseModel):
    numero: str
    data: str
    cliente_id: Optional[str] = None
    cliente_nome: str
    cliente_indirizzo: Optional[str] = None
    cliente_citta: Optional[str] = None
    cliente_piva: Optional[str] = None
    oggetto: str
    items: List[PreventivoLineItem]
    subtotale: float
    iva_percentuale: float = 20.0
    iva_importo: float
    totale: float
    validita_giorni: int = 30
    note: Optional[str] = None
    condizioni: Optional[str] = None
