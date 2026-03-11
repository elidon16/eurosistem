"""Cantiere (construction site) models"""
from pydantic import BaseModel, Field
from typing import List, Optional

class CantiereCreate(BaseModel):
    name: str
    address: str
    client: str
    start_date: str
    end_date: Optional[str] = None
    status: str = "in_progress"
    description: Optional[str] = None
    budget: Optional[float] = 0
    supervisor_id: Optional[str] = None
    preventivo_id: Optional[str] = None

class CantiereResponse(BaseModel):
    id: str
    name: str
    address: str
    client: str
    start_date: str
    end_date: Optional[str] = None
    status: str
    description: Optional[str] = None
    budget: float = 0
    progress: int = 0
    supervisor_id: Optional[str] = None
    supervisor_name: Optional[str] = None
    preventivo_id: Optional[str] = None
    preventivo_numero: Optional[str] = None
    preventivo_items: Optional[List[dict]] = None
    created_at: Optional[str] = None
    total_presenze: Optional[int] = 0
    total_materials: Optional[int] = 0
    total_materiali_valore: Optional[float] = 0

class AvanzamentoCreate(BaseModel):
    cantiere_id: str
    description: str
    progress_percentage: int
    date: str
    notes: Optional[str] = None

class AvanzamentoResponse(BaseModel):
    id: str
    cantiere_id: str
    description: str
    progress_percentage: int
    date: str
    notes: Optional[str] = None
    created_by: str
    created_by_name: Optional[str] = None
    created_at: Optional[str] = None

class MaterialeRequest(BaseModel):
    cantiere_id: str
    name: str
    quantity: int
    unit: str = "pz"
    status: str = "needed"
    notes: Optional[str] = None
    codice: Optional[str] = None
    prezzo_unitario: Optional[float] = 0

class MaterialeResponse(BaseModel):
    id: str
    cantiere_id: str
    name: str
    quantity: int
    unit: str
    status: str
    notes: Optional[str] = None
    codice: Optional[str] = None
    prezzo_unitario: Optional[float] = 0
    created_by: str
    created_by_name: Optional[str] = None
    created_at: Optional[str] = None
    fatturato: Optional[bool] = False

class PresenzaCreate(BaseModel):
    cantiere_id: str
    user_id: str
    date: str
    hours: float
    notes: Optional[str] = None

class PresenzaResponse(BaseModel):
    id: str
    cantiere_id: str
    cantiere_name: Optional[str] = None
    user_id: str
    user_name: Optional[str] = None
    date: str
    hours: float
    notes: Optional[str] = None
    created_at: Optional[str] = None
    status: Optional[str] = "pending"
    confirmed_by: Optional[str] = None
    confirmed_at: Optional[str] = None

class AssegnazioneCreate(BaseModel):
    cantiere_id: str
    user_id: str
    date: str
    hours_worked: Optional[float] = 0.0

class AssegnazioneResponse(BaseModel):
    id: str
    cantiere_id: str
    cantiere_name: Optional[str] = None
    user_id: str
    user_name: Optional[str] = None
    date: str
    hours_worked: float = 0.0
    created_at: Optional[str] = None
