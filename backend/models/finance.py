"""Financial models: Fatture, Cassa, Permute"""
from pydantic import BaseModel, Field
from typing import List, Optional, Dict

# ============ FATTURA VENDITA MODELS ============

class FatturaLineItem(BaseModel):
    codice: Optional[str] = None
    fv_type: Optional[str] = "FV"  # FV = Fornitura+Vendita, V = Solo Vendita
    descrizione: str
    unita_misura: str = "pz"
    quantita: float
    prezzo_unitario: float
    totale: float

class FatturaCreate(BaseModel):
    numero: str
    data: str
    cantiere_id: str
    client: str
    client_address: Optional[str] = None
    client_piva: Optional[str] = None
    items: List[FatturaLineItem]
    subtotale: float
    iva_percentuale: float = 20.0
    iva_importo: float
    totale: float
    metodo_pagamento: Optional[str] = None
    is_sal: Optional[bool] = False
    manodopera_ore: Optional[float] = 0
    manodopera_tariffa: Optional[float] = 0
    manodopera_totale: Optional[float] = 0

class FatturaResponse(BaseModel):
    id: str
    numero: str
    data: str
    cantiere_id: str
    cantiere_name: Optional[str] = None
    client: str
    client_address: Optional[str] = None
    client_piva: Optional[str] = None
    items: List[FatturaLineItem]
    subtotale: float
    iva_percentuale: float
    iva_importo: float
    totale: float
    status: str = "pending"
    metodo_pagamento: Optional[str] = None
    payment_method: Optional[str] = None
    is_sal: Optional[bool] = False
    sal_numero: Optional[int] = None
    manodopera_ore: Optional[float] = 0
    manodopera_tariffa: Optional[float] = 0
    manodopera_totale: Optional[float] = 0
    created_by: str
    created_by_name: Optional[str] = None
    created_at: Optional[str] = None

# ============ CASSA MODELS ============

class CassaMovimentoCreate(BaseModel):
    tipo: str  # entrata, uscita
    importo: float
    valuta: str = "EUR"  # EUR, LEK
    metodo: str = "contanti"  # contanti, banca
    banca_nome: Optional[str] = None
    descrizione: str
    categoria: Optional[str] = None
    riferimento_id: Optional[str] = None
    riferimento_tipo: Optional[str] = None
    data_movimento: Optional[str] = None
    notes: Optional[str] = None

class CassaMovimentoResponse(BaseModel):
    id: str
    tipo: str
    importo: float
    valuta: str
    metodo: str
    banca_nome: Optional[str] = None
    descrizione: str
    categoria: Optional[str] = None
    riferimento_id: Optional[str] = None
    riferimento_tipo: Optional[str] = None
    data_movimento: str
    notes: Optional[str] = None
    created_by: str
    created_by_name: Optional[str] = None
    created_at: Optional[str] = None

# ============ PERMUTE MODELS ============

class PermutaProprietaCreate(BaseModel):
    descrizione: str
    tipo: str = "immobile"  # immobile, terreno, locale, materiale
    metri_quadri: Optional[float] = None
    prezzo_mq: Optional[float] = None
    valore_stimato: float
    indirizzo: Optional[str] = None
    note: Optional[str] = None

class PermutaPagamentoCreate(BaseModel):
    importo: float
    valuta: str = "EUR"
    metodo: str = "contanti"
    banca_nome: Optional[str] = None
    note: Optional[str] = None

class PermutaCreate(BaseModel):
    fattura_id: Optional[str] = None
    cantiere_id: Optional[str] = None
    cliente_nome: str
    descrizione: str
    proprieta: List[PermutaProprietaCreate]
    note: Optional[str] = None

class PermutaProprietaResponse(BaseModel):
    id: str
    descrizione: str
    tipo: str
    metri_quadri: Optional[float] = None
    prezzo_mq: Optional[float] = None
    valore_stimato: float
    indirizzo: Optional[str] = None
    note: Optional[str] = None
    venduta: bool = False
    prezzo_vendita: Optional[float] = None
    data_vendita: Optional[str] = None
    numero_rate: Optional[int] = None
    pagamenti: List[Dict] = []
    totale_incassato: Optional[float] = 0

class PermutaResponse(BaseModel):
    id: str
    fattura_id: Optional[str] = None
    cantiere_id: Optional[str] = None
    cantiere_name: Optional[str] = None
    cliente_nome: str
    descrizione: str
    proprieta: List[PermutaProprietaResponse]
    valore_totale: float
    note: Optional[str] = None
    created_by: str
    created_by_name: Optional[str] = None
    created_at: Optional[str] = None
