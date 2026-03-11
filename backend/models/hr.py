"""HR models: Documenti, Anticipi, Bonus, Payroll"""
from pydantic import BaseModel
from typing import Optional, List, Dict

# ============ DOCUMENTI DIPENDENTE MODELS ============

class DocumentoDipendenteCreate(BaseModel):
    user_id: str
    categoria: str
    nome_documento: str
    file_url: str
    data_scadenza: Optional[str] = None
    note: Optional[str] = None

# ============ ANTICIPI STIPENDIO MODELS ============

class AnticipoStipendioCreate(BaseModel):
    user_id: str
    importo: float
    valuta: str = "EUR"
    metodo_pagamento: str = "contanti"  # contanti, banca
    banca_nome: Optional[str] = None
    data_erogazione: Optional[str] = None
    note: Optional[str] = None

# ============ BONUS DIPENDENTE MODELS ============

class BonusDipendenteCreate(BaseModel):
    user_id: str
    cantiere_id: Optional[str] = None
    tipo_bonus: str
    descrizione: Optional[str] = None
    importo: float
    data: Optional[str] = None
    note: Optional[str] = None

# ============ PAYROLL MODELS ============

class CostoOperaioConfig(BaseModel):
    user_id: str
    costo_orario: float
    tipo_contratto: str = "orario"  # orario, mensile

class OperaioPresenzaInput(BaseModel):
    user_id: str
    cantiere_id: str
    date: str
    hours: float
    notes: Optional[str] = None
