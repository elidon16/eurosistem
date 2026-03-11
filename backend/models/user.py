"""User and authentication models"""
from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime

class UserCreate(BaseModel):
    username: str
    password: str
    full_name: str
    role: str = "operaio"
    email: Optional[str] = None
    phone: Optional[str] = None

class UserResponse(BaseModel):
    id: str
    username: str
    full_name: str
    role: str
    email: Optional[str] = None
    phone: Optional[str] = None
    active: bool = True
    created_at: Optional[str] = None

class UserLogin(BaseModel):
    username: str
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
