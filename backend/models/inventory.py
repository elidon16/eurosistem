"""Supplier, Warehouse, and Purchase Invoice models"""
from pydantic import BaseModel
from typing import List, Optional

# ============ FORNITORE MODELS ============

class FornitoreCreate(BaseModel):
    nome: str
    nipt: Optional[str] = None  # P.IVA / NIPT
    indirizzo: Optional[str] = None
    citta: Optional[str] = None
    paese: Optional[str] = "Albania"
    telefono: Optional[str] = None
    email: Optional[str] = None
    persona_contatto: Optional[str] = None
    note: Optional[str] = None

class FornitoreResponse(BaseModel):
    id: str
    nome: str
    nipt: Optional[str] = None
    indirizzo: Optional[str] = None
    citta: Optional[str] = None
    paese: Optional[str] = None
    telefono: Optional[str] = None
    email: Optional[str] = None
    persona_contatto: Optional[str] = None
    note: Optional[str] = None
    created_at: Optional[str] = None

# ============ MAGAZZINO MODELS ============

class MagazzinoCreate(BaseModel):
    nome: str
    indirizzo: Optional[str] = None
    responsabile_ids: List[str] = []
    note: Optional[str] = None
    tipo: str = "principale"  # principale, secondario, cantiere

class MagazzinoResponse(BaseModel):
    id: str
    nome: str
    indirizzo: Optional[str] = None
    responsabile_ids: List[str] = []
    responsabili: List[dict] = []
    note: Optional[str] = None
    tipo: str = "principale"
    created_at: Optional[str] = None

# ============ FATTURA ACQUISTO MODELS ============

class FatturaAcquistoLineItem(BaseModel):
    codice: Optional[str] = None
    descrizione: str
    quantita: float
    unita_misura: str = "pz"
    prezzo_unitario: float
    totale: float
    destinazione_tipo: Optional[str] = None  # cantiere, magazzino
    destinazione_id: Optional[str] = None

class FatturaAcquistoCreate(BaseModel):
    numero: str
    data: str
    fornitore_id: str
    items: List[FatturaAcquistoLineItem]
    subtotale: float
    iva_percentuale: float = 20.0
    iva_importo: float
    totale: float
    note: Optional[str] = None

class FatturaAcquistoResponse(BaseModel):
    id: str
    numero: str
    data: str
    fornitore_id: str
    fornitore_nome: Optional[str] = None
    items: List[FatturaAcquistoLineItem]
    subtotale: float
    iva_percentuale: float
    iva_importo: float
    totale: float
    note: Optional[str] = None
    status: str = "pending"
    payment_method: Optional[str] = None
    created_by: str
    created_by_name: Optional[str] = None
    created_at: Optional[str] = None

# ============ STOCK MODELS ============

class StockMovement(BaseModel):
    from_type: str  # magazzino
    from_id: str
    to_type: str  # cantiere, magazzino
    to_id: str
    prodotto_codice: str
    prodotto_nome: str
    quantita: float
    note: Optional[str] = None
