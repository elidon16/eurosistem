"""Cantiere (construction site) models - Updated to match server.py"""
from pydantic import BaseModel
from typing import List, Optional


class CantiereCreate(BaseModel):
    name: str
    address: str
    client_name: str
    client_phone: Optional[str] = None
    capo_cantiere_id: Optional[str] = None
    start_date: Optional[str] = None
    estimated_end_date: Optional[str] = None
    budget: Optional[float] = None
    description: Optional[str] = None
    latitude: Optional[float] = None  # GPS coordinates for check-in validation
    longitude: Optional[float] = None


class CantiereResponse(BaseModel):
    id: str
    name: str
    address: Optional[str] = None
    location: Optional[str] = None
    client_name: Optional[str] = None
    client_address: Optional[str] = None
    client_vat: Optional[str] = None
    client_phone: Optional[str] = None
    capo_cantiere_id: Optional[str] = None
    capo_cantiere_name: Optional[str] = None
    start_date: Optional[str] = None
    estimated_end_date: Optional[str] = None
    budget: Optional[float] = None
    description: Optional[str] = None
    notes: Optional[str] = None
    preventivo_id: Optional[str] = None
    preventivo_number: Optional[str] = None
    preventivo_items: Optional[List[dict]] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    status: str = "attivo"
    progress: int = 0
    created_at: str


class AvanzamentoCreate(BaseModel):
    cantiere_id: str
    description: str
    progress_percentage: int
    photos: Optional[List[str]] = None
    notes: Optional[str] = None


class AvanzamentoResponse(BaseModel):
    id: str
    cantiere_id: str
    cantiere_name: Optional[str] = None
    description: str
    progress_percentage: int
    photos: Optional[List[str]] = None
    notes: Optional[str] = None
    created_by: str
    created_by_name: Optional[str] = None
    created_at: str


class MaterialeRequest(BaseModel):
    cantiere_id: str
    product_name: str
    quantity: float
    unit: str = "pz"
    notes: Optional[str] = None
    is_missing: bool = True
    urgency: str = "normale"


class MaterialeResponse(BaseModel):
    id: str
    cantiere_id: str
    cantiere_name: Optional[str] = None
    product_name: str
    quantity: float
    unit: str
    notes: Optional[str] = None
    is_missing: bool
    urgency: str
    status: str
    assigned_to: Optional[str] = None
    assigned_to_name: Optional[str] = None
    created_by: str
    created_by_name: Optional[str] = None
    created_at: str


class PresenzaCreate(BaseModel):
    cantiere_id: str
    user_id: str
    date: str
    hours_worked: float
    is_present: bool = True
    notes: Optional[str] = None


class PresenzaResponse(BaseModel):
    id: str
    cantiere_id: str
    cantiere_name: Optional[str] = None
    user_id: str
    user_name: Optional[str] = None
    date: str
    hours_worked: float
    is_present: bool
    notes: Optional[str] = None
    created_by: str
    created_by_name: Optional[str] = None
    created_at: str
    status: str = "pending"
    confirmed_by: Optional[str] = None
    confirmed_by_name: Optional[str] = None
    confirmed_at: Optional[str] = None


class AssegnazioneCreate(BaseModel):
    cantiere_id: str
    user_id: str
    date: str


class AssegnazioneResponse(BaseModel):
    id: str
    cantiere_id: str
    cantiere_name: Optional[str] = None
    cantiere_address: Optional[str] = None
    user_id: str
    user_name: Optional[str] = None
    date: str
    created_by: str
    created_by_name: Optional[str] = None
    created_at: str
