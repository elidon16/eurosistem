"""Authentication and User Management Router"""
from fastapi import APIRouter, HTTPException, Depends
from typing import List
from datetime import datetime, timezone
import uuid

from core.database import db
from core.security import (
    hash_password, verify_password, create_access_token,
    get_current_user, require_role, has_higher_role
)
from models.user import UserCreate, UserResponse, UserLogin, TokenResponse

router = APIRouter(prefix="/api", tags=["auth"])

# ============ AUTH ROUTES ============

@router.post("/auth/login", response_model=TokenResponse)
async def login(data: UserLogin):
    """Authenticate user and return JWT token"""
    user = await db.users.find_one({"username": data.username}, {"_id": 0})
    if not user or not verify_password(data.password, user.get("password", "")):
        raise HTTPException(status_code=401, detail="Credenziali non valide")
    
    if not user.get("active", True):
        raise HTTPException(status_code=403, detail="Account disattivato")
    
    token = create_access_token(user["id"], user["role"])
    return TokenResponse(
        access_token=token,
        user=UserResponse(**{k: v for k, v in user.items() if k != "password"})
    )

@router.get("/auth/me", response_model=UserResponse)
async def get_me(user: dict = Depends(get_current_user)):
    """Get current authenticated user"""
    return UserResponse(**{k: v for k, v in user.items() if k != "password"})

# ============ USER MANAGEMENT ============

@router.post("/users", response_model=UserResponse)
async def create_user(data: UserCreate, current_user: dict = Depends(require_role("dirigente", "supervisor"))):
    """Create a new user"""
    # Check if username already exists
    existing = await db.users.find_one({"username": data.username})
    if existing:
        raise HTTPException(status_code=400, detail="Username già esistente")
    
    # Check role hierarchy
    if not has_higher_role(current_user["role"], data.role):
        raise HTTPException(status_code=403, detail="Non puoi creare un utente con ruolo superiore")
    
    user = {
        "id": str(uuid.uuid4()),
        "username": data.username,
        "password": hash_password(data.password),
        "full_name": data.full_name,
        "role": data.role,
        "email": data.email,
        "phone": data.phone,
        "active": True,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.users.insert_one(user)
    return UserResponse(**{k: v for k, v in user.items() if k != "password"})

@router.get("/users", response_model=List[UserResponse])
async def get_users(current_user: dict = Depends(get_current_user)):
    """Get all users (filtered by role permissions)"""
    query = {}
    # Operai can only see themselves
    if current_user["role"] == "operaio":
        query["id"] = current_user["id"]
    
    users = await db.users.find(query, {"_id": 0, "password": 0}).to_list(1000)
    return [UserResponse(**u) for u in users]

@router.get("/users/{user_id}", response_model=UserResponse)
async def get_user(user_id: str, current_user: dict = Depends(get_current_user)):
    """Get a specific user by ID"""
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "password": 0})
    if not user:
        raise HTTPException(status_code=404, detail="Utente non trovato")
    return UserResponse(**user)

@router.put("/users/{user_id}", response_model=UserResponse)
async def update_user(user_id: str, data: UserCreate, current_user: dict = Depends(require_role("dirigente", "supervisor"))):
    """Update a user"""
    user = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="Utente non trovato")
    
    update_data = {
        "full_name": data.full_name,
        "role": data.role,
        "email": data.email,
        "phone": data.phone
    }
    
    if data.password:
        update_data["password"] = hash_password(data.password)
    
    await db.users.update_one({"id": user_id}, {"$set": update_data})
    
    updated_user = await db.users.find_one({"id": user_id}, {"_id": 0, "password": 0})
    return UserResponse(**updated_user)

@router.delete("/users/{user_id}")
async def delete_user(user_id: str, current_user: dict = Depends(require_role("dirigente", "supervisor"))):
    """Deactivate a user (soft delete)"""
    result = await db.users.update_one({"id": user_id}, {"$set": {"active": False}})
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Utente non trovato")
    return {"message": "Utente disattivato"}
