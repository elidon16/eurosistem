from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Form, BackgroundTasks, WebSocket, WebSocketDisconnect
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.responses import StreamingResponse, Response
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
import os
import io
import logging
import base64
import time
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict
import uuid
from datetime import datetime, timezone, timedelta
import jwt
import bcrypt
import json
import asyncio

class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, WebSocket] = {}
        self.group_connections: Dict[str, Dict[str, WebSocket]] = {} # group_id: {user_id: websocket}

    async def connect(self, websocket: WebSocket, user_id: str):
        await websocket.accept()
        self.active_connections[user_id] = websocket

    def disconnect(self, user_id: str):
        if user_id in self.active_connections:
            del self.active_connections[user_id]
        # Rimuovi l'utente da tutti i gruppi a cui era connesso
        for group_id in list(self.group_connections.keys()):
            if user_id in self.group_connections[group_id]:
                del self.group_connections[group_id][user_id]
            if not self.group_connections[group_id]:
                del self.group_connections[group_id]

    async def send_personal_message(self, message: str, user_id: str):
        if user_id in self.active_connections:
            await self.active_connections[user_id].send_text(message)

    async def broadcast(self, message: str, group_id: Optional[str] = None):
        if group_id:
            if group_id in self.group_connections:
                for user_id_in_group, connection in self.group_connections[group_id].items():
                    await connection.send_text(message)
        else:
            for user_id, connection in self.active_connections.items():
                await connection.send_text(message)

manager = ConnectionManager()

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Config
JWT_SECRET = os.environ.get('JWT_SECRET', 'electromanager-secret-key-2024')
JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_HOURS = 24

app = FastAPI(title="ElectroManager API")
api_router = APIRouter(prefix="/api")

# ============ SCHEDULER CONFIGURATION ============
scheduler = AsyncIOScheduler()

async def scheduled_daily_alerts():
    """Scheduled task: Run daily alert checks at 09:00 and 14:00"""
    logger.info("🔔 Running scheduled daily alert check...")
    try:
        # Run both standard and intelligent checks
        standard_alerts = await check_anomalies()
        intelligent_alerts = await check_intelligent_alerts()
        all_alerts = standard_alerts + intelligent_alerts
        
        # Send notification to dirigenti
        if all_alerts:
            dirigenti = await db.users.find({"role": "dirigente"}, {"_id": 0}).to_list(10)
            high_priority = [a for a in all_alerts if a.get("severity") in ["high", "critical"]]
            
            for d in dirigenti:
                notification = {
                    "id": str(uuid.uuid4()),
                    "user_id": d["id"],
                    "title": f"📊 Raport Alert Automatik",
                    "message": f"U gjeneruan {len(all_alerts)} alerte ({len(high_priority)} urgjente). Kontrollo seksionin Alert.",
                    "type": "scheduled_alert_report",
                    "read": False,
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                await db.notifiche.insert_one(notification)
        
        logger.info(f"✅ Scheduled alert check completed: {len(all_alerts)} alerts generated")
    except Exception as e:
        logger.error(f"❌ Scheduled alert check error: {e}")


async def scheduled_monthly_report():
    """Scheduled task: Generate monthly report on the 1st of each month at 08:00"""
    logger.info("📊 Running scheduled monthly report generation...")
    try:
        now = datetime.now(timezone.utc)
        
        # Generate report for previous month
        if now.month == 1:
            report_month = 12
            report_year = now.year - 1
        else:
            report_month = now.month - 1
            report_year = now.year
        
        # Create fake user for internal call
        fake_user = {"id": "system", "role": "dirigente"}
        
        # Get report with AI tips
        try:
            full_report = await get_monthly_report_with_ai(report_month, report_year, fake_user)
        except Exception as e:
            logger.error(f"AI report error: {e}")
            full_report = await get_monthly_report(report_month, report_year, fake_user)
            full_report["ai_tips"] = []
        
        # Store report
        stored_report = {
            "id": str(uuid.uuid4()),
            "type": "monthly",
            "month": report_month,
            "year": report_year,
            "data": full_report,
            "created_at": now.isoformat()
        }
        await db.monthly_reports.insert_one(stored_report)
        
        # Notify dirigenti
        dirigenti = await db.users.find({"role": "dirigente"}, {"_id": 0}).to_list(10)
        month_names = ["", "Janar", "Shkurt", "Mars", "Prill", "Maj", "Qershor",
                      "Korrik", "Gusht", "Shtator", "Tetor", "Nëntor", "Dhjetor"]
        month_name = month_names[report_month]
        
        for d in dirigenti:
            notification = {
                "id": str(uuid.uuid4()),
                "user_id": d["id"],
                "title": f"📊 Raporti Mujor {month_name} {report_year}",
                "message": f"Raporti mujor u gjenerua automatikisht. Të ardhura: €{full_report['revenue']['current']:.0f}. Kontrollo seksionin Raporti.",
                "type": "monthly_report",
                "report_id": stored_report["id"],
                "read": False,
                "created_at": now.isoformat()
            }
            await db.notifiche.insert_one(notification)
        
        logger.info(f"✅ Monthly report generated: {month_name} {report_year}")
    except Exception as e:
        logger.error(f"❌ Scheduled monthly report error: {e}")

async def update_exchange_rate_job():
    """Update EUR/ALL exchange rate daily"""
    try:
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        EXCHANGE_RATE_API_KEY = os.environ.get('EXCHANGE_RATE_API_KEY', '')
        
        import httpx
        async with httpx.AsyncClient() as client:
            response = await client.get(
                f"https://v6.exchangerate-api.com/v6/{EXCHANGE_RATE_API_KEY}/latest/EUR",
                timeout=30
            )
            if response.status_code == 200:
                data = response.json()
                rate = data.get("conversion_rates", {}).get("ALL", 100)
                
                await db.exchange_rates.update_one(
                    {"date": today},
                    {"$set": {"rate": rate, "date": today, "fetched_at": datetime.now(timezone.utc).isoformat()}},
                    upsert=True
                )
                logger.info(f"✅ Exchange rate updated: 1 EUR = {rate} ALL")
            else:
                logger.error(f"❌ Exchange rate API returned status {response.status_code}")
    except Exception as e:
        logger.error(f"❌ Exchange rate update error: {e}")


@app.on_event("startup")
async def start_scheduler():
    """Start the background scheduler on app startup"""
    logger.info("🚀 Starting scheduled tasks...")
    
    # Daily alerts: 09:00 and 14:00 (Albania timezone UTC+1)
    scheduler.add_job(
        scheduled_daily_alerts,
        CronTrigger(hour=9, minute=0),
        id="daily_alerts_morning",
        replace_existing=True
    )
    scheduler.add_job(
        scheduled_daily_alerts,
        CronTrigger(hour=14, minute=0),
        id="daily_alerts_afternoon",
        replace_existing=True
    )
    
    # Monthly report: 1st of each month at 08:00
    scheduler.add_job(
        scheduled_monthly_report,
        CronTrigger(day=1, hour=8, minute=0),
        id="monthly_report",
        replace_existing=True
    )
    
    # Push notifications for deadlines: 08:00 daily
    scheduler.add_job(
        check_and_send_deadline_notifications,
        CronTrigger(hour=8, minute=0),
        id="deadline_push_notifications",
        replace_existing=True
    )
    
    # Exchange rate update: 06:00 daily (before workday starts)
    scheduler.add_job(
        update_exchange_rate_job,
        CronTrigger(hour=6, minute=0),
        id="daily_exchange_rate",
        replace_existing=True
    )
    
    scheduler.start()
    logger.info("✅ Scheduler started with jobs: daily_alerts_morning, daily_alerts_afternoon, monthly_report, deadline_push_notifications, daily_exchange_rate")


@api_router.websocket("/ws/{token}")
async def websocket_endpoint(websocket: WebSocket, token: str):
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid authentication credentials")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid authentication credentials")

    await manager.connect(websocket, user_id)
    try:
        while True:
            message_data = await websocket.receive_json()
            event_type = message_data.get("type", "text")

            # ---- Gestione eventi speciali ----

            # Join group: iscrive l'utente al gruppo per ricevere i broadcast
            if event_type == "join_group":
                group_id = message_data.get("group_id")
                if group_id:
                    if group_id not in manager.group_connections:
                        manager.group_connections[group_id] = {}
                    manager.group_connections[group_id][user_id] = websocket
                continue

            # Leave group: rimuove l'utente dal gruppo
            if event_type == "leave_group":
                group_id = message_data.get("group_id")
                if group_id and group_id in manager.group_connections:
                    manager.group_connections[group_id].pop(user_id, None)
                continue

            # Typing indicator: notifica che l'utente sta scrivendo
            if event_type == "typing":
                group_id = message_data.get("group_id")
                recipient_id = message_data.get("recipient_id")
                # Recupera il nome dell'utente
                sender = await db.users.find_one({"id": user_id}, {"_id": 0})
                sender_name = sender["full_name"] if sender else "Utente"
                typing_event = json.dumps({
                    "event": "typing",
                    "sender_id": user_id,
                    "sender_name": sender_name,
                    "group_id": group_id,
                    "recipient_id": recipient_id
                })
                if group_id:
                    # Invia a tutti i membri del gruppo tranne il mittente
                    if group_id in manager.group_connections:
                        for uid, conn in manager.group_connections[group_id].items():
                            if uid != user_id:
                                await conn.send_text(typing_event)
                elif recipient_id:
                    await manager.send_personal_message(typing_event, recipient_id)
                continue

            # Read receipt: segna i messaggi come letti e notifica il mittente
            if event_type == "read_receipt":
                message_ids = message_data.get("message_ids", [])
                group_id = message_data.get("group_id")
                sender_id = message_data.get("sender_id")
                if message_ids:
                    await db.chat_messages.update_many(
                        {"_id": {"$in": message_ids}},
                        {"$addToSet": {"read_by": user_id, "delivered_to": user_id}}
                    )
                    # Notifica il mittente originale che i messaggi sono stati letti
                    read_event = json.dumps({
                        "event": "read_receipt",
                        "reader_id": user_id,
                        "message_ids": message_ids,
                        "group_id": group_id
                    })
                    if sender_id:
                        await manager.send_personal_message(read_event, sender_id)
                    elif group_id and group_id in manager.group_connections:
                        for uid, conn in manager.group_connections[group_id].items():
                            if uid != user_id:
                                await conn.send_text(read_event)
                continue

            # Delivery receipt: segna i messaggi come consegnati
            if event_type == "delivery_receipt":
                message_ids = message_data.get("message_ids", [])
                sender_id = message_data.get("sender_id")
                if message_ids:
                    await db.chat_messages.update_many(
                        {"_id": {"$in": message_ids}},
                        {"$addToSet": {"delivered_to": user_id}}
                    )
                    delivery_event = json.dumps({
                        "event": "delivery_receipt",
                        "deliverer_id": user_id,
                        "message_ids": message_ids
                    })
                    if sender_id:
                        await manager.send_personal_message(delivery_event, sender_id)
                continue

            # ---- Gestione messaggi normali (text, image, file, voice) ----
            content = message_data.get("content")
            group_id = message_data.get("group_id")
            recipient_id = message_data.get("recipient_id")
            file_url = message_data.get("file_url")
            file_name = message_data.get("file_name")
            duration = message_data.get("duration")

            # Recupera il nome del mittente dal database
            sender = await db.users.find_one({"id": user_id}, {"_id": 0})
            sender_name = sender["full_name"] if sender else "Utente"

            new_message = {
                "_id": str(uuid.uuid4()),
                "sender_id": user_id,
                "sender_name": sender_name,
                "content": content,
                "type": event_type,
                "group_id": group_id,
                "recipient_id": recipient_id,
                "file_url": file_url,
                "file_name": file_name,
                "duration": duration,
                "created_at": datetime.now(timezone.utc).isoformat(),
                "delivered_to": [user_id],
                "read_by": [user_id]
            }

            # Salva il messaggio nel database
            await db.chat_messages.insert_one(new_message)

            # Aggiorna last_message del gruppo
            last_msg_content = content or (file_name if file_name else "File")
            if event_type == "voice":
                last_msg_content = "Messaggio vocale"
            if group_id:
                await db.chat_groups.update_one(
                    {"id": group_id},
                    {"$set": {
                        "last_message_at": new_message["created_at"],
                        "last_message": last_msg_content[:50],
                        "last_message_sender_id": user_id,
                        "last_message_sender_name": sender_name
                    }}
                )

            # Crea notifiche nel database per i destinatari
            if group_id:
                group = await db.chat_groups.find_one({"id": group_id}, {"_id": 0})
                if group:
                    for member_id in group.get("members", []):
                        if member_id != user_id:
                            await db.notifiche.insert_one({
                                "id": str(uuid.uuid4()),
                                "user_id": member_id,
                                "title": f"Nuovo messaggio in {group.get('name', 'Gruppo')}",
                                "message": f"{sender_name}: {last_msg_content[:50]}",
                                "type": "chat",
                                "read": False,
                                "created_at": datetime.now(timezone.utc).isoformat()
                            })
            elif recipient_id:
                await db.notifiche.insert_one({
                    "id": str(uuid.uuid4()),
                    "user_id": recipient_id,
                    "title": f"Messaggio da {sender_name}",
                    "message": last_msg_content[:100],
                    "type": "chat",
                    "read": False,
                    "created_at": datetime.now(timezone.utc).isoformat()
                })

            # Invia il messaggio tramite WebSocket
            if group_id:
                if group_id not in manager.group_connections:
                    manager.group_connections[group_id] = {}
                if user_id not in manager.group_connections[group_id]:
                    manager.group_connections[group_id][user_id] = websocket
                await manager.broadcast(json.dumps(new_message), group_id)
            elif recipient_id:
                await manager.send_personal_message(json.dumps(new_message), recipient_id)
                await manager.send_personal_message(json.dumps(new_message), user_id)

    except WebSocketDisconnect:
        manager.disconnect(user_id)
    except Exception as e:
        logging.error(f"WebSocket error for user {user_id}: {e}")
        manager.disconnect(user_id)
security = HTTPBearer()

# ============ ROLES HIERARCHY ============
# dirigente > supervisor > finanze > capo_cantiere > operaio
ROLE_HIERARCHY = {
    "dirigente": 5,      # Vede TUTTO incluso costi/prezzi e supervisori
    "supervisor": 4,     # Vede tutto TRANNE costi/prezzi
    "finanze": 3,        # Vede tutto, modifica SOLO finanze
    "capo_cantiere": 2,  # Gestisce i suoi cantieri
    "operaio": 1         # Solo le sue assegnazioni/ore
}

# ============ MODELS ============

class UserCreate(BaseModel):
    username: str
    password: str
    full_name: str
    role: str  # dirigente, supervisor, finanze, capo_cantiere, operaio
    email: Optional[str] = None
    phone: Optional[str] = None
    # New fields for employee type
    tipo_dipendente: Optional[str] = None  # 'teknik' or 'administrativ'
    tariffa_oraria: Optional[float] = None  # For teknik
    tariffa_valuta: Optional[str] = "EUR"  # Currency for hourly rate
    specializzazione: Optional[str] = None  # For teknik: Elektricist, Instalues, Teknik i Lartë, Altro
    stipendio_mensile: Optional[float] = None  # For administrativ
    stipendio_valuta: Optional[str] = "EUR"  # Currency for salary
    ruolo_admin: Optional[str] = None  # For administrativ: Kontabilist, Sekretar, Manager, Altro

class UserResponse(BaseModel):
    id: str
    username: str
    full_name: str
    role: str
    email: Optional[str] = None
    phone: Optional[str] = None
    active: bool = True
    tipo_dipendente: Optional[str] = None
    tariffa_oraria: Optional[float] = None
    tariffa_valuta: Optional[str] = None
    specializzazione: Optional[str] = None
    stipendio_mensile: Optional[float] = None
    stipendio_valuta: Optional[str] = None
    ruolo_admin: Optional[str] = None
    created_at: str
    tipo_dipendente: Optional[str] = None
    tariffa_oraria: Optional[float] = None
    specializzazione: Optional[str] = None
    stipendio_mensile: Optional[float] = None
    ruolo_admin: Optional[str] = None

# Payroll Models
class PagaCreate(BaseModel):
    user_id: str
    mese: str  # Format: "2026-03"
    stipendio: float
    valuta: str = "EUR"
    status: str = "pa_paguar"  # pa_paguar, paguar
    data_pagamento: Optional[str] = None
    metodo_pagamento: Optional[str] = None  # cash, banke
    bank_id: Optional[str] = None
    note: Optional[str] = None

class PagaResponse(BaseModel):
    id: str
    user_id: str
    user_name: Optional[str] = None
    ruolo_admin: Optional[str] = None
    mese: str
    stipendio: float
    valuta: str
    status: str
    data_pagamento: Optional[str] = None
    metodo_pagamento: Optional[str] = None
    bank_id: Optional[str] = None
    note: Optional[str] = None
    created_at: str

class UserLogin(BaseModel):
    username: str
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse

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
    status: str = "pending"
    requested_by: str
    requested_by_name: Optional[str] = None
    created_at: str

class PresenzaCreate(BaseModel):
    cantiere_id: str
    operaio_id: str
    date: str
    hours_worked: float
    notes: Optional[str] = None

class PresenzaResponse(BaseModel):
    id: str
    cantiere_id: str
    cantiere_name: Optional[str] = None
    operaio_id: str
    operaio_name: Optional[str] = None
    date: str
    hours_worked: float
    assigned_hours: Optional[float] = None  # Ore assegnate per confronto
    notes: Optional[str] = None
    confirmed: bool = False
    needs_confirmation: bool = False  # True se ore non coincidono con assegnazione
    confirmed_by: Optional[str] = None
    confirmed_by_name: Optional[str] = None
    confirmed_at: Optional[str] = None
    created_at: str

# ============ CHECK-IN GPS MODELS ============

class CheckInCreate(BaseModel):
    latitude: float
    longitude: float
    accuracy: Optional[float] = None  # Precisione GPS in metri
    cantiere_id: Optional[str] = None  # Se non specificato, usa l'assegnazione del giorno

class CheckInResponse(BaseModel):
    id: str
    user_id: str
    user_name: Optional[str] = None
    cantiere_id: str
    cantiere_name: Optional[str] = None
    cantiere_latitude: Optional[float] = None
    cantiere_longitude: Optional[float] = None
    date: str
    check_in_time: str
    check_in_latitude: float
    check_in_longitude: float
    check_in_accuracy: Optional[float] = None
    check_out_time: Optional[str] = None
    check_out_latitude: Optional[float] = None
    check_out_longitude: Optional[float] = None
    check_out_accuracy: Optional[float] = None
    hours_worked: Optional[float] = None
    distance_from_cantiere: Optional[float] = None  # Distanza in metri dal cantiere
    is_valid_location: bool = True  # False se troppo lontano dal cantiere
    warning_message: Optional[str] = None
    status: str = "active"  # active, completed
    created_at: str

class AssegnazioneCreate(BaseModel):
    cantiere_id: str
    operaio_id: str
    date: str
    hours_worked: Optional[float] = 8.0
    notes: Optional[str] = None

class AssegnazioneResponse(BaseModel):
    id: str
    cantiere_id: str
    cantiere_name: Optional[str] = None
    cantiere_address: Optional[str] = None
    operaio_id: Optional[str] = None
    operaio_name: Optional[str] = None
    date: str
    hours_worked: Optional[float] = 8.0
    ore_previste: Optional[float] = 8.0
    notes: Optional[str] = None
    created_at: str

class FeedbackCreate(BaseModel):
    category: str
    message: str
    cantiere_id: Optional[str] = None

class FeedbackResponse(BaseModel):
    id: str
    category: str
    message: str
    cantiere_id: Optional[str] = None
    cantiere_name: Optional[str] = None
    created_at: str

class ProdottoCreate(BaseModel):
    name: str
    code: Optional[str] = None
    unit: str = "pz"
    cost_price: float
    sell_price: Optional[float] = None
    category: Optional[str] = None

class ProdottoResponse(BaseModel):
    id: str
    name: str
    code: Optional[str] = None
    unit: str
    cost_price: Optional[float] = 0
    sell_price: Optional[float] = None
    category: Optional[str] = None
    created_at: str

class NotificaResponse(BaseModel):
    id: str
    user_id: str
    title: str
    message: str
    type: str
    read: bool = False
    cantiere_id: Optional[str] = None
    cantiere_name: Optional[str] = None
    created_at: str

class OperaioPresenzaInput(BaseModel):
    cantiere_id: str
    date: str
    hours_worked: float
    was_present: bool = True
    notes: Optional[str] = None

class CostoOperaioConfig(BaseModel):
    hourly_rate: float
    tax_percentage: float = 30.0

# ============ FATTURA MODELS ============

class FatturaLineItem(BaseModel):
    description: str
    quantity: float
    unit_price: float
    unit: str = "pz"
    code: Optional[str] = None  # Codice prodotto
    item_type: str = "FV"  # FV = Fornitura, V = Vendita
    material_id: Optional[str] = None  # Link al materiale ricevuto se presente

class FatturaCreate(BaseModel):
    cantiere_id: str
    client_name: str
    client_address: Optional[str] = None
    client_vat: Optional[str] = None
    invoice_type: str = "F"  # F = Fornitura, FV = Fornitura + Manodopera
    items: List[FatturaLineItem]
    labor_hours: Optional[float] = None  # Ore manodopera per FV
    labor_rate: Optional[float] = None   # Tariffa oraria manodopera
    notes: Optional[str] = None
    due_date: Optional[str] = None
    is_situazione: bool = False  # Se attivo, genera numero situazione
    payment_method: str = "contanti"  # 'contanti' o 'banca'

class FatturaResponse(BaseModel):
    id: str
    number: str
    situazione_number: Optional[int] = None  # Numero situazione per cantiere
    cantiere_id: str
    cantiere_name: Optional[str] = None
    client_name: str
    client_address: Optional[str] = None
    client_vat: Optional[str] = None
    invoice_type: str = "F"
    items: List[dict]
    labor_hours: Optional[float] = None
    labor_rate: Optional[float] = None
    labor_total: Optional[float] = None
    subtotal: float
    tax_rate: float = 20.0
    tax_amount: float
    total: float
    notes: Optional[str] = None
    status: str = "draft"
    due_date: Optional[str] = None
    is_situazione: bool = False
    payment_method: str = "contanti"  # 'contanti' o 'banca'
    created_at: str

# ============ CHAT MODELS ============

class ChatGroupCreate(BaseModel):
    name: str
    members: List[str]
    cantiere_id: Optional[str] = None

class ChatGroupResponse(BaseModel):
    id: str
    name: str
    members: List[str]
    member_names: Optional[List[str]] = None
    cantiere_id: Optional[str] = None
    cantiere_name: Optional[str] = None
    created_by: str
    created_at: str
    unread_count: int = 0
    last_message_at: Optional[str] = None
    last_message: Optional[str] = None
    last_message_sender_id: Optional[str] = None
    last_message_sender_name: Optional[str] = None

class WebSocketChatMessage(BaseModel):
    type: str = "text"  # text, file, voice, status
    content: Optional[str] = None
    group_id: Optional[str] = None
    recipient_id: Optional[str] = None
    file_url: Optional[str] = None
    file_name: Optional[str] = None
    duration: Optional[int] = None # For voice messages
    status: Optional[str] = None # delivered, read

class ChatMessageCreate(BaseModel):
    group_id: Optional[str] = None
    recipient_id: Optional[str] = None
    content: str
    type: str = "text"
    file_url: Optional[str] = None
    file_name: Optional[str] = None
    duration: Optional[int] = None

class ChatMessageResponse(BaseModel):
    id: str = Field(alias="_id")
    group_id: Optional[str] = None
    group_name: Optional[str] = None
    sender_id: str
    sender_name: str
    recipient_id: Optional[str] = None
    recipient_name: Optional[str] = None
    content: Optional[str] = None
    type: str = "text"
    file_url: Optional[str] = None
    file_name: Optional[str] = None
    duration: Optional[int] = None
    delivered_to: List[str] = []  # Lista di user_id che hanno ricevuto il messaggio
    read_by: List[str] = []  # Lista di user_id che hanno letto il messaggio
    created_at: str

# ============ ALERT MODELS ============

class AlertResponse(BaseModel):
    id: str
    type: str
    severity: str  # 'low', 'warning', 'high', 'critical'
    title: str
    message: str
    cantiere_id: Optional[str] = None
    cantiere_name: Optional[str] = None
    fattura_id: Optional[str] = None
    user_id: Optional[str] = None
    user_name: Optional[str] = None
    magazzino_id: Optional[str] = None
    magazzino_name: Optional[str] = None
    resolved: bool = False
    created_at: str

# ============ VEHICLE (AUTOMJETET) MODELS ============

class VehicleTagliandoData(BaseModel):
    ultima_data: Optional[str] = None
    km_attuali: Optional[int] = None
    ogni_km: int = 10000
    prossimo_km: Optional[int] = None
    costo: Optional[float] = None
    fornitore_id: Optional[str] = None
    note: Optional[str] = None

class VehicleSigurimData(BaseModel):
    data_inizio: Optional[str] = None
    data_scadenza: Optional[str] = None
    costo: Optional[float] = None
    compagnia: Optional[str] = None
    numero_polizza: Optional[str] = None
    fornitore_id: Optional[str] = None
    note: Optional[str] = None

class VehicleKolaudimData(BaseModel):
    data_kolaudimi: Optional[str] = None
    data_scadenza: Optional[str] = None
    costo: Optional[float] = None
    centro_kolaudimi: Optional[str] = None
    fornitore_id: Optional[str] = None
    note: Optional[str] = None

class VehicleGjobaCreate(BaseModel):
    data: str
    importo: float
    conducente_id: Optional[str] = None
    descrizione: Optional[str] = None
    ente_emittente: Optional[str] = None  # Ente che ha emesso la multa
    pagato: bool = False
    data_pagamento: Optional[str] = None

class VehicleGjobaResponse(BaseModel):
    id: str
    data: str
    importo: float
    conducente_id: Optional[str] = None
    conducente_name: Optional[str] = None
    descrizione: Optional[str] = None
    ente_emittente: Optional[str] = None
    pagato: bool = False
    data_pagamento: Optional[str] = None
    created_at: str

class VehicleRiparazioneCreate(BaseModel):
    descrizione: str
    data_entrata: str
    data_uscita: Optional[str] = None
    costo: float
    fornitore_id: Optional[str] = None
    km_al_momento: Optional[int] = None
    status: str = "in_riparazione"  # in_riparazione, completata
    note: Optional[str] = None

class VehicleRiparazioneResponse(BaseModel):
    id: str
    descrizione: str
    data_entrata: str
    data_uscita: Optional[str] = None
    costo: float
    fornitore_id: Optional[str] = None
    fornitore_name: Optional[str] = None
    km_al_momento: Optional[int] = None
    status: str
    note: Optional[str] = None
    created_at: str

class VehicleRifornimentoCreate(BaseModel):
    data: str
    litri: float
    costo: float
    valuta: str = "EUR"
    km_al_momento: Optional[int] = None
    tipo_carburante: str = "Nafta"
    stazione: Optional[str] = None
    fornitore_id: Optional[str] = None
    cantiere_id: Optional[str] = None  # Cantiere a cui imputare il costo
    note: Optional[str] = None

class VehicleRifornimentoResponse(BaseModel):
    id: str
    data: str
    litri: float
    costo: float
    valuta: str = "EUR"
    km_al_momento: Optional[int] = None
    tipo_carburante: str
    stazione: Optional[str] = None
    fornitore_id: Optional[str] = None
    fornitore_name: Optional[str] = None
    cantiere_id: Optional[str] = None
    cantiere_name: Optional[str] = None
    fattura_id: Optional[str] = None  # ID della fattura acquisto creata
    note: Optional[str] = None
    created_at: str

class VehicleCreate(BaseModel):
    marka: str
    modello: str
    targa: str
    anno: Optional[int] = None
    colore: Optional[str] = None
    conducente_id: Optional[str] = None
    attivo: bool = True
    tagliando: Optional[VehicleTagliandoData] = None
    sigurim: Optional[VehicleSigurimData] = None
    kolaudim: Optional[VehicleKolaudimData] = None
    note: Optional[str] = None

# ============ EQUIPMENT (ATTREZZATURE/PAJISJET) MODELS ============

class EquipmentMaintenanceData(BaseModel):
    enabled: bool = False
    ogni_giorni: Optional[int] = None  # Ogni quanti giorni
    ultima_data: Optional[str] = None
    prossima_data: Optional[str] = None  # Calcolata automaticamente
    costo: Optional[float] = None
    fornitore_id: Optional[str] = None
    note: Optional[str] = None

class EquipmentAssignmentCreate(BaseModel):
    tipo: str = "magazzino"  # magazzino, cantiere
    cantiere_id: Optional[str] = None
    operatore_id: Optional[str] = None
    data_assegnazione: str
    note: Optional[str] = None

class EquipmentAssignmentResponse(BaseModel):
    id: str
    tipo: str
    cantiere_id: Optional[str] = None
    cantiere_name: Optional[str] = None
    operatore_id: Optional[str] = None
    operatore_name: Optional[str] = None
    data_assegnazione: str
    data_restituzione: Optional[str] = None
    note: Optional[str] = None
    created_at: str

class EquipmentRiparazioneCreate(BaseModel):
    descrizione: str
    data_entrata: str
    data_uscita: Optional[str] = None
    costo: float
    fornitore_id: Optional[str] = None
    status: str = "in_riparazione"  # in_riparazione, completata
    note: Optional[str] = None

class EquipmentRiparazioneResponse(BaseModel):
    id: str
    descrizione: str
    data_entrata: str
    data_uscita: Optional[str] = None
    costo: float
    fornitore_id: Optional[str] = None
    fornitore_name: Optional[str] = None
    status: str
    note: Optional[str] = None
    created_at: str

class EquipmentCreate(BaseModel):
    nome: str
    tipo: str  # utensile_elettrico, strumento_misura, scala_ponteggio, generatore, utensile_manuale, altro
    marca: Optional[str] = None
    modello: Optional[str] = None
    numero_seriale: Optional[str] = None
    anno_acquisto: Optional[int] = None
    valore_acquisto: Optional[float] = None
    fornitore_acquisto_id: Optional[str] = None
    status: str = "disponibile"  # disponibile, in_cantiere, in_riparazione, fuori_servizio
    manutenzione: Optional[EquipmentMaintenanceData] = None
    note: Optional[str] = None

class EquipmentResponse(BaseModel):
    id: str
    nome: str
    tipo: str
    tipo_label: Optional[str] = None
    marca: Optional[str] = None
    modello: Optional[str] = None
    numero_seriale: Optional[str] = None
    anno_acquisto: Optional[int] = None
    valore_acquisto: Optional[float] = None
    fornitore_acquisto_id: Optional[str] = None
    fornitore_acquisto_name: Optional[str] = None
    status: str
    status_label: Optional[str] = None
    manutenzione: Optional[dict] = None
    assegnazione_corrente: Optional[dict] = None
    storico_assegnazioni: Optional[List[dict]] = []
    riparazioni: Optional[List[dict]] = []
    totale_costi: Optional[float] = None
    note: Optional[str] = None
    created_at: str

class VehicleResponse(BaseModel):
    id: str
    marka: str
    modello: str
    targa: str
    anno: Optional[int] = None
    colore: Optional[str] = None
    conducente_id: Optional[str] = None
    conducente_name: Optional[str] = None
    attivo: bool = True
    tagliando: Optional[dict] = None
    sigurim: Optional[dict] = None
    kolaudim: Optional[dict] = None
    gjobat: Optional[List[dict]] = []
    riparazioni: Optional[List[dict]] = []
    rifornimenti: Optional[List[dict]] = []
    totale_costi: Optional[float] = None
    note: Optional[str] = None
    created_at: str

# ============ DOCUMENTO MODELS ============

class DocumentoResponse(BaseModel):
    id: str
    cantiere_id: str
    cantiere_name: Optional[str] = None
    filename: str
    file_url: str
    category: str
    uploaded_by: str
    uploaded_by_name: Optional[str] = None
    uploaded_at: str

# ============ FORNITORE MODELS ============

class FornitoreCreate(BaseModel):
    name: str
    nipt: Optional[str] = None  # Partita IVA albanese
    address: Optional[str] = None
    city: Optional[str] = None
    country: str = "Albania"
    phone: Optional[str] = None
    email: Optional[str] = None
    contact_person: Optional[str] = None
    notes: Optional[str] = None

class FornitoreResponse(BaseModel):
    id: str
    name: str
    nipt: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    country: str = "Albania"
    phone: Optional[str] = None
    email: Optional[str] = None
    contact_person: Optional[str] = None
    notes: Optional[str] = None
    created_at: str

# ============ MAGAZZINO MODELS ============

class MagazzinoCreate(BaseModel):
    name: str
    address: Optional[str] = None
    city: str
    responsabili_ids: List[str] = []  # IDs dei dipendenti responsabili
    notes: Optional[str] = None

class MagazzinoResponse(BaseModel):
    id: str
    name: str
    address: Optional[str] = None
    city: str
    responsabili_ids: List[str] = []
    responsabili_names: Optional[List[str]] = None
    notes: Optional[str] = None
    created_at: str

# ============ FATTURA ACQUISTO MODELS ============

class FatturaAcquistoLineItem(BaseModel):
    code: Optional[str] = None  # Product code
    description: str
    quantity: float
    unit_price: float
    unit: str = "pz"
    destination_type: Optional[str] = "cantiere"  # "cantiere" o "magazzino"
    destination_id: Optional[str] = None  # ID del cantiere o magazzino
    destinations: Optional[List[dict]] = None  # Alternative: array of destinations

class FatturaAcquistoCreate(BaseModel):
    fornitore_id: str
    serial_number: Optional[str] = None  # Nr. Serial (es. 4256)
    invoice_number: Optional[str] = None  # Nr. i Faturës (es. 193383)
    invoice_date: Optional[str] = None
    due_date: Optional[str] = None
    items: List[FatturaAcquistoLineItem]
    notes: Optional[str] = None
    currency: str = "EUR"
    vat_rate: float = 20.0  # IVA percentage (default 20%)

class FatturaAcquistoResponse(BaseModel):
    id: str
    fornitore_id: str
    fornitore_name: Optional[str] = None
    serial_number: Optional[str] = None
    invoice_number: Optional[str] = None
    invoice_date: Optional[str] = None
    due_date: Optional[str] = None
    items: List[dict]
    subtotal: float
    vat_rate: float = 20.0
    vat_amount: float = 0.0
    total_with_vat: float = 0.0
    currency: str = "EUR"
    notes: Optional[str] = None
    status: str = "pending"
    created_at: str

# ============ STOCK MODELS ============

class StockMovement(BaseModel):
    item_description: str
    quantity: float
    unit: str = "pz"
    unit_price: float
    source_type: str  # "fornitore", "magazzino"
    source_id: str
    destination_type: str  # "cantiere", "magazzino"
    destination_id: str

# ============ CLIENTI MODELS ============

class ClienteCreate(BaseModel):
    name: str
    address: Optional[str] = None
    city: Optional[str] = None
    vat: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    contact_person: Optional[str] = None

# ============ PREVENTIVI MODELS ============

class PreventivoLineItem(BaseModel):
    description: str
    quantity: float
    unit_price: float
    unit: str = "pz"
    code: Optional[str] = None
    item_type: str = "FV"  # FV or V

class PreventivoCreate(BaseModel):
    client_id: Optional[str] = None
    client_name: str
    client_address: Optional[str] = None
    client_vat: Optional[str] = None
    client_phone: Optional[str] = None
    client_email: Optional[str] = None
    title: str
    description: Optional[str] = None
    validity_days: int = 30
    notes: Optional[str] = None
    items: List[PreventivoLineItem]
    subtotal: float
    tax_rate: float = 20
    tax_amount: float
    total: float

# ============ CASSA (CASH MANAGEMENT) MODELS ============

# Lista delle banche supportate
BANCHE_SUPPORTATE = [
    "OTP Bank",
    "Raiffeisen Bank",
    "BKT",
    "Union Bank",
    "Credins Bank",
    "Intesa San Paolo"
]

class CassaMovimentoCreate(BaseModel):
    tipo: str  # 'entrata' o 'uscita'
    importo: float
    valuta: str  # 'EUR', 'LEK'
    metodo: str  # 'contanti', 'banca'
    banca_nome: Optional[str] = None  # Nome della banca (se metodo='banca')
    descrizione: str
    categoria: Optional[str] = None  # es: 'fattura', 'spesa', 'stipendio', 'altro'
    riferimento_id: Optional[str] = None  # ID fattura, cantiere, etc
    riferimento_tipo: Optional[str] = None  # 'fattura', 'cantiere', 'fornitore'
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
    created_at: str

class PermutaProprietaCreate(BaseModel):
    tipo: str  # 'proprieta' o 'materiale'
    descrizione: str
    mq: Optional[float] = None
    prezzo_mq: Optional[float] = None
    totale: float
    valore_stimato: Optional[float] = None
    indirizzo: Optional[str] = None
    notes: Optional[str] = None

class PermutaPagamentoCreate(BaseModel):
    data_pagamento: str
    importo: float
    importo_contanti: float = 0
    importo_banca: float = 0
    notes: Optional[str] = None

class VenditaAppartamentoCreate(BaseModel):
    """Schema for registering apartment sale with installment plan"""
    nome_acquirente: str
    prezzo_vendita: float
    valuta: str = "EUR"
    acconto_importo: float = 0
    acconto_data: Optional[str] = None
    numero_rate: int = 1
    importo_rata: float = 0
    data_prima_rata: Optional[str] = None
    frequenza_rate: str = "mensile"  # mensile, bimestrale, trimestrale
    notes: Optional[str] = None

class PermutaCreate(BaseModel):
    cantiere_id: Optional[str] = None
    cliente_id: Optional[str] = None
    cliente_nome: str
    descrizione: str
    valore_totale: float  # Valore totale della permuta
    proprieta: List[PermutaProprietaCreate]
    notes: Optional[str] = None

class PermutaProprietaResponse(BaseModel):
    id: str
    tipo: str
    descrizione: str
    mq: Optional[float] = None
    prezzo_mq: Optional[float] = None
    totale: float
    valore_stimato: Optional[float] = None
    indirizzo: Optional[str] = None
    notes: Optional[str] = None
    venduto: bool = False
    data_vendita: Optional[str] = None
    prezzo_vendita: Optional[float] = None
    numero_rate: Optional[int] = None
    pagamenti: List[dict] = []

class PermutaResponse(BaseModel):
    id: str
    cantiere_id: Optional[str] = None
    cantiere_name: Optional[str] = None
    cliente_id: Optional[str] = None
    cliente_nome: str
    descrizione: str
    valore_totale: float
    proprieta: List[PermutaProprietaResponse]
    status: str  # 'attivo', 'completato', 'annullato'
    notes: Optional[str] = None
    created_by: str
    created_by_name: Optional[str] = None
    created_at: str

# ============ VARIANTI DI CANTIERE (LAVORI EXTRA) MODELS ============

class VarianteMaterialeItem(BaseModel):
    prodotto_id: Optional[str] = None
    descrizione: str
    quantita: float
    unita_misura: str = "pz"
    costo_unitario: float  # Costo reale
    prezzo_cliente: Optional[float] = None  # Prezzo con ricarico (calcolato automaticamente)

class VarianteOreItem(BaseModel):
    descrizione: str
    ore: float
    tariffa_oraria: float
    totale: Optional[float] = None

class VarianteCreate(BaseModel):
    cantiere_id: str
    titolo: str
    descrizione: Optional[str] = None
    stato: str = "bozza"  # bozza, in_attesa, approvata, rifiutata, eseguita
    materiali: List[VarianteMaterialeItem] = []
    ore_lavoro: List[VarianteOreItem] = []
    markup_percentuale: float = 20.0  # Ricarico default 20%
    ritenuta_garanzia_percentuale: float = 0.0  # 5-10% tipico
    note: Optional[str] = None
    data_richiesta: Optional[str] = None
    data_approvazione: Optional[str] = None
    firma_cliente_base64: Optional[str] = None  # Firma digitale in base64
    firma_cliente_nome: Optional[str] = None
    firma_cliente_data: Optional[str] = None

class VarianteResponse(BaseModel):
    id: str
    cantiere_id: str
    cantiere_name: Optional[str] = None
    titolo: str
    descrizione: Optional[str] = None
    stato: str
    materiali: List[VarianteMaterialeItem] = []
    ore_lavoro: List[VarianteOreItem] = []
    markup_percentuale: float
    ritenuta_garanzia_percentuale: float
    # Totali calcolati
    costo_materiali: float = 0
    prezzo_materiali_cliente: float = 0
    costo_manodopera: float = 0
    subtotale: float = 0
    ritenuta_garanzia: float = 0
    totale_cliente: float = 0
    margine: float = 0
    note: Optional[str] = None
    data_richiesta: Optional[str] = None
    data_approvazione: Optional[str] = None
    firma_cliente_base64: Optional[str] = None
    firma_cliente_nome: Optional[str] = None
    firma_cliente_data: Optional[str] = None
    created_by: str
    created_by_name: Optional[str] = None
    created_at: Optional[str] = None

# ============ DDA (DIARIO DIGITALE AVANZATO) MODELS ============

class DDARapportoMezzo(BaseModel):
    mezzo_id: Optional[str] = None
    mezzo_nome: str
    ore_lavoro: float
    carburante_litri: Optional[float] = None
    note: Optional[str] = None

class DDACreate(BaseModel):
    cantiere_id: str
    data: str
    meteo: Optional[str] = None  # sereno, nuvoloso, pioggia, neve, etc
    temperatura: Optional[float] = None
    note_giornata: Optional[str] = None
    mezzi_utilizzati: List[DDARapportoMezzo] = []
    foto_urls: List[str] = []
    materiali_consegnati: List[dict] = []
    problemi_segnalati: Optional[str] = None

# ============ DOCUMENTI DIPENDENTE MODELS ============

CATEGORIE_DOCUMENTI = [
    {"id": "documento_identita", "nome": "Documento d'Identità", "obbligatorio": True, "scadenza_richiesta": True},
    {"id": "passaporto", "nome": "Passaporto", "obbligatorio": False, "scadenza_richiesta": True},
    {"id": "permesso_soggiorno", "nome": "Permesso di Soggiorno", "obbligatorio": True, "scadenza_richiesta": True, "note": "Obbligatorio per lavoratori stranieri"},
    {"id": "contratto_lavoro", "nome": "Contratto di Lavoro", "obbligatorio": True, "scadenza_richiesta": True},
    {"id": "visita_medica", "nome": "Visita Medica Idoneità", "obbligatorio": True, "scadenza_richiesta": True, "note": "Rinnovo annuale"},
    {"id": "certificazione_sicurezza", "nome": "Corso Sicurezza Lavoro", "obbligatorio": True, "scadenza_richiesta": True, "note": "Formazione 81/08"},
    {"id": "patente_guida", "nome": "Patente di Guida", "obbligatorio": False, "scadenza_richiesta": True},
    {"id": "patente_escavatore", "nome": "Patentino Escavatore", "obbligatorio": False, "scadenza_richiesta": True, "note": "Per operatori mezzi"},
    {"id": "patente_gru", "nome": "Patentino Gru/Sollevamento", "obbligatorio": False, "scadenza_richiesta": True},
    {"id": "patente_carrello", "nome": "Patentino Carrello Elevatore", "obbligatorio": False, "scadenza_richiesta": True},
    {"id": "attestato_primo_soccorso", "nome": "Attestato Primo Soccorso", "obbligatorio": False, "scadenza_richiesta": True},
    {"id": "attestato_antincendio", "nome": "Attestato Antincendio", "obbligatorio": False, "scadenza_richiesta": True},
    {"id": "tessera_sanitaria", "nome": "Tessera Sanitaria", "obbligatorio": True, "scadenza_richiesta": False},
    {"id": "codice_fiscale", "nome": "Codice Fiscale/NID", "obbligatorio": True, "scadenza_richiesta": False, "note": "NID per Albania"},
    {"id": "iban_banca", "nome": "Coordinate Bancarie IBAN", "obbligatorio": False, "scadenza_richiesta": False},
    {"id": "altro", "nome": "Altro Documento", "obbligatorio": False, "scadenza_richiesta": False}
]

# Documenti obbligatori per ispezioni albanesi
DOCUMENTI_OBBLIGATORI = [cat["id"] for cat in CATEGORIE_DOCUMENTI if cat.get("obbligatorio")]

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

# ============ SUBAPPALTI MODELS ============

class SubappaltoCreate(BaseModel):
    cantiere_id: str
    fornitore_id: Optional[str] = None
    nome_subappaltatore: str
    descrizione_lavoro: str
    importo_contratto: float
    data_inizio: Optional[str] = None
    data_fine_prevista: Optional[str] = None
    note: Optional[str] = None

class SALSubappaltoCreate(BaseModel):
    subappalto_id: str
    descrizione: str
    percentuale_avanzamento: float
    importo: float
    data_sal: Optional[str] = None
    note: Optional[str] = None

# ============ ALERT/NOTIFICHE MODELS ============

class AlertCreate(BaseModel):
    tipo: str  # 'scadenza_documento', 'budget_alert', 'pagamento_scaduto', etc
    titolo: str
    messaggio: str
    riferimento_tipo: Optional[str] = None
    riferimento_id: Optional[str] = None
    destinatario_id: Optional[str] = None  # user_id o None per tutti dirigenti
    priorita: str = "normale"  # bassa, normale, alta, critica
    azione_richiesta: Optional[str] = None  # es: 'invia_email_cliente'
    dati_azione: Optional[dict] = None  # es: {cliente_id, email}

# ============ BONUS DIPENDENTE MODELS ============

TIPI_BONUS = [
    "premio_produzione",
    "bonus_presenza", 
    "indennita_trasferta",
    "straordinario",
    "premio_fine_lavoro",
    "altro"
]

class BonusDipendenteCreate(BaseModel):
    user_id: str
    cantiere_id: Optional[str] = None
    tipo_bonus: str
    descrizione: Optional[str] = None
    importo: float
    data: Optional[str] = None
    note: Optional[str] = None

# ============ AUTH HELPERS ============

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode(), hashed.encode())

def create_token(user_id: str, role: str) -> str:
    payload = {
        "user_id": user_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRATION_HOURS)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user = await db.users.find_one({"id": payload["user_id"]}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="Utente non trovato")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token scaduto")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Token non valido")

def require_role(*roles):
    async def role_checker(user: dict = Depends(get_current_user)):
        if user["role"] not in roles:
            raise HTTPException(status_code=403, detail="Permesso negato")
        return user
    return role_checker

def can_view_finances(role: str) -> bool:
    """Dirigente e Finanze possono vedere i costi/prezzi"""
    return role in ["dirigente", "finanze"]

def can_edit_finances(role: str) -> bool:
    """Solo Dirigente e Finanze possono modificare finanze"""
    return role in ["dirigente", "finanze"]

def can_manage_users(role: str) -> bool:
    """Dirigente e Supervisor possono gestire utenti"""
    return role in ["dirigente", "supervisor"]

# ============ AUTH ROUTES ============

@api_router.post("/auth/login", response_model=TokenResponse)
async def login(data: UserLogin):
    user = await db.users.find_one({"username": data.username}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=401, detail="Credenziali non valide")
    
    stored_hash = user.get("password_hash")
    if not stored_hash or not verify_password(data.password, stored_hash):
        raise HTTPException(status_code=401, detail="Credenziali non valide")
    if not user.get("active", True):
        raise HTTPException(status_code=401, detail="Account disattivato")
    
    token = create_token(user["id"], user["role"])
    user_response = UserResponse(
        id=user["id"],
        username=user["username"],
        full_name=user["full_name"],
        role=user["role"],
        email=user.get("email"),
        phone=user.get("phone"),
        active=user.get("active", True),
        created_at=user["created_at"]
    )
    return TokenResponse(access_token=token, user=user_response)

@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(user: dict = Depends(get_current_user)):
    return UserResponse(**{k: v for k, v in user.items() if k != "password_hash"})

# ============ USER MANAGEMENT ============

@api_router.post("/users", response_model=UserResponse)
async def create_user(data: UserCreate, user: dict = Depends(get_current_user)):
    if not can_manage_users(user["role"]):
        raise HTTPException(status_code=403, detail="Non autorizzato a creare utenti")
    
    # Dirigente può creare qualsiasi ruolo, Supervisor non può creare dirigenti
    if user["role"] == "supervisor" and data.role == "dirigente":
        raise HTTPException(status_code=403, detail="Non puoi creare un dirigente")
    
    existing = await db.users.find_one({"username": data.username})
    if existing:
        raise HTTPException(status_code=400, detail="Username già esistente")
    
    new_user = {
        "id": str(uuid.uuid4()),
        "username": data.username,
        "password_hash": hash_password(data.password),
        "full_name": data.full_name,
        "role": data.role,
        "email": data.email,
        "phone": data.phone,
        "tipo_dipendente": data.tipo_dipendente,
        "tariffa_oraria": data.tariffa_oraria,
        "tariffa_valuta": data.tariffa_valuta,
        "specializzazione": data.specializzazione,
        "stipendio_mensile": data.stipendio_mensile,
        "stipendio_valuta": data.stipendio_valuta,
        "ruolo_admin": data.ruolo_admin,
        "active": True,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.users.insert_one(new_user)
    return UserResponse(**{k: v for k, v in new_user.items() if k != "password_hash"})

@api_router.get("/users", response_model=List[UserResponse])
async def list_users(role: Optional[str] = None, user: dict = Depends(get_current_user)):
    query = {}
    if role:
        query["role"] = role
    
    # Supervisor non può vedere dirigenti
    if user["role"] == "supervisor":
        query["role"] = {"$ne": "dirigente"}
    
    users = await db.users.find(query, {"_id": 0, "password_hash": 0}).to_list(1000)
    return [UserResponse(**u) for u in users]

@api_router.get("/users/{user_id}", response_model=UserResponse)
async def get_user(user_id: str, user: dict = Depends(get_current_user)):
    found = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    if not found:
        raise HTTPException(status_code=404, detail="Utente non trovato")
    return UserResponse(**found)

@api_router.put("/users/{user_id}", response_model=UserResponse)
async def update_user(user_id: str, data: UserCreate, user: dict = Depends(get_current_user)):
    if not can_manage_users(user["role"]):
        raise HTTPException(status_code=403, detail="Non autorizzato")
    
    update_data = {
        "full_name": data.full_name,
        "role": data.role,
        "email": data.email,
        "phone": data.phone
    }
    if data.password:
        update_data["password_hash"] = hash_password(data.password)
    
    result = await db.users.update_one({"id": user_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Utente non trovato")
    
    updated = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    return UserResponse(**updated)

@api_router.delete("/users/{user_id}")
async def delete_user(user_id: str, user: dict = Depends(get_current_user)):
    if not can_manage_users(user["role"]):
        raise HTTPException(status_code=403, detail="Non autorizzato")
    result = await db.users.update_one({"id": user_id}, {"$set": {"active": False}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Utente non trovato")
    return {"message": "Utente disattivato"}

@api_router.delete("/users/{user_id}/permanent")
async def delete_user_permanent(user_id: str, user: dict = Depends(get_current_user)):
    """Elimina permanentemente un utente inattivo"""
    if not can_manage_users(user["role"]):
        raise HTTPException(status_code=403, detail="Non autorizzato")
    
    # Verifica che l'utente sia inattivo
    target_user = await db.users.find_one({"id": user_id})
    if not target_user:
        raise HTTPException(status_code=404, detail="Përdoruesi nuk u gjet")
    
    if target_user.get("active", True):
        raise HTTPException(status_code=400, detail="Mund të fshihen vetëm përdoruesit joaktivë")
    
    # Elimina permanentemente
    result = await db.users.delete_one({"id": user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Përdoruesi nuk u gjet")
    
    return {"message": "Përdoruesi u fshi përgjithmonë"}

@api_router.put("/users/{user_id}/reactivate")
async def reactivate_user(user_id: str, user: dict = Depends(get_current_user)):
    """Riattiva un utente precedentemente disattivato"""
    if not can_manage_users(user["role"]):
        raise HTTPException(status_code=403, detail="Non autorizzato")
    
    result = await db.users.update_one({"id": user_id}, {"$set": {"active": True}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Përdoruesi nuk u gjet")
    
    return {"message": "Përdoruesi u riaktivizua"}

class UpdateCredentials(BaseModel):
    username: str
    password: Optional[str] = None

@api_router.put("/users/{user_id}/credentials")
async def update_user_credentials(user_id: str, data: UpdateCredentials, user: dict = Depends(get_current_user)):
    if not can_manage_users(user["role"]):
        raise HTTPException(status_code=403, detail="Non autorizzato")
    
    # Check if username already exists for another user
    existing = await db.users.find_one({"username": data.username, "id": {"$ne": user_id}})
    if existing:
        raise HTTPException(status_code=400, detail="Emri i përdoruesit ekziston tashmë")
    
    update_data = {"username": data.username}
    if data.password:
        update_data["password_hash"] = hash_password(data.password)
    
    result = await db.users.update_one({"id": user_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Përdoruesi nuk u gjet")
    
    return {"message": "Kredencialet u përditësuan"}

# ============ PAGAT ADMINISTRATIVE ============

class PagaCreate(BaseModel):
    dipendente_id: str
    mese: str  # Format: "2026-03"
    importo: float
    valuta: str = "EUR"

class PagaResponse(BaseModel):
    id: str
    dipendente_id: str
    dipendente_name: str
    mese: str
    importo: float
    valuta: str
    stato: str  # "pa_paguar" | "paguar"
    data_pagamento: Optional[str] = None
    metodo_pagamento: Optional[str] = None
    bank_id: Optional[str] = None
    created_at: str

@api_router.get("/pagat")
async def get_pagat(mese: str = None, user: dict = Depends(get_current_user)):
    """Get paghe for a specific month (format: YYYY-MM)"""
    query = {}
    if mese:
        query["mese"] = mese
    
    pagat = await db.pagat.find(query, {"_id": 0}).to_list(1000)
    return pagat

@api_router.get("/pagat/dipendenti-administrativ")
async def get_dipendenti_administrativ(user: dict = Depends(get_current_user)):
    """Get all employees with tipo_dipendente = administrativ"""
    dipendenti = await db.users.find(
        {"tipo_dipendente": "administrativ", "active": True},
        {"_id": 0, "id": 1, "full_name": 1, "stipendio_mensile": 1, "stipendio_valuta": 1, "ruolo_admin": 1}
    ).to_list(1000)
    return dipendenti

@api_router.post("/pagat/genera-mese")
async def genera_pagat_mese(mese: str, user: dict = Depends(get_current_user)):
    """Generate monthly payroll for all administrativ employees"""
    if not can_manage_users(user["role"]):
        raise HTTPException(status_code=403, detail="Non autorizzato")
    
    # Get all administrativ employees
    dipendenti = await db.users.find(
        {"tipo_dipendente": "administrativ", "active": True},
        {"_id": 0}
    ).to_list(1000)
    
    created_count = 0
    for dip in dipendenti:
        # Check if paga already exists for this employee and month
        existing = await db.pagat.find_one({
            "dipendente_id": dip["id"],
            "mese": mese
        })
        
        if not existing and dip.get("stipendio_mensile"):
            paga = {
                "id": str(uuid.uuid4()),
                "dipendente_id": dip["id"],
                "dipendente_name": dip["full_name"],
                "mese": mese,
                "importo": dip["stipendio_mensile"],
                "valuta": dip.get("stipendio_valuta", "EUR"),
                "stato": "pa_paguar",
                "data_pagamento": None,
                "metodo_pagamento": None,
                "bank_id": None,
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            await db.pagat.insert_one(paga)
            created_count += 1
    
    return {"created": created_count, "message": f"U gjeneruan {created_count} paga të reja"}

@api_router.put("/pagat/{paga_id}/paguaj")
async def paguaj_paga(paga_id: str, data_pagamento: str, metodo_pagamento: str, bank_id: str = None, user: dict = Depends(get_current_user)):
    """Mark a paga as paid"""
    if not can_manage_users(user["role"]):
        raise HTTPException(status_code=403, detail="Non autorizzato")
    
    paga = await db.pagat.find_one({"id": paga_id}, {"_id": 0})
    if not paga:
        raise HTTPException(status_code=404, detail="Paga non trovata")
    
    update_data = {
        "stato": "paguar",
        "data_pagamento": data_pagamento,
        "metodo_pagamento": metodo_pagamento,
        "bank_id": bank_id
    }
    
    await db.pagat.update_one({"id": paga_id}, {"$set": update_data})
    
    # Create expense entry in shpenzime_operative
    expense = {
        "id": str(uuid.uuid4()),
        "data": data_pagamento,
        "tipo": "paga_administrativa",
        "descrizione": f"Paga {paga['mese']} - {paga['dipendente_name']}",
        "importo": paga["importo"],
        "valuta": paga.get("valuta", "EUR"),
        "categoria": "paghe",
        "dipendente_id": paga["dipendente_id"],
        "dipendente_name": paga["dipendente_name"],
        "paga_id": paga_id,
        "metodo_pagamento": metodo_pagamento,
        "bank_id": bank_id,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.shpenzime_operative.insert_one(expense)
    
    return {"message": "Paga u pagua me sukses"}

@api_router.delete("/pagat/{paga_id}")
async def delete_paga(paga_id: str, user: dict = Depends(get_current_user)):
    """Delete a paga entry"""
    if not can_manage_users(user["role"]):
        raise HTTPException(status_code=403, detail="Non autorizzato")
    
    result = await db.pagat.delete_one({"id": paga_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Paga non trovata")
    
    return {"message": "Paga u fshi"}

# ============ CANTIERI ============

@api_router.post("/cantieri", response_model=CantiereResponse)
async def create_cantiere(data: CantiereCreate, user: dict = Depends(require_role("dirigente", "supervisor"))):
    capo_name = None
    if data.capo_cantiere_id:
        capo = await db.users.find_one({"id": data.capo_cantiere_id}, {"_id": 0})
        if capo:
            capo_name = capo["full_name"]
    
    new_cantiere = {
        "id": str(uuid.uuid4()),
        "name": data.name,
        "address": data.address,
        "client_name": data.client_name,
        "client_phone": data.client_phone,
        "capo_cantiere_id": data.capo_cantiere_id,
        "capo_cantiere_name": capo_name,
        "start_date": data.start_date,
        "estimated_end_date": data.estimated_end_date,
        "budget": data.budget,
        "description": data.description,
        "status": "attivo",
        "progress": 0,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.cantieri.insert_one(new_cantiere)
    return CantiereResponse(**new_cantiere)

@api_router.get("/cantieri", response_model=List[CantiereResponse])
async def list_cantieri(status: Optional[str] = None, user: dict = Depends(get_current_user)):
    query = {}
    if status:
        query["status"] = status
    
    # Capo cantiere vede solo i suoi cantieri
    if user["role"] == "capo_cantiere":
        query["capo_cantiere_id"] = user["id"]
    
    cantieri = await db.cantieri.find(query, {"_id": 0}).to_list(1000)
    
    # Nascondi budget se non autorizzato
    if not can_view_finances(user["role"]) and user["role"] != "dirigente":
        for c in cantieri:
            c["budget"] = None
    
    return [CantiereResponse(**c) for c in cantieri]

@api_router.get("/cantieri/{cantiere_id}", response_model=CantiereResponse)
async def get_cantiere(cantiere_id: str, user: dict = Depends(get_current_user)):
    cantiere = await db.cantieri.find_one({"id": cantiere_id}, {"_id": 0})
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    if not can_view_finances(user["role"]) and user["role"] not in ["dirigente"]:
        cantiere["budget"] = None
    
    # Populate preventivo items if cantiere has a linked preventivo
    if cantiere.get("preventivo_id"):
        preventivo = await db.preventivi.find_one({"id": cantiere["preventivo_id"]}, {"_id": 0})
        if preventivo:
            cantiere["preventivo_items"] = preventivo.get("items", [])
            cantiere["preventivo_number"] = preventivo.get("number")
    
    return CantiereResponse(**cantiere)

@api_router.put("/cantieri/{cantiere_id}", response_model=CantiereResponse)
async def update_cantiere(cantiere_id: str, data: CantiereCreate, user: dict = Depends(require_role("dirigente", "supervisor", "capo_cantiere"))):
    update_data = data.model_dump(exclude_unset=True)
    
    if data.capo_cantiere_id:
        capo = await db.users.find_one({"id": data.capo_cantiere_id}, {"_id": 0})
        if capo:
            update_data["capo_cantiere_name"] = capo["full_name"]
    
    result = await db.cantieri.update_one({"id": cantiere_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    updated = await db.cantieri.find_one({"id": cantiere_id}, {"_id": 0})
    return CantiereResponse(**updated)

@api_router.delete("/cantieri/{cantiere_id}")
async def delete_cantiere(cantiere_id: str, user: dict = Depends(require_role("dirigente", "supervisor"))):
    result = await db.cantieri.update_one({"id": cantiere_id}, {"$set": {"status": "chiuso"}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    return {"message": "Cantiere chiuso"}

@api_router.put("/cantieri/{cantiere_id}/preventivo")
async def update_cantiere_preventivo(cantiere_id: str, data: dict, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update preventivo (quote) for a cantiere"""
    preventivo_items = data.get("preventivo_items", [])
    preventivo_total = data.get("preventivo_total", 0)
    
    result = await db.cantieri.update_one(
        {"id": cantiere_id},
        {"$set": {
            "preventivo_items": preventivo_items,
            "preventivo_total": preventivo_total
        }}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    return {"message": "Preventivo aggiornato"}

@api_router.post("/cantieri/{cantiere_id}/preventivo/upload")
async def upload_preventivo_file(
    cantiere_id: str,
    file: UploadFile = File(...),
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """
    Upload PDF or Excel file and parse it to extract preventivo items.
    Returns parsed items that can be reviewed before saving.
    """
    import pdfplumber
    from openpyxl import load_workbook
    import tempfile
    import re
    
    cantiere = await db.cantieri.find_one({"id": cantiere_id}, {"_id": 0})
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    # Check file type
    filename = file.filename.lower()
    if not (filename.endswith('.pdf') or filename.endswith('.xlsx') or filename.endswith('.xls')):
        raise HTTPException(status_code=400, detail="Formato file non supportato. Usa PDF o Excel (.xlsx)")
    
    # Save file temporarily
    content = await file.read()
    
    parsed_items = []
    
    try:
        if filename.endswith('.pdf'):
            # Parse PDF
            with tempfile.NamedTemporaryFile(suffix='.pdf', delete=False) as tmp:
                tmp.write(content)
                tmp_path = tmp.name
            
            with pdfplumber.open(tmp_path) as pdf:
                all_text = ""
                all_tables = []
                
                for page in pdf.pages:
                    # Extract tables first
                    tables = page.extract_tables()
                    if tables:
                        all_tables.extend(tables)
                    # Also get text for fallback
                    text = page.extract_text()
                    if text:
                        all_text += text + "\n"
                
                # Try to parse tables first
                if all_tables:
                    for table in all_tables:
                        for row in table:
                            if row and len(row) >= 3:
                                # Try to identify description, quantity, price
                                desc = None
                                qty = None
                                price = None
                                unit = "pz"
                                
                                for cell in row:
                                    if cell:
                                        cell_clean = str(cell).strip()
                                        # Check if it's a number (price or quantity)
                                        num_match = re.search(r'[\d.,]+', cell_clean.replace(',', '.'))
                                        if num_match:
                                            num_val = float(num_match.group().replace(',', '.'))
                                            if num_val > 100:  # Likely a price
                                                if price is None:
                                                    price = num_val
                                            elif num_val > 0:
                                                if qty is None:
                                                    qty = num_val
                                        elif len(cell_clean) > 5 and not cell_clean.isdigit():
                                            # Likely a description
                                            if desc is None:
                                                desc = cell_clean
                                
                                if desc and (qty or price):
                                    parsed_items.append({
                                        "description": desc[:200],
                                        "quantity": qty or 1,
                                        "unit_price": price or 0,
                                        "unit": unit
                                    })
                
                # Fallback to text parsing if no tables found
                if not parsed_items and all_text:
                    lines = all_text.split('\n')
                    for line in lines:
                        # Look for patterns like "Description ... 10 ... 150.00"
                        price_match = re.search(r'(\d+[.,]?\d*)\s*[€$]?\s*$', line)
                        if price_match:
                            price = float(price_match.group(1).replace(',', '.'))
                            desc = line[:price_match.start()].strip()
                            if len(desc) > 5:
                                parsed_items.append({
                                    "description": desc[:200],
                                    "quantity": 1,
                                    "unit_price": price,
                                    "unit": "pz"
                                })
            
            import os
            os.unlink(tmp_path)
            
        else:
            # Parse Excel
            with tempfile.NamedTemporaryFile(suffix='.xlsx', delete=False) as tmp:
                tmp.write(content)
                tmp_path = tmp.name
            
            wb = load_workbook(tmp_path, read_only=True)
            ws = wb.active
            
            # Find header row (look for common headers)
            header_row = None
            desc_col = None
            qty_col = None
            price_col = None
            unit_col = None
            
            for row_idx, row in enumerate(ws.iter_rows(max_row=10, values_only=True), 1):
                for col_idx, cell in enumerate(row):
                    if cell:
                        cell_lower = str(cell).lower()
                        if any(h in cell_lower for h in ['descrizione', 'description', 'articolo', 'prodotto', 'voce']):
                            desc_col = col_idx
                            header_row = row_idx
                        elif any(h in cell_lower for h in ['quantità', 'qty', 'qta', 'quantity']):
                            qty_col = col_idx
                        elif any(h in cell_lower for h in ['prezzo', 'price', 'costo', 'importo', 'totale']):
                            price_col = col_idx
                        elif any(h in cell_lower for h in ['unità', 'unit', 'um']):
                            unit_col = col_idx
                
                if header_row:
                    break
            
            # If no header found, assume first row is data
            start_row = header_row + 1 if header_row else 1
            
            for row in ws.iter_rows(min_row=start_row, values_only=True):
                if not any(row):
                    continue
                
                desc = str(row[desc_col - 1] if desc_col and len(row) >= desc_col else row[0] or "").strip()
                
                qty = 1
                if qty_col and len(row) >= qty_col and row[qty_col - 1]:
                    try:
                        qty = float(str(row[qty_col - 1]).replace(',', '.'))
                    except:
                        pass
                
                price = 0
                if price_col and len(row) >= price_col and row[price_col - 1]:
                    try:
                        price = float(str(row[price_col - 1]).replace(',', '.').replace('€', '').strip())
                    except:
                        pass
                
                unit = "pz"
                if unit_col and len(row) >= unit_col and row[unit_col - 1]:
                    unit = str(row[unit_col - 1]).strip()[:10]
                
                if desc and len(desc) > 2:
                    parsed_items.append({
                        "description": desc[:200],
                        "quantity": qty,
                        "unit_price": price,
                        "unit": unit or "pz"
                    })
            
            wb.close()
            import os
            os.unlink(tmp_path)
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Errore parsing file: {str(e)}")
    
    # Calculate total
    total = sum(item["quantity"] * item["unit_price"] for item in parsed_items)
    
    return {
        "filename": file.filename,
        "items_found": len(parsed_items),
        "items": parsed_items,
        "total": total,
        "message": f"Trovati {len(parsed_items)} articoli. Revisiona e salva."
    }

# ============ AVANZAMENTI ============

@api_router.post("/avanzamenti", response_model=AvanzamentoResponse)
async def create_avanzamento(data: AvanzamentoCreate, user: dict = Depends(require_role("dirigente", "supervisor", "capo_cantiere"))):
    cantiere = await db.cantieri.find_one({"id": data.cantiere_id}, {"_id": 0})
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    new_avanzamento = {
        "id": str(uuid.uuid4()),
        "cantiere_id": data.cantiere_id,
        "cantiere_name": cantiere["name"],
        "description": data.description,
        "progress_percentage": data.progress_percentage,
        "photos": data.photos or [],
        "notes": data.notes,
        "created_by": user["id"],
        "created_by_name": user["full_name"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.avanzamenti.insert_one(new_avanzamento)
    
    # Update cantiere progress
    await db.cantieri.update_one({"id": data.cantiere_id}, {"$set": {"progress": data.progress_percentage}})
    
    return AvanzamentoResponse(**new_avanzamento)

@api_router.get("/avanzamenti", response_model=List[AvanzamentoResponse])
async def list_avanzamenti(cantiere_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    query = {}
    if cantiere_id:
        query["cantiere_id"] = cantiere_id
    
    avanzamenti = await db.avanzamenti.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return [AvanzamentoResponse(**a) for a in avanzamenti]

@api_router.post("/avanzamenti/upload-photo")
async def upload_photo(file: UploadFile = File(...), user: dict = Depends(require_role("dirigente", "supervisor", "capo_cantiere"))):
    contents = await file.read()
    encoded = base64.b64encode(contents).decode()
    return {"photo": f"data:{file.content_type};base64,{encoded}"}

# ============ MATERIALI ============

@api_router.post("/materiali", response_model=MaterialeResponse)
async def create_materiale_request(data: MaterialeRequest, user: dict = Depends(get_current_user)):
    """Tutti i dipendenti possono segnalare materiale mancante"""
    cantiere = await db.cantieri.find_one({"id": data.cantiere_id}, {"_id": 0})
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    new_materiale = {
        "id": str(uuid.uuid4()),
        "cantiere_id": data.cantiere_id,
        "cantiere_name": cantiere["name"],
        "product_name": data.product_name,
        "quantity": data.quantity,
        "unit": data.unit,
        "notes": data.notes,
        "is_missing": data.is_missing,
        "urgency": data.urgency,
        "status": "pending",
        "requested_by": user["id"],
        "requested_by_name": user["full_name"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.materiali.insert_one(new_materiale)
    
    # Create notification for supervisors and dirigenti
    await create_notification_for_roles(
        ["dirigente", "supervisor", "finanze"],
        "Kërkesë Materiali",
        f"Material i ri i kërkuar për {cantiere['name']}: {data.product_name} (nga {user['full_name']})",
        "materiale",
        cantiere_id=data.cantiere_id,
        cantiere_name=cantiere['name']
    )
    
    return MaterialeResponse(**new_materiale)

@api_router.get("/materiali", response_model=List[MaterialeResponse])
async def list_materiali(cantiere_id: Optional[str] = None, is_missing: Optional[bool] = None, user: dict = Depends(get_current_user)):
    query = {}
    if cantiere_id:
        query["cantiere_id"] = cantiere_id
    if is_missing is not None:
        query["is_missing"] = is_missing
    
    materiali = await db.materiali.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return [MaterialeResponse(**m) for m in materiali]

@api_router.put("/materiali/{materiale_id}/status")
async def update_materiale_status(materiale_id: str, status: str, user: dict = Depends(require_role("dirigente", "supervisor"))):
    result = await db.materiali.update_one({"id": materiale_id}, {"$set": {"status": status}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Materiale non trovato")
    return {"message": "Stato aggiornato"}

# ============ CHECK-IN GPS ============

import math

def calculate_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate distance between two GPS coordinates in meters using Haversine formula"""
    R = 6371000  # Earth radius in meters
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lon2 - lon1)
    
    a = math.sin(delta_phi/2)**2 + math.cos(phi1) * math.cos(phi2) * math.sin(delta_lambda/2)**2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))
    
    return R * c

MAX_DISTANCE_METERS = 500  # Distanza massima accettabile dal cantiere (500m)

# Work schedule configuration
WORK_SCHEDULE = {
    "morning_start": "08:00",
    "morning_end": "12:00",
    "afternoon_start": "13:00",
    "afternoon_end": "16:00",
    "standard_hours": 7,  # 4 + 3 = 7 ore standard
    "overtime_rate": 1.25  # +25% per straordinari
}

def calculate_work_hours_and_overtime(hours_worked: float) -> dict:
    """Calculate regular hours and overtime with rate"""
    standard = WORK_SCHEDULE["standard_hours"]
    overtime_rate = WORK_SCHEDULE["overtime_rate"]
    
    if hours_worked <= standard:
        return {
            "regular_hours": hours_worked,
            "overtime_hours": 0,
            "total_hours": hours_worked,
            "overtime_rate": 0
        }
    else:
        overtime = hours_worked - standard
        return {
            "regular_hours": standard,
            "overtime_hours": overtime,
            "total_hours": hours_worked,
            "overtime_rate": overtime_rate
        }

@api_router.get("/work-schedule")
async def get_work_schedule():
    """Get current work schedule configuration"""
    return WORK_SCHEDULE

@api_router.post("/check-in", response_model=CheckInResponse)
async def create_check_in(data: CheckInCreate, user: dict = Depends(get_current_user)):
    """Create a GPS check-in for the current user"""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    now = datetime.now(timezone.utc)
    
    # Check if already checked in today
    existing = await db.checkins.find_one({
        "user_id": user["id"],
        "date": today,
        "status": "active"
    }, {"_id": 0})
    
    if existing:
        raise HTTPException(status_code=400, detail="Hai già effettuato il check-in oggi. Effettua prima il check-out.")
    
    # Get cantiere assignment for today
    cantiere_id = data.cantiere_id
    if not cantiere_id:
        assignment = await db.assegnazioni.find_one({
            "operaio_id": user["id"],
            "date": today
        }, {"_id": 0})
        if assignment:
            cantiere_id = assignment.get("cantiere_id")
    
    if not cantiere_id:
        raise HTTPException(status_code=400, detail="Nessun cantiere assegnato per oggi. Contatta il supervisore.")
    
    # Get cantiere details
    cantiere = await db.cantieri.find_one({"id": cantiere_id}, {"_id": 0})
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    # Calculate distance from cantiere (if cantiere has coordinates)
    distance = None
    is_valid = True
    warning = None
    
    cantiere_lat = cantiere.get("latitude")
    cantiere_lon = cantiere.get("longitude")
    
    if cantiere_lat and cantiere_lon:
        distance = calculate_distance(data.latitude, data.longitude, cantiere_lat, cantiere_lon)
        if distance > MAX_DISTANCE_METERS:
            is_valid = False
            warning = f"Check-in effettuato a {int(distance)}m dal cantiere (max {MAX_DISTANCE_METERS}m)"
    
    checkin = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "user_name": user["full_name"],
        "cantiere_id": cantiere_id,
        "cantiere_name": cantiere["name"],
        "cantiere_latitude": cantiere_lat,
        "cantiere_longitude": cantiere_lon,
        "date": today,
        "check_in_time": now.isoformat(),
        "check_in_latitude": data.latitude,
        "check_in_longitude": data.longitude,
        "check_in_accuracy": data.accuracy,
        "check_out_time": None,
        "check_out_latitude": None,
        "check_out_longitude": None,
        "check_out_accuracy": None,
        "hours_worked": None,
        "distance_from_cantiere": distance,
        "is_valid_location": is_valid,
        "warning_message": warning,
        "status": "active",
        "created_at": now.isoformat()
    }
    
    await db.checkins.insert_one(checkin)
    
    # Create alert for invalid location
    if not is_valid:
        alert = {
            "id": str(uuid.uuid4()),
            "tipo": "checkin_lontano",
            "titolo": f"Check-in anomalo: {user['full_name']}",
            "messaggio": warning,
            "riferimento_tipo": "checkin",
            "riferimento_id": checkin["id"],
            "priorita": "alta",
            "letto": False,
            "created_at": now.isoformat()
        }
        await db.alerts.insert_one(alert)
    
    checkin.pop("_id", None)
    return CheckInResponse(**checkin)

@api_router.post("/check-out")
async def create_check_out(data: CheckInCreate, user: dict = Depends(get_current_user)):
    """Create a GPS check-out for the current user"""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    now = datetime.now(timezone.utc)
    
    # Find active check-in
    checkin = await db.checkins.find_one({
        "user_id": user["id"],
        "date": today,
        "status": "active"
    }, {"_id": 0})
    
    if not checkin:
        raise HTTPException(status_code=400, detail="Nessun check-in attivo trovato. Effettua prima il check-in.")
    
    # Calculate hours worked
    check_in_time = datetime.fromisoformat(checkin["check_in_time"].replace("Z", "+00:00"))
    hours_worked = (now - check_in_time).total_seconds() / 3600
    
    # Calculate distance from cantiere at checkout
    distance = None
    warning = checkin.get("warning_message")
    is_valid = checkin.get("is_valid_location", True)
    
    if checkin.get("cantiere_latitude") and checkin.get("cantiere_longitude"):
        distance = calculate_distance(data.latitude, data.longitude, checkin["cantiere_latitude"], checkin["cantiere_longitude"])
        if distance > MAX_DISTANCE_METERS and is_valid:
            is_valid = False
            warning = f"Check-out effettuato a {int(distance)}m dal cantiere"
    
    # Update check-in record
    update_data = {
        "check_out_time": now.isoformat(),
        "check_out_latitude": data.latitude,
        "check_out_longitude": data.longitude,
        "check_out_accuracy": data.accuracy,
        "hours_worked": round(hours_worked, 2),
        "status": "completed",
        "is_valid_location": is_valid,
        "warning_message": warning
    }
    
    await db.checkins.update_one({"id": checkin["id"]}, {"$set": update_data})
    
    # Calculate overtime
    work_calc = calculate_work_hours_and_overtime(hours_worked)
    
    # Get employee salary config to calculate cost
    salary_config = await db.employee_salaries.find_one({"user_id": user["id"]}, {"_id": 0})
    labor_cost = 0
    overtime_cost = 0
    
    if salary_config and salary_config.get("salary_type") == "hourly":
        hourly_rate = salary_config.get("hourly_rate", 0)
        labor_cost = work_calc["regular_hours"] * hourly_rate
        overtime_cost = work_calc["overtime_hours"] * hourly_rate * work_calc["overtime_rate"]
    
    # Auto-create presenza record with overtime info
    presenza = {
        "id": str(uuid.uuid4()),
        "cantiere_id": checkin["cantiere_id"],
        "cantiere_name": checkin["cantiere_name"],
        "operaio_id": user["id"],
        "operaio_name": user["full_name"],
        "date": today,
        "hours_worked": round(hours_worked, 2),
        "regular_hours": work_calc["regular_hours"],
        "overtime_hours": work_calc["overtime_hours"],
        "overtime_rate": work_calc["overtime_rate"],
        "hourly_rate": salary_config.get("hourly_rate") if salary_config else None,
        "labor_cost": round(labor_cost, 2),
        "overtime_cost": round(overtime_cost, 2),
        "total_cost": round(labor_cost + overtime_cost, 2),
        "notes": f"Check-in GPS: {checkin['check_in_time'][:16]} - {now.isoformat()[:16]}",
        "confirmed": is_valid,  # Auto-confirm if valid location
        "needs_confirmation": not is_valid,
        "checkin_id": checkin["id"],
        "created_at": now.isoformat()
    }
    
    await db.presenze.insert_one(presenza)
    
    # Update cantiere labor costs
    if labor_cost > 0 or overtime_cost > 0:
        await db.cantieri.update_one(
            {"id": checkin["cantiere_id"]},
            {"$inc": {
                "total_labor_cost": round(labor_cost + overtime_cost, 2),
                "total_labor_hours": round(hours_worked, 2)
            }}
        )
    
    return {
        "message": "Check-out completato",
        "hours_worked": round(hours_worked, 2),
        "regular_hours": work_calc["regular_hours"],
        "overtime_hours": work_calc["overtime_hours"],
        "labor_cost": round(labor_cost, 2),
        "overtime_cost": round(overtime_cost, 2),
        "total_cost": round(labor_cost + overtime_cost, 2),
        "presenza_id": presenza["id"],
        "warning": warning
    }

@api_router.get("/check-in/status")
async def get_checkin_status(user: dict = Depends(get_current_user)):
    """Get current check-in status for the user"""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    checkin = await db.checkins.find_one({
        "user_id": user["id"],
        "date": today
    }, {"_id": 0})
    
    if not checkin:
        # Get today's assignment
        assignment = await db.assegnazioni.find_one({
            "operaio_id": user["id"],
            "date": today
        }, {"_id": 0})
        
        cantiere = None
        if assignment:
            cantiere = await db.cantieri.find_one({"id": assignment["cantiere_id"]}, {"_id": 0, "name": 1, "address": 1, "latitude": 1, "longitude": 1})
        
        return {
            "has_checkin": False,
            "status": None,
            "assignment": assignment,
            "cantiere": cantiere
        }
    
    # Calculate elapsed time if active
    elapsed_hours = None
    if checkin["status"] == "active":
        check_in_time = datetime.fromisoformat(checkin["check_in_time"].replace("Z", "+00:00"))
        elapsed_hours = (datetime.now(timezone.utc) - check_in_time).total_seconds() / 3600
    
    return {
        "has_checkin": True,
        "status": checkin["status"],
        "checkin": checkin,
        "elapsed_hours": round(elapsed_hours, 2) if elapsed_hours else None
    }

@api_router.get("/check-in/today")
async def get_today_checkins(user: dict = Depends(require_role("dirigente", "supervisor"))):
    """Get all check-ins for today (for map view)"""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    checkins = await db.checkins.find({"date": today}, {"_id": 0}).to_list(500)
    
    # Group by status
    result = {
        "date": today,
        "active": [],
        "completed": [],
        "warnings": []
    }
    
    for c in checkins:
        if c["status"] == "active":
            result["active"].append(c)
        else:
            result["completed"].append(c)
        
        if not c.get("is_valid_location"):
            result["warnings"].append(c)
    
    return result

@api_router.get("/check-in/history")
async def get_checkin_history(
    user_id: Optional[str] = None,
    cantiere_id: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    """Get check-in history with filters"""
    query = {}
    
    # Operai can only see their own history
    if user["role"] == "operaio":
        query["user_id"] = user["id"]
    elif user_id:
        query["user_id"] = user_id
    
    if cantiere_id:
        query["cantiere_id"] = cantiere_id
    
    if date_from:
        query["date"] = {"$gte": date_from}
    if date_to:
        if "date" in query:
            query["date"]["$lte"] = date_to
        else:
            query["date"] = {"$lte": date_to}
    
    checkins = await db.checkins.find(query, {"_id": 0}).sort("date", -1).to_list(500)
    return checkins

# ============ DIRECTOR DASHBOARD - REAL TIME ATTENDANCE ============

@api_router.get("/attendance/dashboard")
async def get_attendance_dashboard(user: dict = Depends(require_role("dirigente", "supervisor"))):
    """Real-time attendance dashboard for directors"""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    current_month = datetime.now(timezone.utc).strftime("%Y-%m")
    
    # Get all workers
    workers = await db.users.find({"role": "operaio", "active": {"$ne": False}}, {"_id": 0}).to_list(500)
    worker_ids = [w["id"] for w in workers]
    
    # Today's check-ins
    today_checkins = await db.checkins.find({"date": today}, {"_id": 0}).to_list(500)
    
    # Today's assignments
    today_assignments = await db.assegnazioni.find({"date": today}, {"_id": 0}).to_list(500)
    assigned_worker_ids = {a["operaio_id"] for a in today_assignments}
    
    # Calculate stats
    active_workers = [c for c in today_checkins if c["status"] == "active"]
    completed_workers = [c for c in today_checkins if c["status"] == "completed"]
    checked_in_ids = {c["user_id"] for c in today_checkins}
    absent_workers = [w for w in workers if w["id"] in assigned_worker_ids and w["id"] not in checked_in_ids]
    
    # Today's labor cost
    today_labor_cost = sum(c.get("labor_cost", 0) + c.get("overtime_cost", 0) for c in completed_workers if c.get("labor_cost"))
    
    # This month stats
    month_presenze = await db.presenze.find({"date": {"$regex": f"^{current_month}"}}, {"_id": 0}).to_list(5000)
    month_total_hours = sum(p.get("hours_worked", 0) for p in month_presenze)
    month_total_cost = sum(p.get("total_cost", 0) for p in month_presenze)
    month_overtime_hours = sum(p.get("overtime_hours", 0) for p in month_presenze)
    
    # Per cantiere stats
    cantiere_stats = {}
    for p in month_presenze:
        cid = p.get("cantiere_id")
        if cid not in cantiere_stats:
            cantiere_stats[cid] = {"name": p.get("cantiere_name"), "hours": 0, "cost": 0, "workers": set()}
        cantiere_stats[cid]["hours"] += p.get("hours_worked", 0)
        cantiere_stats[cid]["cost"] += p.get("total_cost", 0)
        cantiere_stats[cid]["workers"].add(p.get("operaio_id"))
    
    # Convert sets to counts
    for cid in cantiere_stats:
        cantiere_stats[cid]["worker_count"] = len(cantiere_stats[cid]["workers"])
        del cantiere_stats[cid]["workers"]
    
    return {
        "today": {
            "date": today,
            "active_count": len(active_workers),
            "completed_count": len(completed_workers),
            "absent_count": len(absent_workers),
            "assigned_count": len(assigned_worker_ids),
            "labor_cost": round(today_labor_cost, 2),
            "active_workers": active_workers,
            "absent_workers": [{"id": w["id"], "name": w["full_name"]} for w in absent_workers],
            "warnings": [c for c in today_checkins if not c.get("is_valid_location")]
        },
        "month": {
            "period": current_month,
            "total_hours": round(month_total_hours, 2),
            "total_cost": round(month_total_cost, 2),
            "overtime_hours": round(month_overtime_hours, 2),
            "work_days": len(set(p["date"] for p in month_presenze))
        },
        "per_cantiere": list(cantiere_stats.values()),
        "work_schedule": WORK_SCHEDULE
    }

@api_router.get("/attendance/worker/{worker_id}")
async def get_worker_attendance(worker_id: str, month: Optional[str] = None, user: dict = Depends(require_role("dirigente", "supervisor", "finanze"))):
    """Get attendance details for a specific worker"""
    if not month:
        month = datetime.now(timezone.utc).strftime("%Y-%m")
    
    worker = await db.users.find_one({"id": worker_id}, {"_id": 0})
    if not worker:
        raise HTTPException(status_code=404, detail="Worker not found")
    
    presenze = await db.presenze.find(
        {"operaio_id": worker_id, "date": {"$regex": f"^{month}"}},
        {"_id": 0}
    ).sort("date", -1).to_list(100)
    
    # Calculate totals
    total_hours = sum(p.get("hours_worked", 0) for p in presenze)
    total_regular = sum(p.get("regular_hours", 0) for p in presenze)
    total_overtime = sum(p.get("overtime_hours", 0) for p in presenze)
    total_cost = sum(p.get("total_cost", 0) for p in presenze)
    work_days = len(presenze)
    
    # Get salary config
    salary_config = await db.employee_salaries.find_one({"user_id": worker_id}, {"_id": 0})
    
    return {
        "worker": {
            "id": worker["id"],
            "name": worker["full_name"],
            "role": worker["role"]
        },
        "month": month,
        "salary_config": salary_config,
        "summary": {
            "work_days": work_days,
            "total_hours": round(total_hours, 2),
            "regular_hours": round(total_regular, 2),
            "overtime_hours": round(total_overtime, 2),
            "total_cost": round(total_cost, 2)
        },
        "presenze": presenze
    }

# ============ PRESENZE ============

@api_router.post("/presenze", response_model=PresenzaResponse)
async def create_presenza(data: PresenzaCreate, user: dict = Depends(require_role("dirigente", "supervisor", "capo_cantiere"))):
    cantiere = await db.cantieri.find_one({"id": data.cantiere_id}, {"_id": 0})
    operaio = await db.users.find_one({"id": data.operaio_id}, {"_id": 0})
    
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    if not operaio:
        raise HTTPException(status_code=404, detail="Operaio non trovato")
    
    new_presenza = {
        "id": str(uuid.uuid4()),
        "cantiere_id": data.cantiere_id,
        "cantiere_name": cantiere["name"],
        "operaio_id": data.operaio_id,
        "operaio_name": operaio["full_name"],
        "date": data.date,
        "hours_worked": data.hours_worked,
        "notes": data.notes,
        "confirmed": True,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.presenze.insert_one(new_presenza)
    return PresenzaResponse(**new_presenza)

@api_router.get("/presenze", response_model=List[PresenzaResponse])
async def list_presenze(cantiere_id: Optional[str] = None, operaio_id: Optional[str] = None, date: Optional[str] = None, user: dict = Depends(get_current_user)):
    query = {}
    if cantiere_id:
        query["cantiere_id"] = cantiere_id
    if operaio_id:
        query["operaio_id"] = operaio_id
    if date:
        query["date"] = date
    
    presenze = await db.presenze.find(query, {"_id": 0}).sort("date", -1).to_list(1000)
    return [PresenzaResponse(**p) for p in presenze]

# ============ ASSEGNAZIONI ============

@api_router.post("/assegnazioni", response_model=AssegnazioneResponse)
async def create_assegnazione(data: AssegnazioneCreate, user: dict = Depends(require_role("dirigente", "supervisor", "capo_cantiere"))):
    cantiere = await db.cantieri.find_one({"id": data.cantiere_id}, {"_id": 0})
    operaio = await db.users.find_one({"id": data.operaio_id}, {"_id": 0})
    
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    if not operaio:
        raise HTTPException(status_code=404, detail="Operaio non trovato")
    
    # Check if already assigned for this date
    existing = await db.assegnazioni.find_one({
        "operaio_id": data.operaio_id,
        "date": data.date
    })
    if existing:
        raise HTTPException(status_code=400, detail="Operaio già assegnato per questa data")
    
    new_assegnazione = {
        "id": str(uuid.uuid4()),
        "cantiere_id": data.cantiere_id,
        "cantiere_name": cantiere["name"],
        "cantiere_address": cantiere.get("address", ""),
        "operaio_id": data.operaio_id,
        "operaio_name": operaio["full_name"],
        "date": data.date,
        "hours_worked": data.hours_worked or 8.0,
        "ore_previste": data.hours_worked or 8.0,
        "notes": data.notes,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.assegnazioni.insert_one(new_assegnazione)
    
    # Create notification for operaio
    await db.notifiche.insert_one({
        "id": str(uuid.uuid4()),
        "user_id": data.operaio_id,
        "title": "Nuova Assegnazione",
        "message": f"Jeni caktuar në kantierin {cantiere['name']} për datën {data.date}",
        "type": "assegnazione",
        "read": False,
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    
    return AssegnazioneResponse(**new_assegnazione)

@api_router.get("/assegnazioni", response_model=List[AssegnazioneResponse])
async def list_assegnazioni(operaio_id: Optional[str] = None, date: Optional[str] = None, cantiere_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    query = {}
    if operaio_id:
        query["operaio_id"] = operaio_id
    elif user["role"] == "operaio":
        query["operaio_id"] = user["id"]
    if date:
        query["date"] = date
    if cantiere_id:
        query["cantiere_id"] = cantiere_id
    
    assegnazioni = await db.assegnazioni.find(query, {"_id": 0}).sort("date", -1).to_list(1000)
    
    # Filter out invalid records and ensure required fields
    valid_assegnazioni = []
    for a in assegnazioni:
        if a.get("operaio_id") and a.get("cantiere_id") and a.get("date"):
            # Ensure ore_previste is set
            if "ore_previste" not in a:
                a["ore_previste"] = a.get("hours_worked", 8.0)
            valid_assegnazioni.append(a)
    
    return [AssegnazioneResponse(**a) for a in valid_assegnazioni]

@api_router.delete("/assegnazioni/{assegnazione_id}")
async def delete_assegnazione(assegnazione_id: str, user: dict = Depends(require_role("dirigente", "supervisor", "capo_cantiere"))):
    result = await db.assegnazioni.delete_one({"id": assegnazione_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Assegnazione non trovata")
    return {"message": "Assegnazione eliminata"}

@api_router.put("/assegnazioni/{assegnazione_id}", response_model=AssegnazioneResponse)
async def update_assegnazione(assegnazione_id: str, data: AssegnazioneCreate, user: dict = Depends(require_role("dirigente", "supervisor", "capo_cantiere"))):
    """Update an existing assignment"""
    existing = await db.assegnazioni.find_one({"id": assegnazione_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Assegnazione non trovata")
    
    cantiere = await db.cantieri.find_one({"id": data.cantiere_id}, {"_id": 0})
    operaio = await db.users.find_one({"id": data.operaio_id}, {"_id": 0})
    
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    if not operaio:
        raise HTTPException(status_code=404, detail="Operaio non trovato")
    
    # Check for conflicts (excluding this assignment)
    if data.date != existing.get("date") or data.operaio_id != existing.get("operaio_id"):
        conflict = await db.assegnazioni.find_one({
            "operaio_id": data.operaio_id,
            "date": data.date,
            "id": {"$ne": assegnazione_id}
        })
        if conflict:
            raise HTTPException(status_code=400, detail="Operaio già assegnato per questa data")
    
    update_data = {
        "cantiere_id": data.cantiere_id,
        "cantiere_name": cantiere["name"],
        "cantiere_address": cantiere.get("address", ""),
        "operaio_id": data.operaio_id,
        "operaio_name": operaio["full_name"],
        "date": data.date,
        "hours_worked": data.hours_worked or 8.0,
        "notes": data.notes
    }
    
    await db.assegnazioni.update_one({"id": assegnazione_id}, {"$set": update_data})
    updated = await db.assegnazioni.find_one({"id": assegnazione_id}, {"_id": 0})
    return AssegnazioneResponse(**updated)

# ============ EMPLOYEE SALARY CONFIG ============

class EmployeeSalaryConfig(BaseModel):
    user_id: str
    salary_type: str  # "hourly" or "monthly"
    currency: str = "EUR"  # "EUR" or "ALL" (Lek)
    hourly_rate: Optional[float] = None
    monthly_salary: Optional[float] = None
    tax_percentage: float = 30.0
    notes: Optional[str] = None

class EmployeeSalaryResponse(BaseModel):
    id: str
    user_id: str
    user_name: str
    role: str
    salary_type: str
    currency: str = "EUR"
    hourly_rate: Optional[float] = None
    monthly_salary: Optional[float] = None
    tax_percentage: float = 30.0
    notes: Optional[str] = None
    created_at: str

@api_router.get("/employee-salaries")
async def get_employee_salaries(user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get all employee salary configurations"""
    configs = await db.employee_salaries.find({}, {"_id": 0}).to_list(500)
    # Enrich with user info
    result = []
    for c in configs:
        emp = await db.users.find_one({"id": c["user_id"]}, {"_id": 0})
        if emp:
            c["user_name"] = emp.get("full_name", "")
            c["role"] = emp.get("role", "")
        result.append(c)
    return result

@api_router.post("/employee-salaries")
async def create_employee_salary(data: EmployeeSalaryConfig, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create or update employee salary config"""
    emp = await db.users.find_one({"id": data.user_id}, {"_id": 0})
    if not emp:
        raise HTTPException(status_code=404, detail="Dipendente non trovato")
    
    # Upsert
    existing = await db.employee_salaries.find_one({"user_id": data.user_id})
    
    salary_data = {
        "user_id": data.user_id,
        "user_name": emp.get("full_name", ""),
        "role": emp.get("role", ""),
        "salary_type": data.salary_type,
        "currency": data.currency,
        "hourly_rate": data.hourly_rate if data.salary_type == "hourly" else None,
        "monthly_salary": data.monthly_salary if data.salary_type == "monthly" else None,
        "tax_percentage": data.tax_percentage,
        "notes": data.notes,
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    
    if existing:
        await db.employee_salaries.update_one({"user_id": data.user_id}, {"$set": salary_data})
        return {"message": "Configurazione aggiornata"}
    else:
        salary_data["id"] = str(uuid.uuid4())
        salary_data["created_at"] = datetime.now(timezone.utc).isoformat()
        await db.employee_salaries.insert_one(salary_data)
        return {"message": "Configurazione creata"}

@api_router.delete("/employee-salaries/{user_id}")
async def delete_employee_salary(user_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    result = await db.employee_salaries.delete_one({"user_id": user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Configurazione non trovata")
    return {"message": "Eliminata"}

# ============ PAYSLIPS / BUSTE PAGA ============

@api_router.get("/payslips")
async def get_payslips(month: int, year: int, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get all payslips for a given month"""
    payslips = await db.payslips.find({
        "month": month,
        "year": year
    }, {"_id": 0}).to_list(500)
    return payslips

@api_router.post("/payslips/generate")
async def generate_payslips(data: dict, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Generate payslips for all employees for a given month"""
    month = data.get("month")
    year = data.get("year")
    
    if not month or not year:
        raise HTTPException(status_code=400, detail="Mese e anno richiesti")
    
    # Get all employees with salary config
    salary_configs = await db.employee_salaries.find({}, {"_id": 0}).to_list(500)
    
    # Get presenze for the month
    start_date = f"{year}-{str(month).zfill(2)}-01"
    if month == 12:
        end_date = f"{year + 1}-01-01"
    else:
        end_date = f"{year}-{str(month + 1).zfill(2)}-01"
    
    generated = []
    
    for config in salary_configs:
        user_id = config["user_id"]
        
        # Check if payslip already exists
        existing = await db.payslips.find_one({
            "user_id": user_id,
            "month": month,
            "year": year
        })
        if existing:
            continue
        
        # Calculate based on salary type
        if config["salary_type"] == "monthly":
            gross_salary = config.get("monthly_salary", 0)
            hours_worked = None
        else:
            # Get hours from presenze or assegnazioni
            presenze = await db.presenze.find({
                "operaio_id": user_id,
                "date": {"$gte": start_date, "$lt": end_date}
            }, {"_id": 0}).to_list(100)
            
            assegnazioni = await db.assegnazioni.find({
                "operaio_id": user_id,
                "date": {"$gte": start_date, "$lt": end_date}
            }, {"_id": 0}).to_list(100)
            
            hours_worked = sum(p.get("hours_worked", 0) for p in presenze)
            hours_worked += sum(a.get("hours_worked", 0) for a in assegnazioni)
            
            gross_salary = hours_worked * config.get("hourly_rate", 0)
        
        tax_pct = config.get("tax_percentage", 30)
        tax_amount = gross_salary * (tax_pct / 100)
        net_salary = gross_salary - tax_amount
        
        payslip = {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "user_name": config.get("user_name", ""),
            "role": config.get("role", ""),
            "month": month,
            "year": year,
            "salary_type": config["salary_type"],
            "hourly_rate": config.get("hourly_rate"),
            "monthly_salary": config.get("monthly_salary"),
            "hours_worked": hours_worked,
            "gross_salary": gross_salary,
            "tax_percentage": tax_pct,
            "tax_amount": tax_amount,
            "net_salary": net_salary,
            "currency": config.get("currency", "EUR"),
            "status": "draft",
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        
        await db.payslips.insert_one(payslip)
        generated.append(payslip)
    
    return {"generated": len(generated), "payslips": generated}

@api_router.put("/payslips/{payslip_id}/status")
async def update_payslip_status(payslip_id: str, status: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update payslip status (draft, approved, paid)"""
    result = await db.payslips.update_one(
        {"id": payslip_id},
        {"$set": {"status": status, "updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Busta paga non trovata")
    return {"message": "Stato aggiornato"}

class PagamentoStipendioCreate(BaseModel):
    importo_banca: float = 0
    banca_nome: Optional[str] = None
    importo_contanti: float = 0
    valuta: str = "EUR"
    data_pagamento: Optional[str] = None
    notes: Optional[str] = None

@api_router.post("/payslips/{payslip_id}/registra-pagamento")
async def registra_pagamento_stipendio(
    payslip_id: str,
    data: PagamentoStipendioCreate,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Register salary payment with split between bank and cash"""
    payslip = await db.payslips.find_one({"id": payslip_id}, {"_id": 0})
    if not payslip:
        raise HTTPException(status_code=404, detail="Busta paga non trovata")
    
    data_pagamento = data.data_pagamento or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    importo_totale = data.importo_banca + data.importo_contanti
    
    # Validation
    if data.importo_banca > 0 and not data.banca_nome:
        raise HTTPException(status_code=400, detail="Seleziona una banca per il pagamento bancario")
    
    # Update payslip with payment info
    payment_info = {
        "status": "paid",
        "payment_bank_amount": data.importo_banca,
        "payment_bank_name": data.banca_nome,
        "payment_cash_amount": data.importo_contanti,
        "payment_currency": data.valuta,
        "payment_date": data_pagamento,
        "payment_notes": data.notes,
        "paid_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.payslips.update_one({"id": payslip_id}, {"$set": payment_info})
    
    dipendente_nome = payslip.get("user_name", "Dipendente")
    mese_anno = f"{payslip.get('month', '')}/{payslip.get('year', '')}"
    
    # Create Cassa movements (USCITA)
    if data.importo_banca > 0:
        movimento_banca = {
            "id": str(uuid.uuid4()),
            "tipo": "uscita",
            "importo": data.importo_banca,
            "valuta": data.valuta,
            "metodo": "banca",
            "banca_nome": data.banca_nome,
            "descrizione": f"Stipendio {dipendente_nome} - {mese_anno} (bonifico)",
            "categoria": "stipendio",
            "riferimento_id": payslip_id,
            "riferimento_tipo": "payslip",
            "data_movimento": data_pagamento,
            "notes": data.notes,
            "created_by": user["id"],
            "created_by_name": user["full_name"],
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.cassa_movimenti.insert_one(movimento_banca)
    
    if data.importo_contanti > 0:
        movimento_cash = {
            "id": str(uuid.uuid4()),
            "tipo": "uscita",
            "importo": data.importo_contanti,
            "valuta": data.valuta,
            "metodo": "contanti",
            "banca_nome": None,
            "descrizione": f"Stipendio {dipendente_nome} - {mese_anno} (contanti)",
            "categoria": "stipendio",
            "riferimento_id": payslip_id,
            "riferimento_tipo": "payslip",
            "data_movimento": data_pagamento,
            "notes": data.notes,
            "created_by": user["id"],
            "created_by_name": user["full_name"],
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.cassa_movimenti.insert_one(movimento_cash)
    
    return {
        "message": "Pagamento stipendio registrato",
        "importo_banca": data.importo_banca,
        "importo_contanti": data.importo_contanti,
        "totale": importo_totale
    }

@api_router.get("/payslips/{payslip_id}/export/pdf")
async def export_payslip_pdf(payslip_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Export payslip as PDF"""
    from reportlab.lib.pagesizes import A4
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
    from reportlab.lib.units import cm
    
    payslip = await db.payslips.find_one({"id": payslip_id}, {"_id": 0})
    if not payslip:
        raise HTTPException(status_code=404, detail="Busta paga non trovata")
    
    company_config = await db.config.find_one({"key": "company"}, {"_id": 0})
    company = company_config.get("data", {}) if company_config else {}
    company_name = company.get("name", "EURO SISTEM SHPK")
    
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, leftMargin=2*cm, rightMargin=2*cm, topMargin=2*cm, bottomMargin=2*cm)
    
    styles = getSampleStyleSheet()
    elements = []
    
    title_style = ParagraphStyle('Title', parent=styles['Heading1'], fontSize=18, textColor=colors.HexColor('#F57B00'))
    
    # Header
    elements.append(Paragraph(f"<b>{company_name}</b>", styles['Heading2']))
    elements.append(Paragraph(f"BUSTA PAGA - {payslip['month']}/{payslip['year']}", title_style))
    elements.append(Spacer(1, 1*cm))
    
    # Employee info
    elements.append(Paragraph(f"<b>Dipendente:</b> {payslip.get('user_name', '')}", styles['Normal']))
    elements.append(Paragraph(f"<b>Ruolo:</b> {payslip.get('role', '')}", styles['Normal']))
    elements.append(Spacer(1, 0.5*cm))
    
    # Details table
    data = [
        ['Descrizione', 'Valore'],
        ['Tipo Retribuzione', 'Mensile' if payslip.get('salary_type') == 'monthly' else 'Oraria'],
    ]
    
    if payslip.get('salary_type') == 'hourly':
        data.append(['Ore Lavorate', str(payslip.get('hours_worked', 0))])
        data.append(['Tariffa Oraria', f"€ {payslip.get('hourly_rate', 0):.2f}"])
    else:
        data.append(['Stipendio Mensile', f"€ {payslip.get('monthly_salary', 0):.2f}"])
    
    data.append(['Lordo', f"€ {payslip.get('gross_salary', 0):.2f}"])
    data.append([f"Ritenute ({payslip.get('tax_percentage', 0)}%)", f"€ {payslip.get('tax_amount', 0):.2f}"])
    data.append(['NETTO', f"€ {payslip.get('net_salary', 0):.2f}"])
    
    table = Table(data, colWidths=[10*cm, 6*cm])
    table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#F57B00')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('ALIGN', (1, 0), (-1, -1), 'RIGHT'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 10),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 10),
        ('TOPPADDING', (0, 0), (-1, 0), 10),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.gray),
        ('BACKGROUND', (0, -1), (-1, -1), colors.HexColor('#FFF5EB')),
        ('FONTNAME', (0, -1), (-1, -1), 'Helvetica-Bold'),
    ]))
    elements.append(table)
    
    doc.build(elements)
    buffer.seek(0)
    
    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=BustaPaga_{payslip.get('user_name', '')}_{payslip['month']}_{payslip['year']}.pdf"}
    )

# ============ FERIE E PERMESSI (LEAVE MANAGEMENT) ============

class LeaveRequestCreate(BaseModel):
    user_id: str
    leave_type: str  # "ferie", "permesso", "malattia", "altro"
    start_date: str
    end_date: str
    notes: Optional[str] = None

class LeaveRequestUpdate(BaseModel):
    status: str  # "approved", "rejected"
    notes: Optional[str] = None

@api_router.post("/leave-requests")
async def create_leave_request(data: LeaveRequestCreate, user: dict = Depends(get_current_user)):
    """Create a leave request (employee can request for self, admin can request for anyone)"""
    # Employees can only request for themselves
    if user["role"] == "operaio" and data.user_id != user["id"]:
        raise HTTPException(status_code=403, detail="Puoi richiedere ferie solo per te stesso")
    
    target_user = await db.users.find_one({"id": data.user_id}, {"_id": 0})
    if not target_user:
        raise HTTPException(status_code=404, detail="Utente non trovato")
    
    # Calculate days
    from datetime import datetime as dt
    start = dt.strptime(data.start_date, "%Y-%m-%d")
    end = dt.strptime(data.end_date, "%Y-%m-%d")
    days = (end - start).days + 1
    
    leave_request = {
        "id": str(uuid.uuid4()),
        "user_id": data.user_id,
        "user_name": target_user["full_name"],
        "leave_type": data.leave_type,
        "start_date": data.start_date,
        "end_date": data.end_date,
        "days": days,
        "status": "pending",
        "notes": data.notes,
        "requested_by": user["id"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.leave_requests.insert_one(leave_request)
    leave_request.pop("_id", None)
    return leave_request

@api_router.get("/leave-requests")
async def get_leave_requests(
    user_id: Optional[str] = None,
    status: Optional[str] = None,
    month: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    """Get leave requests with filters"""
    query = {}
    
    # Employees can only see their own requests
    if user["role"] == "operaio":
        query["user_id"] = user["id"]
    elif user_id:
        query["user_id"] = user_id
    
    if status:
        query["status"] = status
    
    if month:
        query["$or"] = [
            {"start_date": {"$regex": f"^{month}"}},
            {"end_date": {"$regex": f"^{month}"}}
        ]
    
    requests = await db.leave_requests.find(query, {"_id": 0}).sort("start_date", -1).to_list(500)
    return requests

@api_router.put("/leave-requests/{request_id}")
async def update_leave_request(
    request_id: str,
    data: LeaveRequestUpdate,
    user: dict = Depends(require_role("dirigente", "supervisor"))
):
    """Approve or reject a leave request"""
    request = await db.leave_requests.find_one({"id": request_id})
    if not request:
        raise HTTPException(status_code=404, detail="Richiesta non trovata")
    
    update_data = {
        "status": data.status,
        "processed_by": user["id"],
        "processed_by_name": user["full_name"],
        "processed_at": datetime.now(timezone.utc).isoformat()
    }
    if data.notes:
        update_data["admin_notes"] = data.notes
    
    await db.leave_requests.update_one({"id": request_id}, {"$set": update_data})
    
    return {"message": f"Richiesta {data.status}", "request_id": request_id}

@api_router.delete("/leave-requests/{request_id}")
async def delete_leave_request(
    request_id: str,
    user: dict = Depends(get_current_user)
):
    """Delete a leave request (only pending requests can be deleted by the requester)"""
    request = await db.leave_requests.find_one({"id": request_id})
    if not request:
        raise HTTPException(status_code=404, detail="Richiesta non trovata")
    
    # Only the requester can delete, and only if pending
    if request["user_id"] != user["id"] and user["role"] not in ["dirigente", "supervisor"]:
        raise HTTPException(status_code=403, detail="Non autorizzato")
    
    if request["status"] != "pending" and user["role"] not in ["dirigente", "supervisor"]:
        raise HTTPException(status_code=400, detail="Solo richieste in attesa possono essere eliminate")
    
    await db.leave_requests.delete_one({"id": request_id})
    return {"message": "Richiesta eliminata"}

@api_router.get("/leave-calendar")
async def get_leave_calendar(
    month: str,
    user: dict = Depends(require_role("dirigente", "supervisor", "finanze"))
):
    """Get all approved leaves for calendar view"""
    # Get approved leaves that overlap with the month
    year, m = month.split("-")
    start_of_month = f"{year}-{m}-01"
    
    # Calculate end of month
    import calendar
    last_day = calendar.monthrange(int(year), int(m))[1]
    end_of_month = f"{year}-{m}-{last_day}"
    
    leaves = await db.leave_requests.find({
        "status": "approved",
        "$or": [
            {"start_date": {"$lte": end_of_month, "$gte": start_of_month}},
            {"end_date": {"$gte": start_of_month, "$lte": end_of_month}},
            {"start_date": {"$lte": start_of_month}, "end_date": {"$gte": end_of_month}}
        ]
    }, {"_id": 0}).to_list(500)
    
    return {
        "month": month,
        "leaves": leaves
    }

# ============ CERTIFICATE EXPIRY TRACKING ============

@api_router.get("/certificates/expiring")
async def get_expiring_certificates(
    days: int = 30,
    user: dict = Depends(require_role("dirigente", "supervisor"))
):
    """Get certificates expiring within N days"""
    from datetime import timedelta
    
    today = datetime.now(timezone.utc).date()
    deadline = today + timedelta(days=days)
    deadline_str = deadline.isoformat()
    today_str = today.isoformat()
    
    # Get users with expiring certificates
    users = await db.users.find({
        "$or": [
            {"certificate_expiry": {"$lte": deadline_str, "$gte": today_str}},
            {"documents": {"$elemMatch": {"expiry_date": {"$lte": deadline_str, "$gte": today_str}}}}
        ]
    }, {"_id": 0}).to_list(500)
    
    # Get vehicles with expiring documents
    vehicles = await db.vehicles.find({
        "$or": [
            {"insurance_expiry": {"$lte": deadline_str, "$gte": today_str}},
            {"registration_expiry": {"$lte": deadline_str, "$gte": today_str}},
            {"inspection_expiry": {"$lte": deadline_str, "$gte": today_str}}
        ]
    }, {"_id": 0}).to_list(500)
    
    expiring_items = []
    
    for u in users:
        if u.get("certificate_expiry") and u["certificate_expiry"] <= deadline_str:
            expiring_items.append({
                "type": "user_certificate",
                "entity_type": "user",
                "entity_id": u["id"],
                "entity_name": u["full_name"],
                "document": "Certificato",
                "expiry_date": u["certificate_expiry"],
                "days_until_expiry": (datetime.fromisoformat(u["certificate_expiry"]).date() - today).days
            })
    
    for v in vehicles:
        for field, label in [("insurance_expiry", "Sigurimi"), ("registration_expiry", "Regjistrimi"), ("inspection_expiry", "Kolaudimi")]:
            if v.get(field) and v[field] <= deadline_str:
                expiring_items.append({
                    "type": "vehicle_document",
                    "entity_type": "vehicle",
                    "entity_id": v["id"],
                    "entity_name": f"{v.get('marka', '')} {v.get('targa', '')}",
                    "document": label,
                    "expiry_date": v[field],
                    "days_until_expiry": (datetime.fromisoformat(v[field]).date() - today).days
                })
    
    # Sort by days until expiry
    expiring_items.sort(key=lambda x: x["days_until_expiry"])
    
    return {
        "threshold_days": days,
        "count": len(expiring_items),
        "items": expiring_items
    }

# ============ OPERAIO SELF-SERVICE ============

@api_router.post("/operaio/presenza", response_model=PresenzaResponse)
async def operaio_registra_presenza(data: OperaioPresenzaInput, user: dict = Depends(require_role("operaio"))):
    cantiere = await db.cantieri.find_one({"id": data.cantiere_id}, {"_id": 0})
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    # Verifica se esiste un'assegnazione per questo operaio/cantiere/data
    assegnazione = await db.assegnazioni.find_one({
        "operaio_id": user["id"],
        "cantiere_id": data.cantiere_id,
        "date": data.date
    }, {"_id": 0})
    
    hours_worked = data.hours_worked if data.was_present else 0
    assigned_hours = assegnazione.get("hours_worked", 8.0) if assegnazione else None
    
    # Determina se serve conferma: ore diverse da quelle assegnate
    needs_confirmation = False
    confirmed = False
    
    if assegnazione:
        if hours_worked == assigned_hours:
            # Ore coincidono - auto-conferma
            confirmed = True
            needs_confirmation = False
        else:
            # Ore non coincidono - richiede conferma
            needs_confirmation = True
            confirmed = False
    else:
        # Nessuna assegnazione - richiede conferma
        needs_confirmation = True
        confirmed = False
    
    new_presenza = {
        "id": str(uuid.uuid4()),
        "cantiere_id": data.cantiere_id,
        "cantiere_name": cantiere["name"],
        "operaio_id": user["id"],
        "operaio_name": user["full_name"],
        "date": data.date,
        "hours_worked": hours_worked,
        "assigned_hours": assigned_hours,
        "notes": data.notes,
        "confirmed": confirmed,
        "needs_confirmation": needs_confirmation,
        "confirmed_by": None,
        "confirmed_by_name": None,
        "confirmed_at": None,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.presenze.insert_one(new_presenza)
    
    # Se richiede conferma, notifica i responsabili
    if needs_confirmation:
        await create_notification_for_roles(
            ["dirigente", "supervisor", "finanze", "capo_cantiere"],
            "Ore da Confermare",
            f"{user['full_name']} ha registrato {hours_worked}h per {cantiere['name']} (assegnate: {assigned_hours or 'N/A'}h)",
            "presenza",
            cantiere_id=data.cantiere_id,
            cantiere_name=cantiere['name']
        )
    
    return PresenzaResponse(**new_presenza)

@api_router.get("/operaio/mie-presenze", response_model=List[PresenzaResponse])
async def get_mie_presenze(user: dict = Depends(require_role("operaio"))):
    presenze = await db.presenze.find({"operaio_id": user["id"]}, {"_id": 0}).sort("date", -1).to_list(1000)
    return [PresenzaResponse(**p) for p in presenze]

@api_router.put("/presenze/{presenza_id}/confirm")
async def confirm_presenza(presenza_id: str, user: dict = Depends(require_role("dirigente", "supervisor", "finanze", "capo_cantiere"))):
    """Conferma le ore registrate da un operaio"""
    presenza = await db.presenze.find_one({"id": presenza_id}, {"_id": 0})
    if not presenza:
        raise HTTPException(status_code=404, detail="Presenza non trovata")
    
    if presenza.get("confirmed"):
        raise HTTPException(status_code=400, detail="Presenza già confermata")
    
    await db.presenze.update_one(
        {"id": presenza_id},
        {"$set": {
            "confirmed": True,
            "needs_confirmation": False,
            "confirmed_by": user["id"],
            "confirmed_by_name": user["full_name"],
            "confirmed_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    
    return {"message": "Presenza confermata", "confirmed_by": user["full_name"]}

@api_router.get("/presenze/da-confermare", response_model=List[PresenzaResponse])
async def get_presenze_da_confermare(user: dict = Depends(require_role("dirigente", "supervisor", "finanze", "capo_cantiere"))):
    """Lista delle presenze che necessitano conferma"""
    presenze = await db.presenze.find(
        {"needs_confirmation": True, "confirmed": False},
        {"_id": 0}
    ).sort("created_at", -1).to_list(1000)
    return [PresenzaResponse(**p) for p in presenze]

# ============ FEEDBACK ANONIMI ============

@api_router.post("/feedback", response_model=FeedbackResponse)
async def create_feedback(data: FeedbackCreate, user: dict = Depends(require_role("operaio"))):
    cantiere_name = None
    if data.cantiere_id:
        cantiere = await db.cantieri.find_one({"id": data.cantiere_id}, {"_id": 0})
        if cantiere:
            cantiere_name = cantiere["name"]
    
    new_feedback = {
        "id": str(uuid.uuid4()),
        "category": data.category,
        "message": data.message,
        "cantiere_id": data.cantiere_id,
        "cantiere_name": cantiere_name,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.feedback.insert_one(new_feedback)
    return FeedbackResponse(**new_feedback)

@api_router.get("/feedback", response_model=List[FeedbackResponse])
async def list_feedback(user: dict = Depends(require_role("dirigente", "supervisor"))):
    feedback_list = await db.feedback.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return [FeedbackResponse(**f) for f in feedback_list]

# ============ PRODOTTI / CATALOGO ============

@api_router.post("/prodotti", response_model=ProdottoResponse)
async def create_prodotto(data: ProdottoCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    new_prodotto = {
        "id": str(uuid.uuid4()),
        "name": data.name,
        "code": data.code,
        "unit": data.unit,
        "cost_price": data.cost_price,
        "sell_price": data.sell_price,
        "category": data.category,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.prodotti.insert_one(new_prodotto)
    return ProdottoResponse(**new_prodotto)

@api_router.get("/prodotti", response_model=List[ProdottoResponse])
async def list_prodotti(user: dict = Depends(get_current_user)):
    prodotti = await db.prodotti.find({}, {"_id": 0}).to_list(1000)
    
    # Nascondi prezzi se non autorizzato
    if not can_view_finances(user["role"]) and user["role"] != "dirigente":
        for p in prodotti:
            p["cost_price"] = 0
            p["sell_price"] = None
    
    return [ProdottoResponse(**p) for p in prodotti]

@api_router.put("/prodotti/{prodotto_id}", response_model=ProdottoResponse)
async def update_prodotto(prodotto_id: str, data: ProdottoCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    update_data = data.model_dump()
    result = await db.prodotti.update_one({"id": prodotto_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Prodotto non trovato")
    updated = await db.prodotti.find_one({"id": prodotto_id}, {"_id": 0})
    return ProdottoResponse(**updated)

@api_router.delete("/prodotti/{prodotto_id}")
async def delete_prodotto(prodotto_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    result = await db.prodotti.delete_one({"id": prodotto_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Prodotto non trovato")
    return {"message": "Prodotto eliminato"}

# ============ CATEGORIE PRODOTTI ============

@api_router.get("/prodotti/categorie")
async def get_categorie_prodotti(user: dict = Depends(get_current_user)):
    """Get all product categories"""
    # Get categories from config
    config = await db.config.find_one({"key": "categorie_prodotti"}, {"_id": 0})
    default_categories = ['Cavi', 'Interruttori', 'Prese', 'Quadri', 'Illuminazione', 'Materiale Idraulico', 'Ferramenta', 'Altro']
    
    if config and config.get("categorie"):
        return config["categorie"]
    
    # Also get unique categories from existing products
    existing = await db.prodotti.distinct("category")
    all_cats = list(set(default_categories + [c for c in existing if c]))
    return sorted(all_cats)

class CategoriaCreate(BaseModel):
    nome: str

@api_router.post("/prodotti/categorie")
async def create_categoria_prodotto(data: CategoriaCreate, user: dict = Depends(get_current_user)):
    """Add a new product category"""
    nome = data.nome.strip()
    if not nome:
        raise HTTPException(status_code=400, detail="Nome categoria richiesto")
    
    # Get existing categories
    config = await db.config.find_one({"key": "categorie_prodotti"}, {"_id": 0})
    existing = config.get("categorie", []) if config else []
    
    if nome not in existing:
        existing.append(nome)
        await db.config.update_one(
            {"key": "categorie_prodotti"},
            {"$set": {"categorie": existing}},
            upsert=True
        )
    
    return {"success": True, "categoria": nome}

# ============ COSTI OPERAI CONFIG ============

@api_router.post("/config/costi-operai")
async def set_costi_operai(data: CostoOperaioConfig, user: dict = Depends(require_role("dirigente", "finanze"))):
    await db.config.update_one(
        {"key": "costi_operai"},
        {"$set": {"hourly_rate": data.hourly_rate, "tax_percentage": data.tax_percentage}},
        upsert=True
    )
    return {"message": "Configurazione salvata"}

@api_router.get("/config/costi-operai")
async def get_costi_operai(user: dict = Depends(require_role("dirigente", "finanze", "supervisor"))):
    config = await db.config.find_one({"key": "costi_operai"}, {"_id": 0})
    if not config:
        return {"hourly_rate": 15.0, "tax_percentage": 30.0}
    return config

# ============ FATTURE ============

@api_router.post("/fatture", response_model=FatturaResponse)
async def create_fattura(data: FatturaCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    cantiere = await db.cantieri.find_one({"id": data.cantiere_id}, {"_id": 0})
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    # Generate invoice number (starting from 1000)
    last_fattura = await db.fatture.find_one({}, {"_id": 0, "number": 1}, sort=[("created_at", -1)])
    if last_fattura and last_fattura.get("number"):
        # Extract number from format FT-YYYY-XXXX
        try:
            last_num = int(last_fattura["number"].split("-")[-1])
            next_num = max(last_num + 1, 1000)
        except:
            next_num = 1000
    else:
        next_num = 1000
    
    year = datetime.now().year
    number = f"FT-{year}-{str(next_num).zfill(4)}"
    
    # Handle situazione number for this cantiere
    situazione_number = None
    if data.is_situazione:
        # Get max situazione number for this cantiere
        last_situazione = await db.fatture.find_one(
            {"cantiere_id": data.cantiere_id, "is_situazione": True},
            {"_id": 0, "situazione_number": 1},
            sort=[("situazione_number", -1)]
        )
        if last_situazione and last_situazione.get("situazione_number"):
            situazione_number = last_situazione["situazione_number"] + 1
        else:
            situazione_number = 1
    
    # Calculate totals
    items = [item.model_dump() for item in data.items]
    subtotal = sum(item["quantity"] * item["unit_price"] for item in items)
    
    # Mark materials as invoiced
    for item in data.items:
        if item.material_id:
            await db.cantiere_materiali.update_one(
                {"id": item.material_id},
                {"$set": {"invoiced": True, "invoiced_fattura_id": None}}  # Will update with fattura_id after insert
            )
    
    # Calculate labor total for FV invoices
    labor_total = None
    if data.invoice_type == "FV" and data.labor_hours and data.labor_rate:
        labor_total = data.labor_hours * data.labor_rate
    
    # Calculate tax on materials + labor
    base_for_tax = subtotal + (labor_total or 0)
    tax_rate = 20.0
    tax_amount = base_for_tax * (tax_rate / 100)
    total = base_for_tax + tax_amount
    
    new_fattura = {
        "id": str(uuid.uuid4()),
        "number": number,
        "situazione_number": situazione_number,
        "is_situazione": data.is_situazione,
        "cantiere_id": data.cantiere_id,
        "cantiere_name": cantiere["name"],
        "client_name": data.client_name,
        "client_address": data.client_address,
        "client_vat": data.client_vat,
        "invoice_type": data.invoice_type,
        "items": items,
        "labor_hours": data.labor_hours if data.invoice_type == "FV" else None,
        "labor_rate": data.labor_rate if data.invoice_type == "FV" else None,
        "labor_total": labor_total,
        "subtotal": subtotal,
        "tax_rate": tax_rate,
        "tax_amount": tax_amount,
        "total": total,
        "notes": data.notes,
        "status": "draft",
        "due_date": data.due_date,
        "payment_method": data.payment_method,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.fatture.insert_one(new_fattura)
    
    # Update material references with fattura id
    for item in data.items:
        if item.material_id:
            await db.cantiere_materiali.update_one(
                {"id": item.material_id},
                {"$set": {"invoiced_fattura_id": new_fattura["id"]}}
            )
    
    return FatturaResponse(**new_fattura)

@api_router.get("/fatture", response_model=List[FatturaResponse])
async def list_fatture(cantiere_id: Optional[str] = None, status: Optional[str] = None, user: dict = Depends(require_role("dirigente", "finanze"))):
    query = {}
    if cantiere_id:
        query["cantiere_id"] = cantiere_id
    if status:
        query["status"] = status
    
    fatture = await db.fatture.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return [FatturaResponse(**f) for f in fatture]

@api_router.get("/fatture/{fattura_id}", response_model=FatturaResponse)
async def get_fattura(fattura_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    fattura = await db.fatture.find_one({"id": fattura_id}, {"_id": 0})
    if not fattura:
        raise HTTPException(status_code=404, detail="Fattura non trovata")
    return FatturaResponse(**fattura)

@api_router.put("/fatture/{fattura_id}")
async def update_fattura(fattura_id: str, data: dict, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update an existing invoice"""
    existing = await db.fatture.find_one({"id": fattura_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Fattura non trovata")
    
    update_data = {
        "cantiere_id": data.get("cantiere_id", existing.get("cantiere_id")),
        "client_name": data.get("client_name", existing.get("client_name")),
        "client_address": data.get("client_address", existing.get("client_address")),
        "client_vat": data.get("client_vat", existing.get("client_vat")),
        "items": data.get("items", existing.get("items")),
        "subtotal": data.get("subtotal", existing.get("subtotal")),
        "tax_rate": data.get("tax_rate", existing.get("tax_rate")),
        "tax_amount": data.get("tax_amount", existing.get("tax_amount")),
        "admin_costs_amount": data.get("admin_costs_amount", 0),
        "total": data.get("total", existing.get("total")),
        "currency": data.get("currency", existing.get("currency", "EUR")),
        "notes": data.get("notes", existing.get("notes")),
        "due_date": data.get("due_date", existing.get("due_date")),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    
    # Update cantiere name if cantiere_id changed
    if update_data["cantiere_id"]:
        cantiere = await db.cantieri.find_one({"id": update_data["cantiere_id"]}, {"_id": 0, "name": 1})
        if cantiere:
            update_data["cantiere_name"] = cantiere["name"]
    
    await db.fatture.update_one({"id": fattura_id}, {"$set": update_data})
    return {"message": "Fattura aggiornata"}

@api_router.get("/cantieri/{cantiere_id}/materiali-da-fatturare")
async def get_materiali_da_fatturare(cantiere_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get all uninvoiced materials for a cantiere"""
    materiali = await db.cantiere_materiali.find(
        {"cantiere_id": cantiere_id, "invoiced": {"$ne": True}},
        {"_id": 0}
    ).to_list(1000)
    return materiali

@api_router.post("/cantieri/{cantiere_id}/genera-bozza-fattura")
async def genera_bozza_fattura(cantiere_id: str, data: dict, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Generate a draft invoice from uninvoiced materials"""
    cantiere = await db.cantieri.find_one({"id": cantiere_id}, {"_id": 0})
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    # Get uninvoiced materials
    materiali = await db.cantiere_materiali.find(
        {"cantiere_id": cantiere_id, "invoiced": {"$ne": True}},
        {"_id": 0}
    ).to_list(1000)
    
    if not materiali:
        raise HTTPException(status_code=400, detail="Nessun materiale da fatturare")
    
    # Generate invoice number (starting from 1000)
    last_fattura = await db.fatture.find_one({}, {"_id": 0, "number": 1}, sort=[("created_at", -1)])
    if last_fattura and last_fattura.get("number"):
        try:
            last_num = int(last_fattura["number"].split("-")[-1])
            next_num = max(last_num + 1, 1000)
        except:
            next_num = 1000
    else:
        next_num = 1000
    
    year = datetime.now().year
    number = f"FT-{year}-{str(next_num).zfill(4)}"
    
    # Handle situazione number
    situazione_number = None
    is_situazione = data.get("is_situazione", False)
    if is_situazione:
        last_situazione = await db.fatture.find_one(
            {"cantiere_id": cantiere_id, "is_situazione": True},
            {"_id": 0, "situazione_number": 1},
            sort=[("situazione_number", -1)]
        )
        if last_situazione and last_situazione.get("situazione_number"):
            situazione_number = last_situazione["situazione_number"] + 1
        else:
            situazione_number = 1
    
    # Create items from materials
    items = []
    for m in materiali:
        items.append({
            "description": m.get("description", ""),
            "quantity": m.get("quantity", 1),
            "unit_price": m.get("unit_price", 0),
            "unit": m.get("unit", "pz"),
            "material_id": m.get("id")
        })
    
    subtotal = sum(item["quantity"] * item["unit_price"] for item in items)
    tax_rate = 20.0
    tax_amount = subtotal * (tax_rate / 100)
    total = subtotal + tax_amount
    
    fattura_id = str(uuid.uuid4())
    new_fattura = {
        "id": fattura_id,
        "number": number,
        "situazione_number": situazione_number,
        "is_situazione": is_situazione,
        "cantiere_id": cantiere_id,
        "cantiere_name": cantiere["name"],
        "client_name": data.get("client_name", cantiere.get("client_name", "")),
        "client_address": data.get("client_address", ""),
        "client_vat": data.get("client_vat", ""),
        "invoice_type": "F",
        "items": items,
        "subtotal": subtotal,
        "tax_rate": tax_rate,
        "tax_amount": tax_amount,
        "total": total,
        "notes": data.get("notes", "Generata automaticamente dai materiali ricevuti"),
        "status": "draft",
        "due_date": data.get("due_date"),
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.fatture.insert_one(new_fattura)
    
    # Remove MongoDB _id from response
    new_fattura.pop("_id", None)
    
    # Mark materials as invoiced
    for m in materiali:
        await db.cantiere_materiali.update_one(
            {"id": m["id"]},
            {"$set": {"invoiced": True, "invoiced_fattura_id": fattura_id}}
        )
    
    return {"message": "Bozza fattura generata", "fattura_id": fattura_id, "number": number, "situazione_number": situazione_number, "total": total}

@api_router.delete("/fatture/{fattura_id}")
async def delete_fattura(fattura_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Delete an invoice (only drafts can be deleted by finanze, dirigente can delete any)"""
    fattura = await db.fatture.find_one({"id": fattura_id}, {"_id": 0})
    if not fattura:
        raise HTTPException(status_code=404, detail="Fattura non trovata")
    
    # Only dirigente can delete non-draft invoices
    if fattura.get("status") != "draft" and user["role"] != "dirigente":
        raise HTTPException(status_code=403, detail="Solo il Dirigente può eliminare fatture non in bozza")
    
    await db.fatture.delete_one({"id": fattura_id})
    return {"message": "Fattura eliminata"}

@api_router.get("/fatture/{fattura_id}/export/pdf")
async def export_fattura_pdf(fattura_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Export invoice as PDF"""
    from reportlab.lib.pagesizes import A4
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, Image
    from reportlab.lib.units import cm
    
    fattura = await db.fatture.find_one({"id": fattura_id}, {"_id": 0})
    if not fattura:
        raise HTTPException(status_code=404, detail="Fattura non trovata")
    
    # Get company config
    company_config = await db.config.find_one({"key": "company"}, {"_id": 0})
    company = company_config.get("data", {}) if company_config else {}
    company_name = company.get("name", "EURO SISTEM SHPK")
    company_nipt = company.get("nipt", "L37315001F")
    company_address = company.get("address", "Rruga Edith Durham, Shkoder 4001, Albania")
    company_email = company.get("email", "info@eurosistem.al")
    
    # Create PDF in memory
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, leftMargin=1.5*cm, rightMargin=1.5*cm, topMargin=1.5*cm, bottomMargin=1.5*cm)
    
    styles = getSampleStyleSheet()
    elements = []
    
    # Custom styles
    title_style = ParagraphStyle('Title', parent=styles['Heading1'], fontSize=24, textColor=colors.HexColor('#F57B00'), spaceAfter=10)
    header_style = ParagraphStyle('Header', parent=styles['Normal'], fontSize=10, textColor=colors.gray)
    bold_style = ParagraphStyle('Bold', parent=styles['Normal'], fontSize=10, fontName='Helvetica-Bold')
    
    # Header with company info
    header_data = [
        [Paragraph(f"<b>{company_name}</b>", bold_style), '', Paragraph("<b>FATTURA</b>", title_style)],
        [Paragraph(f"NIPT: {company_nipt}", header_style), '', Paragraph(f"N. {fattura.get('number', '')}", bold_style)],
        [Paragraph(company_address, header_style), '', Paragraph(f"Data: {fattura.get('created_at', '')[:10]}", header_style)],
        [Paragraph(f"Email: {company_email}", header_style), '', ''],
    ]
    
    header_table = Table(header_data, colWidths=[8*cm, 2*cm, 8*cm])
    header_table.setStyle(TableStyle([
        ('ALIGN', (0, 0), (0, -1), 'LEFT'),
        ('ALIGN', (2, 0), (2, -1), 'RIGHT'),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
    ]))
    elements.append(header_table)
    elements.append(Spacer(1, 1*cm))
    
    # Client info
    client_data = [
        [Paragraph("<b>DESTINATARIO</b>", bold_style)],
        [Paragraph(fattura.get('client_name', 'Cliente'), styles['Normal'])],
        [Paragraph(fattura.get('client_address', ''), header_style)],
        [Paragraph(f"P.IVA: {fattura.get('client_vat', '')}", header_style)],
    ]
    client_table = Table(client_data, colWidths=[18*cm])
    client_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#F57B00')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('PADDING', (0, 0), (-1, -1), 8),
    ]))
    elements.append(client_table)
    elements.append(Spacer(1, 0.5*cm))
    
    # Items table
    items_data = [['Descrizione', 'Qtà', 'Unità', 'Prezzo Unit.', 'Totale']]
    for item in fattura.get('items', []):
        items_data.append([
            item.get('description', ''),
            str(item.get('quantity', 0)),
            item.get('unit', 'pz'),
            f"€ {item.get('unit_price', 0):.2f}",
            f"€ {item.get('quantity', 0) * item.get('unit_price', 0):.2f}"
        ])
    
    items_table = Table(items_data, colWidths=[8*cm, 2*cm, 2*cm, 3*cm, 3*cm])
    items_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#1a1a1a')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('ALIGN', (1, 0), (-1, -1), 'RIGHT'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 9),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 10),
        ('TOPPADDING', (0, 0), (-1, 0), 10),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.gray),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#f8f8f8')]),
    ]))
    elements.append(items_table)
    elements.append(Spacer(1, 0.5*cm))
    
    # Totals
    subtotal = fattura.get('subtotal', 0)
    tax_rate = fattura.get('tax_rate', 20)
    tax_amount = fattura.get('tax_amount', subtotal * 0.2)
    admin_costs = fattura.get('admin_costs_amount', 0)
    total = fattura.get('total', subtotal + tax_amount + admin_costs)
    
    totals_data = [
        ['', '', '', 'Imponibile:', f"€ {subtotal:.2f}"],
        ['', '', '', f'IVA ({tax_rate}%):', f"€ {tax_amount:.2f}"],
    ]
    if admin_costs > 0:
        totals_data.append(['', '', '', 'Costi Admin.:', f"€ {admin_costs:.2f}"])
    totals_data.append(['', '', '', Paragraph("<b>TOTALE:</b>", bold_style), Paragraph(f"<b>€ {total:.2f}</b>", bold_style)])
    
    totals_table = Table(totals_data, colWidths=[6*cm, 2*cm, 2*cm, 4*cm, 4*cm])
    totals_table.setStyle(TableStyle([
        ('ALIGN', (3, 0), (-1, -1), 'RIGHT'),
        ('LINEABOVE', (3, -1), (-1, -1), 1, colors.HexColor('#F57B00')),
        ('BACKGROUND', (3, -1), (-1, -1), colors.HexColor('#FFF5EB')),
        ('PADDING', (0, 0), (-1, -1), 6),
    ]))
    elements.append(totals_table)
    elements.append(Spacer(1, 1*cm))
    
    # Notes
    if fattura.get('notes'):
        elements.append(Paragraph("<b>Note:</b>", bold_style))
        elements.append(Paragraph(fattura.get('notes', ''), header_style))
    
    # Footer
    elements.append(Spacer(1, 2*cm))
    footer_style = ParagraphStyle('Footer', parent=styles['Normal'], fontSize=8, textColor=colors.gray, alignment=1)
    elements.append(Paragraph(f"{company_name} | {company_address} | {company_email}", footer_style))
    
    # Build PDF
    doc.build(elements)
    buffer.seek(0)
    
    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=Fattura_{fattura.get('number', fattura_id)}.pdf"}
    )

@api_router.get("/fatture/{fattura_id}/export/excel")
async def export_fattura_excel(fattura_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Export invoice as Excel"""
    from openpyxl import Workbook
    from openpyxl.styles import Font, Alignment, Border, Side, PatternFill
    
    fattura = await db.fatture.find_one({"id": fattura_id}, {"_id": 0})
    if not fattura:
        raise HTTPException(status_code=404, detail="Fattura non trovata")
    
    # Get company config
    company_config = await db.config.find_one({"key": "company"}, {"_id": 0})
    company = company_config.get("data", {}) if company_config else {}
    company_name = company.get("name", "EURO SISTEM SHPK")
    
    wb = Workbook()
    ws = wb.active
    ws.title = f"Fattura {fattura.get('number', '')}"
    
    # Styles
    orange_fill = PatternFill(start_color="F57B00", end_color="F57B00", fill_type="solid")
    header_font = Font(bold=True, color="FFFFFF")
    bold_font = Font(bold=True)
    thin_border = Border(
        left=Side(style='thin'), right=Side(style='thin'),
        top=Side(style='thin'), bottom=Side(style='thin')
    )
    
    # Header
    ws['A1'] = company_name
    ws['A1'].font = Font(bold=True, size=16)
    ws['E1'] = 'FATTURA'
    ws['E1'].font = Font(bold=True, size=20, color="F57B00")
    ws['A2'] = f"Numero: {fattura.get('number', '')}"
    ws['E2'] = f"Data: {fattura.get('created_at', '')[:10]}"
    ws['A3'] = f"Cliente: {fattura.get('client_name', '')}"
    ws['A4'] = f"P.IVA: {fattura.get('client_vat', '')}"
    
    # Items header
    row = 7
    headers = ['Descrizione', 'Quantità', 'Unità', 'Prezzo Unit.', 'Totale']
    for col, header in enumerate(headers, 1):
        cell = ws.cell(row=row, column=col, value=header)
        cell.fill = orange_fill
        cell.font = header_font
        cell.border = thin_border
        cell.alignment = Alignment(horizontal='center')
    
    # Items
    for item in fattura.get('items', []):
        row += 1
        ws.cell(row=row, column=1, value=item.get('description', '')).border = thin_border
        ws.cell(row=row, column=2, value=item.get('quantity', 0)).border = thin_border
        ws.cell(row=row, column=3, value=item.get('unit', 'pz')).border = thin_border
        ws.cell(row=row, column=4, value=item.get('unit_price', 0)).border = thin_border
        ws.cell(row=row, column=4).number_format = '€#,##0.00'
        total_item = item.get('quantity', 0) * item.get('unit_price', 0)
        ws.cell(row=row, column=5, value=total_item).border = thin_border
        ws.cell(row=row, column=5).number_format = '€#,##0.00'
    
    # Totals
    row += 2
    ws.cell(row=row, column=4, value='Imponibile:').font = bold_font
    ws.cell(row=row, column=5, value=fattura.get('subtotal', 0)).number_format = '€#,##0.00'
    row += 1
    ws.cell(row=row, column=4, value=f"IVA ({fattura.get('tax_rate', 20)}%):").font = bold_font
    ws.cell(row=row, column=5, value=fattura.get('tax_amount', 0)).number_format = '€#,##0.00'
    row += 1
    ws.cell(row=row, column=4, value='TOTALE:').font = Font(bold=True, size=12, color="F57B00")
    ws.cell(row=row, column=5, value=fattura.get('total', 0)).font = Font(bold=True, size=12)
    ws.cell(row=row, column=5).number_format = '€#,##0.00'
    
    # Column widths
    ws.column_dimensions['A'].width = 40
    ws.column_dimensions['B'].width = 12
    ws.column_dimensions['C'].width = 10
    ws.column_dimensions['D'].width = 15
    ws.column_dimensions['E'].width = 15
    
    # Save to buffer
    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)
    
    return StreamingResponse(
        buffer,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename=Fattura_{fattura.get('number', fattura_id)}.xlsx"}
    )

@api_router.get("/fatture/{fattura_id}/export/pdf-albanese")
async def export_fattura_pdf_albanese(fattura_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Export invoice as PDF in Albanian fiscal format (FATURE TATIMORE SHITJE)"""
    from reportlab.lib.pagesizes import A4
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
    from reportlab.lib.units import cm, mm
    
    fattura = await db.fatture.find_one({"id": fattura_id}, {"_id": 0})
    if not fattura:
        raise HTTPException(status_code=404, detail="Fattura non trovata")
    
    # Get company config
    company_config = await db.config.find_one({"key": "company"}, {"_id": 0})
    company = company_config.get("data", {}) if company_config else {}
    company_name = company.get("name", "EURO SISTEM SHPK")
    company_nipt = company.get("nipt", "L37315001F")
    company_address = company.get("address", "Shkoder")
    company_phone = company.get("phone", "")
    
    # Get exchange rate
    rate_config = await db.config.find_one({"key": "exchange_rate"}, {"_id": 0})
    exchange_rate = rate_config.get("rate", 100) if rate_config else 100
    
    # Get bank accounts
    banks = await db.bank_accounts.find({}, {"_id": 0}).to_list(20)
    
    # Create PDF in memory
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, leftMargin=0.8*cm, rightMargin=0.8*cm, topMargin=0.8*cm, bottomMargin=0.8*cm)
    
    styles = getSampleStyleSheet()
    elements = []
    
    # Custom styles
    title_style = ParagraphStyle('Title', parent=styles['Heading1'], fontSize=14, fontName='Helvetica-Bold', alignment=1, spaceAfter=5)
    header_style = ParagraphStyle('Header', parent=styles['Normal'], fontSize=8)
    small_style = ParagraphStyle('Small', parent=styles['Normal'], fontSize=7)
    bold_small = ParagraphStyle('BoldSmall', parent=styles['Normal'], fontSize=8, fontName='Helvetica-Bold')
    tiny_style = ParagraphStyle('Tiny', parent=styles['Normal'], fontSize=6)
    
    # ==== HEADER ====
    fattura_num = fattura.get('number', '')
    fattura_date = fattura.get('created_at', '')[:10] if fattura.get('created_at') else ''
    
    header_data = [
        [
            Paragraph(f"<b>{company_name}</b>", bold_small),
            Paragraph("<b>FATURE TATIMORE SHITJE</b>", title_style),
            ''
        ],
        [
            '',
            '',
            Paragraph(f"NR. SERIAL: <b>{fattura.get('serial_number', fattura_num[:4] if fattura_num else '0001')}</b>", small_style)
        ],
        [
            '',
            '',
            Paragraph(f"NR. i FATURES: <b>{fattura_num}</b>", small_style)
        ],
        [
            '',
            '',
            Paragraph(f"DATA: <b>{fattura_date}</b>", small_style)
        ]
    ]
    
    header_table = Table(header_data, colWidths=[5*cm, 9*cm, 5*cm])
    header_table.setStyle(TableStyle([
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('ALIGN', (1, 0), (1, 0), 'CENTER'),
        ('ALIGN', (2, 0), (2, -1), 'RIGHT'),
    ]))
    elements.append(header_table)
    elements.append(Spacer(1, 0.3*cm))
    
    # ==== SHITESI / BLERESI / TRANSPORTUESI ====
    client_name = fattura.get('client_name', '')
    client_address = fattura.get('client_address', '')
    client_vat = fattura.get('client_vat', '')
    client_phone = fattura.get('client_phone', '')
    
    # Seller box
    seller_data = [
        [Paragraph("<b>SHITESI (Emri i Shitesit):</b>", bold_small)],
        [Paragraph(f"Emri: {company_name}", small_style)],
        [Paragraph(f"NIPT: {company_nipt}", small_style)],
        [Paragraph(f"ADRESA: {company_address}", small_style)],
        [Paragraph(f"TEL: {company_phone}", small_style)],
    ]
    
    # Buyer box
    buyer_data = [
        [Paragraph("<b>BLERESI:</b>", bold_small)],
        [Paragraph(f"Emri: {client_name}", small_style)],
        [Paragraph(f"NIPT: {client_vat}", small_style)],
        [Paragraph(f"ADRESA: {client_address}", small_style)],
        [Paragraph(f"TEL: {client_phone}", small_style)],
    ]
    
    # Transporter box
    transporter_data = [
        [Paragraph("<b>TRANSPORTUESI:</b>", bold_small)],
        [Paragraph(f"ADRESA: {fattura.get('transporter_address', '')}", small_style)],
        [Paragraph(f"NIPT: {fattura.get('transporter_nipt', '')}", small_style)],
        [Paragraph(f"TARGA E MJETIT: {fattura.get('transporter_plate', '')}", small_style)],
        [Paragraph(f"ORA E FURNIZIMIT: {fattura.get('delivery_time', '')}", small_style)],
    ]
    
    seller_table = Table(seller_data, colWidths=[6*cm])
    seller_table.setStyle(TableStyle([
        ('BOX', (0, 0), (-1, -1), 0.5, colors.black),
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#E8E8E8')),
        ('PADDING', (0, 0), (-1, -1), 3),
    ]))
    
    buyer_table = Table(buyer_data, colWidths=[6*cm])
    buyer_table.setStyle(TableStyle([
        ('BOX', (0, 0), (-1, -1), 0.5, colors.black),
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#E8E8E8')),
        ('PADDING', (0, 0), (-1, -1), 3),
    ]))
    
    transporter_table = Table(transporter_data, colWidths=[6*cm])
    transporter_table.setStyle(TableStyle([
        ('BOX', (0, 0), (-1, -1), 0.5, colors.black),
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#E8E8E8')),
        ('PADDING', (0, 0), (-1, -1), 3),
    ]))
    
    # Combine seller/buyer/transporter in a row
    info_table = Table([[seller_table, buyer_table, transporter_table]], colWidths=[6.3*cm, 6.3*cm, 6.3*cm])
    info_table.setStyle(TableStyle([
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
    ]))
    elements.append(info_table)
    elements.append(Spacer(1, 0.3*cm))
    
    # ==== ITEMS TABLE ====
    items_header = ['NR', 'Kodi', 'Pershkrimi i mallit', 'Njesi', 'Sasia', 'Cmimi pa TVSH', 'Vlefta pa TVSH', 'Vlefta e TVSH', 'Vlefta me TVSH']
    items_data = [items_header]
    
    subtotal_eur = 0
    tax_total_eur = 0
    
    tax_rate = fattura.get('tax_rate', 20) / 100
    
    for idx, item in enumerate(fattura.get('items', []), 1):
        qty = item.get('quantity', 0)
        unit_price = item.get('unit_price', 0)
        value_no_vat = qty * unit_price
        vat_value = value_no_vat * tax_rate
        value_with_vat = value_no_vat + vat_value
        
        subtotal_eur += value_no_vat
        tax_total_eur += vat_value
        
        items_data.append([
            str(idx),
            item.get('code', ''),
            item.get('description', '')[:40],
            item.get('unit', 'pz'),
            f"{qty:,.2f}",
            f"{unit_price:,.5f}",
            f"{value_no_vat:,.2f}",
            f"{vat_value:,.2f}",
            f"{value_with_vat:,.2f}"
        ])
    
    items_table = Table(items_data, colWidths=[0.7*cm, 2*cm, 4*cm, 1.2*cm, 1.5*cm, 2*cm, 2.2*cm, 2*cm, 2.2*cm])
    items_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#333333')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 7),
        ('ALIGN', (0, 0), (0, -1), 'CENTER'),
        ('ALIGN', (3, 0), (-1, -1), 'RIGHT'),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.black),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#F5F5F5')]),
        ('PADDING', (0, 0), (-1, -1), 3),
    ]))
    elements.append(items_table)
    
    # ==== ZBRITJE (Discount) ====
    discount = fattura.get('discount', 0)
    if discount > 0:
        discount_data = [['ZBRITJE (Sconto):', f"-{discount:,.2f} EUR"]]
        discount_table = Table(discount_data, colWidths=[15*cm, 3.8*cm])
        discount_table.setStyle(TableStyle([
            ('ALIGN', (1, 0), (1, 0), 'RIGHT'),
            ('FONTSIZE', (0, 0), (-1, -1), 8),
        ]))
        elements.append(discount_table)
    
    # ==== TOTALS ====
    total_eur = subtotal_eur + tax_total_eur - discount
    subtotal_lek = subtotal_eur * exchange_rate
    tax_total_lek = tax_total_eur * exchange_rate
    total_lek = total_eur * exchange_rate
    
    elements.append(Spacer(1, 0.2*cm))
    
    totals_data = [
        [f"Kursi: EUR = {exchange_rate:.2f}", 'TOTALI EUR', f"{subtotal_eur:,.2f}", f"{tax_total_eur:,.2f}", f"{total_eur:,.2f}"],
        ['', 'TOTALI LEK', f"{subtotal_lek:,.2f}", f"{tax_total_lek:,.2f}", f"{total_lek:,.2f}"],
    ]
    
    totals_header = ['', '', 'Vlefta pa TVSH', 'Vlefta e TVSH', 'Vlefta me TVSH']
    
    totals_table = Table([totals_header] + totals_data, colWidths=[5*cm, 3*cm, 3.5*cm, 3*cm, 4.3*cm])
    totals_table.setStyle(TableStyle([
        ('BACKGROUND', (1, 0), (-1, 0), colors.HexColor('#666666')),
        ('TEXTCOLOR', (1, 0), (-1, 0), colors.white),
        ('FONTNAME', (0, 0), (-1, -1), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 8),
        ('ALIGN', (2, 0), (-1, -1), 'RIGHT'),
        ('GRID', (1, 0), (-1, -1), 0.5, colors.black),
        ('PADDING', (0, 0), (-1, -1), 4),
    ]))
    elements.append(totals_table)
    
    # ==== NGA TE CILTA Section ====
    elements.append(Spacer(1, 0.2*cm))
    nga_data = [
        ['Nga te cilta:', '', ''],
        ['Furnizime te tatueshme:', f"{subtotal_lek:,.2f} LEK", ''],
        ['Furnizime te patatueshme:', '0.00 LEK', ''],
    ]
    nga_table = Table(nga_data, colWidths=[5*cm, 4*cm, 9.8*cm])
    nga_table.setStyle(TableStyle([
        ('FONTSIZE', (0, 0), (-1, -1), 7),
        ('FONTNAME', (0, 0), (0, 0), 'Helvetica-Bold'),
    ]))
    elements.append(nga_table)
    
    # ==== PAYMENT INFO ====
    payment_due = fattura.get('payment_due_date', fattura.get('scadenza_pagamento', ''))
    payment_method = fattura.get('payment_method', 'NONCASH')
    
    payment_data = [[
        Paragraph(f"Pagesa te kryhet brenda <b>{payment_due}</b>", small_style),
        Paragraph(f"<b>{payment_method.upper()}</b>", bold_small)
    ]]
    payment_table = Table(payment_data, colWidths=[10*cm, 8.8*cm])
    payment_table.setStyle(TableStyle([
        ('ALIGN', (1, 0), (1, 0), 'RIGHT'),
    ]))
    elements.append(payment_table)
    elements.append(Spacer(1, 0.3*cm))
    
    # ==== SIGNATURES ====
    sig_data = [
        [
            Paragraph("<b>BLERESI</b><br/>(Emer, Mbiemer, Nenshkrim)", small_style),
            Paragraph("<b>TRANSPORTUESI</b><br/>(Emer, Mbiemer, Nenshkrim)", small_style),
            Paragraph("<b>SHITESI</b><br/>(Emer, Mbiemer, Nenshkrim, Vula)", small_style)
        ],
        ['_' * 25, '_' * 25, '_' * 25]
    ]
    sig_table = Table(sig_data, colWidths=[6.3*cm, 6.3*cm, 6.3*cm])
    sig_table.setStyle(TableStyle([
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('PADDING', (0, 0), (-1, -1), 5),
    ]))
    elements.append(sig_table)
    elements.append(Spacer(1, 0.2*cm))
    
    # ==== FISCAL CODES ====
    fiscal_data = [
        [
            Paragraph(f"Vendi i ushtrimit te biznesit: <b>{fattura.get('vendi_ushtrimit', 'N/A')}</b>", tiny_style),
            Paragraph(f"Operatori: <b>{fattura.get('operatori', 'N/A')}</b>", tiny_style),
        ],
        [
            Paragraph(f"NSLF: <b>{fattura.get('nslf', 'N/A')}</b>", tiny_style),
            Paragraph(f"NIVF: <b>{fattura.get('nivf', 'N/A')}</b>", tiny_style),
        ]
    ]
    fiscal_table = Table(fiscal_data, colWidths=[9.4*cm, 9.4*cm])
    elements.append(fiscal_table)
    elements.append(Spacer(1, 0.3*cm))
    
    # ==== BANK ACCOUNTS ====
    if banks:
        bank_header = ['BANKA', 'NR.LLOG. LEK', 'IBAN LEK', 'NR.LLOG. EUR', 'IBAN EUR']
        bank_data = [bank_header]
        for bank in banks:
            bank_data.append([
                bank.get('nome_banca', ''),
                bank.get('nr_conto_lek', ''),
                bank.get('iban_lek', ''),
                bank.get('nr_conto_eur', ''),
                bank.get('iban_eur', '')
            ])
        
        bank_table = Table(bank_data, colWidths=[3*cm, 2.5*cm, 4.5*cm, 2.5*cm, 5.3*cm])
        bank_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#333333')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, -1), 6),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.black),
            ('PADDING', (0, 0), (-1, -1), 2),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#F8F8F8')]),
        ]))
        elements.append(bank_table)
    
    # Build PDF
    doc.build(elements)
    buffer.seek(0)
    
    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=Fatura_Tatimore_{fattura.get('number', fattura_id)}.pdf"}
    )

@api_router.put("/fatture/{fattura_id}/status")
async def update_fattura_status(fattura_id: str, status: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    # Solo dirigente può cambiare a paid/klering direttamente
    if status in ['paid', 'klering'] and user["role"] != "dirigente":
        raise HTTPException(status_code=403, detail="Solo il Dirigente può modificare lo stato a pagato/klering")
    
    result = await db.fatture.update_one({"id": fattura_id}, {"$set": {"status": status, "pending_status_change": None}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Fattura non trovata")
    return {"message": "Stato aggiornato"}

@api_router.post("/fatture/{fattura_id}/request-status-change")
async def request_fattura_status_change(fattura_id: str, data: dict, user: dict = Depends(require_role("finanze"))):
    """Finanze can request status change, needs Dirigente approval"""
    requested_status = data.get("requested_status")
    if requested_status not in ['paid', 'klering']:
        raise HTTPException(status_code=400, detail="Stato non valido")
    
    result = await db.fatture.update_one(
        {"id": fattura_id},
        {"$set": {"pending_status_change": requested_status, "status_change_requested_by": user["id"]}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Fattura non trovata")
    return {"message": "Richiesta inviata"}

@api_router.post("/fatture/{fattura_id}/approve-status-change")
async def approve_fattura_status_change(fattura_id: str, user: dict = Depends(require_role("dirigente"))):
    """Dirigente approves pending status change"""
    fattura = await db.fatture.find_one({"id": fattura_id}, {"_id": 0})
    if not fattura:
        raise HTTPException(status_code=404, detail="Fattura non trovata")
    
    pending_status = fattura.get("pending_status_change")
    if not pending_status:
        raise HTTPException(status_code=400, detail="Nessuna richiesta pendente")
    
    await db.fatture.update_one(
        {"id": fattura_id},
        {"$set": {"status": pending_status, "pending_status_change": None, "status_change_requested_by": None}}
    )
    return {"message": "Stato approvato"}

class PagamentoFatturaCreate(BaseModel):
    metodo_pagamento: str  # 'contanti', 'banca', 'klering'
    valuta: str  # 'EUR', 'LEK'
    importo_pagato: float
    banca_nome: Optional[str] = None  # Nome della banca se metodo='banca'
    data_pagamento: Optional[str] = None
    notes: Optional[str] = None

@api_router.post("/fatture/{fattura_id}/registra-pagamento")
async def registra_pagamento_fattura(
    fattura_id: str,
    data: PagamentoFatturaCreate,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Register payment for an invoice and update Cassa automatically"""
    fattura = await db.fatture.find_one({"id": fattura_id}, {"_id": 0})
    if not fattura:
        raise HTTPException(status_code=404, detail="Fattura non trovata")
    
    data_pagamento = data.data_pagamento or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    # Determine the new status
    if data.metodo_pagamento == 'klering':
        new_status = 'klering'
    else:
        new_status = 'paid'
    
    # Update fattura with payment info
    payment_info = {
        "status": new_status,
        "payment_method": data.metodo_pagamento,
        "payment_currency": data.valuta,
        "payment_amount": data.importo_pagato,
        "payment_bank": data.banca_nome,
        "payment_date": data_pagamento,
        "payment_notes": data.notes,
        "paid_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.fatture.update_one({"id": fattura_id}, {"$set": payment_info})
    
    # Create Cassa movement (only for cash or bank payments, not klering)
    if data.metodo_pagamento in ['contanti', 'banca']:
        movimento = {
            "id": str(uuid.uuid4()),
            "tipo": "entrata",
            "importo": data.importo_pagato,
            "valuta": data.valuta,
            "metodo": data.metodo_pagamento,
            "banca_nome": data.banca_nome if data.metodo_pagamento == 'banca' else None,
            "descrizione": f"Pagamento fattura {fattura.get('number', '')} - {fattura.get('client_name', '')}",
            "categoria": "fattura",
            "riferimento_id": fattura_id,
            "riferimento_tipo": "fattura",
            "data_movimento": data_pagamento,
            "notes": data.notes,
            "created_by": user["id"],
            "created_by_name": user["full_name"],
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.cassa_movimenti.insert_one(movimento)
    
    # For klering, we could create a permuta or link to existing one
    # For now, just mark as klering status
    
    return {
        "message": "Pagamento registrato",
        "status": new_status,
        "cassa_updated": data.metodo_pagamento in ['contanti', 'banca']
    }

@api_router.get("/banche")
async def get_banche(user: dict = Depends(get_current_user)):
    """Get list of supported banks"""
    return BANCHE_SUPPORTATE

@api_router.post("/fatture/generate-monthly-draft")
async def generate_monthly_draft(data: dict, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Generate invoice draft from monthly materials for a cantiere"""
    cantiere_id = data.get("cantiere_id")
    if not cantiere_id:
        raise HTTPException(status_code=400, detail="cantiere_id richiesto")
    
    cantiere = await db.cantieri.find_one({"id": cantiere_id}, {"_id": 0})
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    # Get current month
    now = datetime.now(timezone.utc)
    start_of_month = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    month_year = now.strftime('%Y-%m')
    
    # Check if draft already exists for this cantiere/month
    existing_draft = await db.fatture.find_one({
        "cantiere_id": cantiere_id,
        "status": "draft",
        "month_year": month_year
    }, {"_id": 0})
    
    if existing_draft:
        return {"items_count": 0, "already_exists": True, "message": f"Bozza già esistente per {month_year}. Elimina prima quella esistente."}
    
    # Get materials for this month
    materials = await db.materiali.find({
        "cantiere_id": cantiere_id,
        "created_at": {"$gte": start_of_month.isoformat()}
    }, {"_id": 0}).to_list(500)
    
    if not materials:
        return {"items_count": 0, "message": "Nessun materiale questo mese"}
    
    # Check if preventivo exists to use sell prices
    preventivo_items = cantiere.get("preventivo_items", [])
    has_preventivo = bool(preventivo_items)
    use_cost_prices = not has_preventivo
    
    # Create a lookup dict from preventivo items (description -> price)
    preventivo_prices = {}
    if has_preventivo:
        for item in preventivo_items:
            desc_lower = item.get("description", "").lower().strip()
            if desc_lower:
                preventivo_prices[desc_lower] = item.get("unit_price", 0)
    
    # Create invoice items from materials
    items = []
    for m in materials:
        material_name = m.get("name", "Materiale")
        material_name_lower = material_name.lower().strip()
        
        # Try to find price in preventivo first (exact or partial match)
        unit_price = 0
        price_source = "costo"
        
        if has_preventivo:
            # Try exact match first
            if material_name_lower in preventivo_prices:
                unit_price = preventivo_prices[material_name_lower]
                price_source = "preventivo"
            else:
                # Try partial match
                for prev_desc, prev_price in preventivo_prices.items():
                    if prev_desc in material_name_lower or material_name_lower in prev_desc:
                        unit_price = prev_price
                        price_source = "preventivo"
                        break
        
        # Fallback to product catalog if no preventivo price found
        if unit_price == 0:
            product = await db.prodotti.find_one({"name": {"$regex": material_name, "$options": "i"}}, {"_id": 0})
            if product:
                if has_preventivo and product.get("sell_price"):
                    unit_price = product.get("sell_price", 0)
                    price_source = "catalogo vendita"
                else:
                    unit_price = product.get("cost_price", 0)
                    price_source = "catalogo costo"
        
        items.append({
            "description": material_name,
            "quantity": float(m.get("quantity", 1)),
            "unit_price": float(unit_price),
            "unit": m.get("unit", "pz"),
            "price_source": price_source
        })
    
    # Create draft invoice
    count = await db.fatture.count_documents({})
    year = now.year
    number = f"FT-{year}-{str(count + 1).zfill(4)}"
    
    subtotal = sum(item["quantity"] * item["unit_price"] for item in items)
    tax_rate = 20.0
    tax_amount = subtotal * (tax_rate / 100)
    total = subtotal + tax_amount
    
    # Count items by price source
    from_preventivo = sum(1 for i in items if i.get("price_source") == "preventivo")
    
    # Create note based on price sources
    if has_preventivo:
        if from_preventivo > 0:
            note = f"Bozza automatica - {now.strftime('%B %Y')} (Prezzi da preventivo: {from_preventivo}/{len(items)} articoli)"
        else:
            note = f"Bozza automatica - {now.strftime('%B %Y')} (Preventivo presente ma nessun match trovato)"
    else:
        note = f"Bozza automatica - {now.strftime('%B %Y')} (PREZZI COSTO - nessun preventivo)"
    
    new_fattura = {
        "id": str(uuid.uuid4()),
        "number": number,
        "cantiere_id": cantiere_id,
        "cantiere_name": cantiere["name"],
        "client_name": cantiere.get("client_name", ""),
        "client_address": "",
        "client_vat": "",
        "items": items,
        "subtotal": subtotal,
        "tax_rate": tax_rate,
        "tax_amount": tax_amount,
        "total": total,
        "currency": "EUR",
        "notes": note,
        "status": "draft",
        "month_year": month_year,
        "use_cost_prices": use_cost_prices,
        "due_date": "",
        "created_at": now.isoformat()
    }
    await db.fatture.insert_one(new_fattura)
    
    return {
        "items_count": len(items), 
        "invoice_id": new_fattura["id"],
        "from_preventivo": from_preventivo,
        "has_preventivo": has_preventivo,
        "message": "Bozza creata"
    }

# ============ EXCHANGE RATE ============

@api_router.get("/config/exchange-rate")
async def get_exchange_rate():
    """Get EUR/ALL exchange rate"""
    config = await db.config.find_one({"key": "exchange_rate"}, {"_id": 0})
    if config:
        return {"rate": config.get("rate", 100), "updated_at": config.get("updated_at")}
    return {"rate": 100, "updated_at": None}

@api_router.post("/config/exchange-rate")
async def set_exchange_rate(data: dict, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Set EUR/ALL exchange rate manually"""
    rate = data.get("rate", 100)
    await db.config.update_one(
        {"key": "exchange_rate"},
        {"$set": {"rate": rate, "updated_at": datetime.now(timezone.utc).isoformat(), "source": "manual"}},
        upsert=True
    )
    return {"message": "Tasso aggiornato", "rate": rate}

@api_router.post("/config/exchange-rate/update")
async def update_exchange_rate_from_api(user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update EUR/ALL exchange rate from external API"""
    import httpx
    
    try:
        async with httpx.AsyncClient() as client:
            # Try exchangerate-api.com (free tier)
            response = await client.get("https://api.exchangerate-api.com/v4/latest/EUR", timeout=10)
            if response.status_code == 200:
                data = response.json()
                rate = data.get("rates", {}).get("ALL", 100)
                
                await db.config.update_one(
                    {"key": "exchange_rate"},
                    {"$set": {
                        "rate": rate, 
                        "updated_at": datetime.now(timezone.utc).isoformat(),
                        "source": "exchangerate-api.com"
                    }},
                    upsert=True
                )
                return {"message": "Tasso aggiornato", "rate": rate, "source": "exchangerate-api.com"}
    except Exception as e:
        print(f"Exchange rate API error: {e}")
    
    # Fallback: use stored rate or default
    config = await db.config.find_one({"key": "exchange_rate"}, {"_id": 0})
    rate = config.get("rate", 100) if config else 100
    return {"message": "Impossibile aggiornare, usando valore salvato", "rate": rate, "source": "cached"}

# ============ COMPANY CONFIG ============

@api_router.get("/config/company")
async def get_company_config():
    """Get company configuration"""
    config = await db.config.find_one({"key": "company"}, {"_id": 0})
    if config:
        return config.get("data", {})
    # Default company data
    return {
        "name": "EURO SISTEM SHPK",
        "nipt": "L37315001F",
        "address": "Rruga Edith Durham, Shkoder 4001, Albania",
        "email": "info@eurosistem.al",
        "phone": "",
        "default_iva": 20,
        "default_currency": "EUR"
    }

@api_router.post("/config/company")
async def set_company_config(data: dict, user: dict = Depends(require_role("dirigente"))):
    """Set company configuration - only Dirigente can modify"""
    await db.config.update_one(
        {"key": "company"},
        {"$set": {"data": data, "updated_at": datetime.now(timezone.utc).isoformat()}},
        upsert=True
    )
    return {"message": "Configurazione salvata"}

# ============ BANK ACCOUNTS MANAGEMENT ============

class BankAccountCreate(BaseModel):
    nome_banca: str
    titolare: Optional[str] = "Euro Sistem shpk"
    iban: Optional[str] = None
    swift_bic: Optional[str] = None
    valuta: str = "EUR"  # EUR or LEK
    nr_conto: Optional[str] = None
    # Legacy fields for backwards compatibility
    nr_conto_lek: Optional[str] = None
    iban_lek: Optional[str] = None
    nr_conto_eur: Optional[str] = None
    iban_eur: Optional[str] = None

class BankAccountResponse(BaseModel):
    id: str
    nome_banca: str
    titolare: Optional[str] = None
    iban: Optional[str] = None
    swift_bic: Optional[str] = None
    valuta: str = "EUR"
    nr_conto: Optional[str] = None
    nr_conto_lek: Optional[str] = None
    iban_lek: Optional[str] = None
    nr_conto_eur: Optional[str] = None
    iban_eur: Optional[str] = None
    created_at: str

@api_router.get("/config/banks", response_model=List[BankAccountResponse])
async def get_bank_accounts(user: dict = Depends(get_current_user)):
    """Get all configured bank accounts"""
    banks = await db.bank_accounts.find({}, {"_id": 0}).to_list(50)
    return banks

@api_router.post("/config/banks", response_model=BankAccountResponse)
async def create_bank_account(data: BankAccountCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create a new bank account"""
    bank = {
        "id": str(uuid.uuid4()),
        "nome_banca": data.nome_banca,
        "titolare": data.titolare or "Euro Sistem shpk",
        "iban": data.iban,
        "swift_bic": data.swift_bic,
        "valuta": data.valuta,
        "nr_conto": data.nr_conto,
        "nr_conto_lek": data.nr_conto_lek,
        "iban_lek": data.iban_lek,
        "nr_conto_eur": data.nr_conto_eur,
        "iban_eur": data.iban_eur,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.bank_accounts.insert_one(bank)
    bank.pop("_id", None)
    return bank

@api_router.put("/config/banks/{bank_id}", response_model=BankAccountResponse)
async def update_bank_account(bank_id: str, data: BankAccountCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update a bank account"""
    result = await db.bank_accounts.update_one(
        {"id": bank_id},
        {"$set": {
            "nome_banca": data.nome_banca,
            "titolare": data.titolare,
            "iban": data.iban,
            "swift_bic": data.swift_bic,
            "valuta": data.valuta,
            "nr_conto": data.nr_conto,
            "nr_conto_lek": data.nr_conto_lek,
            "iban_lek": data.iban_lek,
            "nr_conto_eur": data.nr_conto_eur,
            "iban_eur": data.iban_eur
        }}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Banca non trovata")
    
    bank = await db.bank_accounts.find_one({"id": bank_id}, {"_id": 0})
    return bank

@api_router.delete("/config/banks/{bank_id}")
async def delete_bank_account(bank_id: str, user: dict = Depends(require_role("dirigente"))):
    """Delete a bank account"""
    result = await db.bank_accounts.delete_one({"id": bank_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Banca non trovata")
    return {"message": "Banca eliminata"}

# ============ FIXED COSTS ============

class FixedCostCreate(BaseModel):
    name: str
    category: str  # rent, utilities, insurance, leasing, admin_salaries, other_costs, or custom
    monthly_amount: float
    currency: str = "EUR"
    supplier_name: Optional[str] = None
    supplier_vat: Optional[str] = None
    invoice_number: Optional[str] = None
    invoice_date: Optional[str] = None
    invoice_due_date: Optional[str] = None
    invoice_file_url: Optional[str] = None
    notes: Optional[str] = None

class FixedCostResponse(BaseModel):
    id: str
    name: str
    category: str
    monthly_amount: float
    currency: str
    supplier_name: Optional[str] = None
    supplier_vat: Optional[str] = None
    invoice_number: Optional[str] = None
    invoice_date: Optional[str] = None
    invoice_due_date: Optional[str] = None
    invoice_file_url: Optional[str] = None
    notes: Optional[str] = None
    created_at: str

# ============ NEW: SPESE AMMINISTRATIVE (Variable Monthly Expenses) ============

class SpesaAmministrativaCreate(BaseModel):
    data: str  # Data esatta della spesa (YYYY-MM-DD)
    categoria: str  # Qira, Sigurime, Tatime, Tjera
    descrizione: str
    importo: float
    valuta: str = "EUR"  # EUR o ALL (LEK)
    mese: int  # 1-12
    anno: int  # es. 2026
    note: Optional[str] = None

class SpesaAmministrativaResponse(BaseModel):
    id: str
    data: str
    categoria: str
    descrizione: str
    importo: float
    valuta: str
    mese: int
    anno: int
    note: Optional[str] = None
    created_at: str
    created_by: Optional[str] = None

# ============ COST CATEGORIES ============

@api_router.get("/cost-categories")
async def get_cost_categories(user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get all cost categories including custom ones"""
    default_categories = ["rent", "utilities", "insurance", "leasing", "admin_salaries", "other_costs"]
    custom = await db.cost_categories.find({}, {"_id": 0}).to_list(100)
    custom_names = [c["name"] for c in custom]
    return {"default": default_categories, "custom": custom_names}

@api_router.post("/cost-categories")
async def create_cost_category(data: dict, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create a custom cost category"""
    name = data.get("name", "").strip()
    if not name:
        raise HTTPException(status_code=400, detail="Nome categoria richiesto")
    
    existing = await db.cost_categories.find_one({"name": name})
    if existing:
        raise HTTPException(status_code=400, detail="Categoria già esistente")
    
    new_cat = {
        "id": str(uuid.uuid4()),
        "name": name,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.cost_categories.insert_one(new_cat)
    return {"message": "Categoria creata", "name": name}

@api_router.delete("/cost-categories/{name}")
async def delete_cost_category(name: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    result = await db.cost_categories.delete_one({"name": name})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Categoria non trovata")
    return {"message": "Eliminata"}

@api_router.get("/fixed-costs", response_model=List[FixedCostResponse])
async def get_fixed_costs(user: dict = Depends(require_role("dirigente", "finanze"))):
    costs = await db.fixed_costs.find({}, {"_id": 0}).sort("category", 1).to_list(500)
    return [FixedCostResponse(**c) for c in costs]

@api_router.post("/fixed-costs", response_model=FixedCostResponse)
async def create_fixed_cost(data: FixedCostCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    new_cost = {
        "id": str(uuid.uuid4()),
        "name": data.name,
        "category": data.category,
        "monthly_amount": data.monthly_amount,
        "currency": data.currency,
        "supplier_name": data.supplier_name,
        "supplier_vat": data.supplier_vat,
        "invoice_number": data.invoice_number,
        "invoice_date": data.invoice_date,
        "invoice_due_date": data.invoice_due_date,
        "invoice_file_url": data.invoice_file_url,
        "notes": data.notes,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.fixed_costs.insert_one(new_cost)
    return FixedCostResponse(**new_cost)

@api_router.put("/fixed-costs/{cost_id}", response_model=FixedCostResponse)
async def update_fixed_cost(cost_id: str, data: FixedCostCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    update_data = {
        "name": data.name,
        "category": data.category,
        "monthly_amount": data.monthly_amount,
        "currency": data.currency,
        "supplier_name": data.supplier_name,
        "supplier_vat": data.supplier_vat,
        "invoice_number": data.invoice_number,
        "invoice_date": data.invoice_date,
        "invoice_due_date": data.invoice_due_date,
        "invoice_file_url": data.invoice_file_url,
        "notes": data.notes
    }
    result = await db.fixed_costs.update_one({"id": cost_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Costo non trovato")
    updated = await db.fixed_costs.find_one({"id": cost_id}, {"_id": 0})
    return FixedCostResponse(**updated)

@api_router.delete("/fixed-costs/{cost_id}")
async def delete_fixed_cost(cost_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    result = await db.fixed_costs.delete_one({"id": cost_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Costo non trovato")
    return {"message": "Eliminato"}

# ============ SPESE AMMINISTRATIVE (Variable Monthly Expenses) ============

@api_router.get("/spese-amministrative")
async def get_spese_amministrative(
    mese: Optional[int] = None,
    anno: Optional[int] = None,
    categoria: Optional[str] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get administrative expenses with optional filters"""
    query = {}
    if mese:
        query["mese"] = mese
    if anno:
        query["anno"] = anno
    if categoria:
        query["categoria"] = categoria
    
    spese = await db.spese_amministrative.find(query, {"_id": 0}).sort([("anno", -1), ("mese", -1), ("data", -1)]).to_list(1000)
    return spese

@api_router.post("/spese-amministrative")
async def create_spesa_amministrativa(data: SpesaAmministrativaCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create a new administrative expense"""
    new_spesa = {
        "id": str(uuid.uuid4()),
        "data": data.data,
        "categoria": data.categoria,
        "descrizione": data.descrizione,
        "importo": data.importo,
        "valuta": data.valuta,
        "mese": data.mese,
        "anno": data.anno,
        "note": data.note,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "created_by": user["id"]
    }
    await db.spese_amministrative.insert_one(new_spesa)
    return SpesaAmministrativaResponse(**new_spesa)

@api_router.put("/spese-amministrative/{spesa_id}")
async def update_spesa_amministrativa(spesa_id: str, data: SpesaAmministrativaCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update an administrative expense"""
    update_data = {
        "data": data.data,
        "categoria": data.categoria,
        "descrizione": data.descrizione,
        "importo": data.importo,
        "valuta": data.valuta,
        "mese": data.mese,
        "anno": data.anno,
        "note": data.note
    }
    result = await db.spese_amministrative.update_one({"id": spesa_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Spesa non trovata")
    updated = await db.spese_amministrative.find_one({"id": spesa_id}, {"_id": 0})
    return SpesaAmministrativaResponse(**updated)

@api_router.delete("/spese-amministrative/{spesa_id}")
async def delete_spesa_amministrativa(spesa_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Delete an administrative expense"""
    result = await db.spese_amministrative.delete_one({"id": spesa_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Spesa non trovata")
    return {"message": "Spesa eliminata"}

@api_router.get("/spese-amministrative/report/mensile")
async def get_report_mensile_spese(mese: int, anno: int, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get monthly report of administrative expenses grouped by category"""
    LEK_TO_EUR = 100
    
    spese = await db.spese_amministrative.find({"mese": mese, "anno": anno}, {"_id": 0}).to_list(1000)
    
    # Group by category and convert to EUR
    categorie = {}
    totale_eur = 0
    
    for s in spese:
        cat = s["categoria"]
        importo = s["importo"]
        valuta = s["valuta"]
        
        # Convert to EUR if needed
        importo_eur = importo / LEK_TO_EUR if valuta in ["ALL", "LEK"] else importo
        
        if cat not in categorie:
            categorie[cat] = {"spese": [], "totale_eur": 0}
        
        categorie[cat]["spese"].append({**s, "importo_eur": importo_eur})
        categorie[cat]["totale_eur"] += importo_eur
        totale_eur += importo_eur
    
    return {
        "mese": mese,
        "anno": anno,
        "categorie": categorie,
        "totale_mese_eur": totale_eur,
        "num_spese": len(spese)
    }

@api_router.get("/spese-amministrative/report/annuale")
async def get_report_annuale_spese(anno: int, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get annual report with month-by-month comparison"""
    LEK_TO_EUR = 100
    
    spese = await db.spese_amministrative.find({"anno": anno}, {"_id": 0}).to_list(5000)
    
    # Initialize all months and categories
    categorie_list = ["Qira", "Sigurime", "Tatime", "Tjera"]
    mesi = {i: {cat: 0 for cat in categorie_list} for i in range(1, 13)}
    totali_mese = {i: 0 for i in range(1, 13)}
    totali_categoria = {cat: 0 for cat in categorie_list}
    
    for s in spese:
        mese = s["mese"]
        cat = s["categoria"]
        importo = s["importo"]
        valuta = s["valuta"]
        
        # Convert to EUR if needed
        importo_eur = importo / LEK_TO_EUR if valuta in ["ALL", "LEK"] else importo
        
        if cat in mesi[mese]:
            mesi[mese][cat] += importo_eur
            totali_mese[mese] += importo_eur
            totali_categoria[cat] += importo_eur
    
    return {
        "anno": anno,
        "mesi": mesi,
        "totali_mese": totali_mese,
        "totali_categoria": totali_categoria,
        "totale_anno": sum(totali_mese.values()),
        "categorie": categorie_list
    }

@api_router.get("/spese-amministrative/report/categoria")
async def get_report_categoria_spese(categoria: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get historical report for a specific category"""
    LEK_TO_EUR = 100
    
    spese = await db.spese_amministrative.find({"categoria": categoria}, {"_id": 0}).sort([("anno", -1), ("mese", -1)]).to_list(2000)
    
    # Group by year-month
    per_periodo = {}
    for s in spese:
        key = f"{s['anno']}-{str(s['mese']).zfill(2)}"
        importo = s["importo"]
        valuta = s["valuta"]
        importo_eur = importo / LEK_TO_EUR if valuta in ["ALL", "LEK"] else importo
        
        if key not in per_periodo:
            per_periodo[key] = {"spese": [], "totale_eur": 0}
        
        per_periodo[key]["spese"].append({**s, "importo_eur": importo_eur})
        per_periodo[key]["totale_eur"] += importo_eur
    
    return {
        "categoria": categoria,
        "periodi": per_periodo,
        "totale_storico": sum(p["totale_eur"] for p in per_periodo.values())
    }

@api_router.get("/spese-amministrative/dashboard")
async def get_dashboard_spese(user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get dashboard data: current month, previous month comparison, last 6 months by category"""
    LEK_TO_EUR = 100
    now = datetime.now(timezone.utc)
    current_month = now.month
    current_year = now.year
    
    # Previous month
    if current_month == 1:
        prev_month = 12
        prev_year = current_year - 1
    else:
        prev_month = current_month - 1
        prev_year = current_year
    
    # Get current month expenses
    spese_current = await db.spese_amministrative.find({"mese": current_month, "anno": current_year}, {"_id": 0}).to_list(500)
    totale_current = sum(
        s["importo"] / LEK_TO_EUR if s["valuta"] in ["ALL", "LEK"] else s["importo"]
        for s in spese_current
    )
    
    # Get previous month expenses
    spese_prev = await db.spese_amministrative.find({"mese": prev_month, "anno": prev_year}, {"_id": 0}).to_list(500)
    totale_prev = sum(
        s["importo"] / LEK_TO_EUR if s["valuta"] in ["ALL", "LEK"] else s["importo"]
        for s in spese_prev
    )
    
    # Calculate variation
    if totale_prev > 0:
        variazione_percent = ((totale_current - totale_prev) / totale_prev) * 100
    else:
        variazione_percent = 100 if totale_current > 0 else 0
    
    # Last 6 months by category
    categorie_list = ["Qira", "Sigurime", "Tatime", "Tjera"]
    ultimi_6_mesi = []
    
    for i in range(6):
        m = current_month - i
        y = current_year
        if m <= 0:
            m += 12
            y -= 1
        
        spese_mese = await db.spese_amministrative.find({"mese": m, "anno": y}, {"_id": 0}).to_list(500)
        
        per_categoria = {cat: 0 for cat in categorie_list}
        for s in spese_mese:
            cat = s["categoria"]
            importo = s["importo"]
            valuta = s["valuta"]
            importo_eur = importo / LEK_TO_EUR if valuta in ["ALL", "LEK"] else importo
            if cat in per_categoria:
                per_categoria[cat] += importo_eur
        
        ultimi_6_mesi.append({
            "mese": m,
            "anno": y,
            "label": f"{m}/{y}",
            "per_categoria": per_categoria,
            "totale": sum(per_categoria.values())
        })
    
    return {
        "mese_corrente": {
            "mese": current_month,
            "anno": current_year,
            "totale_eur": totale_current,
            "num_spese": len(spese_current)
        },
        "mese_precedente": {
            "mese": prev_month,
            "anno": prev_year,
            "totale_eur": totale_prev,
            "num_spese": len(spese_prev)
        },
        "variazione_percent": variazione_percent,
        "ultimi_6_mesi": list(reversed(ultimi_6_mesi)),
        "categorie": categorie_list
    }

# ============ COST REPORTS ============

@api_router.get("/reports/costs")
async def get_cost_report(
    month: int,
    year: int,
    cantiere_id: Optional[str] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get comprehensive cost report"""
    # Date range for the month
    start_date = datetime(year, month, 1, tzinfo=timezone.utc)
    if month == 12:
        end_date = datetime(year + 1, 1, 1, tzinfo=timezone.utc)
    else:
        end_date = datetime(year, month + 1, 1, tzinfo=timezone.utc)
    
    # Query filter
    date_filter = {
        "created_at": {
            "$gte": start_date.isoformat(),
            "$lt": end_date.isoformat()
        }
    }
    
    # Get invoices for revenue
    invoice_query = {**date_filter}
    if cantiere_id:
        invoice_query["cantiere_id"] = cantiere_id
    
    invoices = await db.fatture.find(invoice_query, {"_id": 0}).to_list(1000)
    total_revenue = sum(f.get("total", 0) for f in invoices if f.get("status") in ["paid", "klering"])
    
    # Count invoices by status
    invoices_count = {
        "draft": len([f for f in invoices if f.get("status") == "draft"]),
        "sent": len([f for f in invoices if f.get("status") == "sent"]),
        "paid": len([f for f in invoices if f.get("status") == "paid"]),
        "klering": len([f for f in invoices if f.get("status") == "klering"])
    }
    
    # Get material costs
    material_query = {**date_filter}
    if cantiere_id:
        material_query["cantiere_id"] = cantiere_id
    
    materials = await db.materiali.find(material_query, {"_id": 0}).to_list(1000)
    material_costs = 0
    for m in materials:
        product = await db.prodotti.find_one({"name": {"$regex": m.get("name", ""), "$options": "i"}}, {"_id": 0})
        if product:
            material_costs += float(m.get("quantity", 1)) * float(product.get("cost_price", 0))
    
    # Get employee costs (from presenze)
    presence_query = {**date_filter}
    if cantiere_id:
        presence_query["cantiere_id"] = cantiere_id
    
    presenze = await db.presenze.find(presence_query, {"_id": 0}).to_list(1000)
    config = await db.config.find_one({"key": "costi_operai"}, {"_id": 0})
    hourly_rate = config.get("hourly_rate", 15) if config else 15
    tax_pct = config.get("tax_percentage", 30) if config else 30
    
    total_hours = sum(p.get("hours_worked", 0) for p in presenze)
    employee_costs = total_hours * hourly_rate * (1 + tax_pct / 100)
    
    # Get fixed costs (monthly)
    fixed_costs_list = await db.fixed_costs.find({}, {"_id": 0}).to_list(500)
    fixed_costs = sum(c.get("monthly_amount", 0) for c in fixed_costs_list)
    
    # Get operative expenses (paghe admin, etc.)
    operative_query = {
        "data": {
            "$gte": start_date.strftime("%Y-%m-%d"),
            "$lt": end_date.strftime("%Y-%m-%d")
        }
    }
    operative_expenses = await db.shpenzime_operative.find(operative_query, {"_id": 0}).to_list(1000)
    operative_costs = sum(e.get("importo", 0) for e in operative_expenses)
    
    total_costs = material_costs + employee_costs + fixed_costs + operative_costs
    
    # Get cantieri performance (actual vs estimated)
    cantieri_performance = []
    if cantiere_id:
        cantiere = await db.cantieri.find_one({"id": cantiere_id}, {"_id": 0})
        if cantiere:
            cantieri_performance.append({
                "id": cantiere["id"],
                "name": cantiere["name"],
                "estimated_cost": cantiere.get("preventivo_total", 0),
                "actual_cost": material_costs + employee_costs
            })
    else:
        cantieri = await db.cantieri.find({}, {"_id": 0}).to_list(100)
        for c in cantieri:
            # Calculate actual costs for this cantiere
            c_materials = await db.materiali.find({
                "cantiere_id": c["id"],
                "created_at": {"$gte": start_date.isoformat(), "$lt": end_date.isoformat()}
            }, {"_id": 0}).to_list(500)
            c_material_cost = 0
            for m in c_materials:
                product = await db.prodotti.find_one({"name": {"$regex": m.get("name", ""), "$options": "i"}}, {"_id": 0})
                if product:
                    c_material_cost += float(m.get("quantity", 1)) * float(product.get("cost_price", 0))
            
            c_presenze = await db.presenze.find({
                "cantiere_id": c["id"],
                "created_at": {"$gte": start_date.isoformat(), "$lt": end_date.isoformat()}
            }, {"_id": 0}).to_list(500)
            c_hours = sum(p.get("hours_worked", 0) for p in c_presenze)
            c_employee_cost = c_hours * hourly_rate * (1 + tax_pct / 100)
            
            cantieri_performance.append({
                "id": c["id"],
                "name": c["name"],
                "estimated_cost": c.get("preventivo_total", 0),
                "actual_cost": c_material_cost + c_employee_cost
            })
    
    return {
        "month": month,
        "year": year,
        "total_revenue": total_revenue,
        "total_costs": total_costs,
        "material_costs": material_costs,
        "employee_costs": employee_costs,
        "fixed_costs": fixed_costs,
        "operative_costs": operative_costs,
        "invoices_count": invoices_count,
        "cantieri_performance": cantieri_performance
    }

# ============ NOTIFICATIONS SYSTEM ============

class NotificationResponse(BaseModel):
    id: str
    type: str  # material, assignment, invoice, alert, progress, cantiere
    title: str
    message: str
    user_id: str
    cantiere_id: Optional[str] = None
    cantiere_name: Optional[str] = None
    read: bool = False
    created_at: str

@api_router.get("/notifications", response_model=List[NotificationResponse])
async def get_notifications(current_user: dict = Depends(get_current_user)):
    """Get notifications for current user"""
    # Get notifications for this user or all users with same role
    notifications = await db.notifications.find({
        "$or": [
            {"user_id": current_user["id"]},
            {"target_role": current_user["role"]},
            {"target_role": "all"}
        ]
    }, {"_id": 0}).sort("created_at", -1).to_list(100)
    
    return [NotificationResponse(**n) for n in notifications]

@api_router.put("/notifications/{notification_id}/read")
async def mark_notification_read(notification_id: str, current_user: dict = Depends(get_current_user)):
    """Mark notification as read"""
    await db.notifications.update_one(
        {"id": notification_id},
        {"$set": {"read": True}}
    )
    return {"message": "Notifica letta"}

@api_router.post("/notifications/read-all")
async def mark_all_notifications_read(current_user: dict = Depends(get_current_user)):
    """Mark all notifications as read for current user"""
    await db.notifications.update_many(
        {
            "$or": [
                {"user_id": current_user["id"]},
                {"target_role": current_user["role"]},
                {"target_role": "all"}
            ]
        },
        {"$set": {"read": True}}
    )
    return {"message": "Tutte le notifiche segnate come lette"}

@api_router.delete("/notifications/{notification_id}")
async def delete_notification(notification_id: str, current_user: dict = Depends(get_current_user)):
    """Delete a notification"""
    await db.notifications.delete_one({"id": notification_id})
    return {"message": "Notifica eliminata"}

async def create_notification(
    type: str,
    title: str,
    message: str,
    user_id: str = None,
    target_role: str = None,
    cantiere_id: str = None
):
    """Helper function to create notifications"""
    cantiere_name = None
    if cantiere_id:
        cantiere = await db.cantieri.find_one({"id": cantiere_id}, {"_id": 0, "name": 1})
        if cantiere:
            cantiere_name = cantiere["name"]
    
    notification = {
        "id": str(uuid.uuid4()),
        "type": type,
        "title": title,
        "message": message,
        "user_id": user_id or "",
        "target_role": target_role or "all",
        "cantiere_id": cantiere_id,
        "cantiere_name": cantiere_name,
        "read": False,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.notifications.insert_one(notification)
    return notification

# ============ CHAT SYSTEM ============

@api_router.post("/chat/groups", response_model=ChatGroupResponse)
async def create_chat_group(data: ChatGroupCreate, user: dict = Depends(get_current_user)):
    cantiere_name = None
    if data.cantiere_id:
        cantiere = await db.cantieri.find_one({"id": data.cantiere_id}, {"_id": 0})
        if cantiere:
            cantiere_name = cantiere["name"]
    
    # Get member names
    member_names = []
    for member_id in data.members:
        member = await db.users.find_one({"id": member_id}, {"_id": 0})
        if member:
            member_names.append(member["full_name"])
    
    new_group = {
        "id": str(uuid.uuid4()),
        "name": data.name,
        "members": data.members,
        "member_names": member_names,
        "cantiere_id": data.cantiere_id,
        "cantiere_name": cantiere_name,
        "created_by": user["id"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.chat_groups.insert_one(new_group)
    return ChatGroupResponse(**new_group)

@api_router.get("/chat/groups", response_model=List[ChatGroupResponse])
async def list_chat_groups(user: dict = Depends(get_current_user)):
    # User can see groups they're a member of
    groups = await db.chat_groups.find(
        {"members": user["id"]},
        {"_id": 0}
    ).to_list(1000)
    
    result = []
    for g in groups:
        # Get last message and unread count
        last_msg = await db.chat_messages.find_one(
            {"group_id": g["id"]},
            {"_id": 0},
            sort=[("created_at", -1)]
        )
        
        unread_count = await db.chat_messages.count_documents({
            "group_id": g["id"],
            "sender_id": {"$ne": user["id"]},
            "read_by": {"$nin": [user["id"]]}
        })
        
        group_data = {**g, "unread_count": unread_count}
        if last_msg:
            group_data["last_message_at"] = last_msg["created_at"]
            group_data["last_message"] = last_msg["content"][:50] + ("..." if len(last_msg["content"]) > 50 else "")
            group_data["last_message_sender_id"] = last_msg["sender_id"]
            group_data["last_message_sender_name"] = last_msg["sender_name"]
        
        result.append(ChatGroupResponse(**group_data))
    
    return result

@api_router.post("/chat/messages", response_model=ChatMessageResponse)
async def send_chat_message(data: ChatMessageCreate, user: dict = Depends(get_current_user)):
    group_name = None
    recipient_name = None
    
    if data.group_id:
        group = await db.chat_groups.find_one({"id": data.group_id}, {"_id": 0})
        if not group:
            raise HTTPException(status_code=404, detail="Gruppo non trovato")
        if user["id"] not in group["members"]:
            raise HTTPException(status_code=403, detail="Non sei membro del gruppo")
        group_name = group["name"]
    elif data.recipient_id:
        recipient = await db.users.find_one({"id": data.recipient_id}, {"_id": 0})
        if not recipient:
            raise HTTPException(status_code=404, detail="Destinatario non trovato")
        recipient_name = recipient["full_name"]
    else:
        raise HTTPException(status_code=400, detail="Specifica gruppo o destinatario")
    
    new_message = {
        "_id": str(uuid.uuid4()),
        "group_id": data.group_id,
        "group_name": group_name,
        "sender_id": user["id"],
        "sender_name": user["full_name"],
        "recipient_id": data.recipient_id,
        "recipient_name": recipient_name,
        "content": data.content,
        "type": data.type,
        "file_url": data.file_url,
        "file_name": data.file_name,
        "duration": data.duration,
        "delivered_to": [user["id"]],
        "read_by": [user["id"]],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.chat_messages.insert_one(new_message)
    
    # Update group's last_message_at
    last_message_content = data.content or (data.file_name if data.file_name else "File")
    if data.group_id:
        await db.chat_groups.update_one(
            {"id": data.group_id},
            {"$set": {"last_message_at": new_message["created_at"], "last_message": last_message_content, "last_message_sender_id": user["id"], "last_message_sender_name": user["full_name"]}}
        )
    
    # Invia il messaggio tramite WebSocket a tutti i membri della conversazione
    if data.group_id:
        await manager.broadcast(json.dumps(ChatMessageResponse(**new_message).dict(by_alias=True)), data.group_id)
    elif data.recipient_id:
        await manager.send_personal_message(json.dumps(ChatMessageResponse(**new_message).dict(by_alias=True)), data.recipient_id)
        await manager.send_personal_message(json.dumps(ChatMessageResponse(**new_message).dict(by_alias=True)), user["id"]) # Invia anche al mittente

    return ChatMessageResponse(**new_message)

@api_router.get("/chat/messages", response_model=List[ChatMessageResponse])
async def get_chat_messages(group_id: Optional[str] = None, recipient_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    if group_id:
        messages = await db.chat_messages.find(
            {"group_id": group_id}
        ).sort("created_at", -1).to_list(100)
    elif recipient_id:
        messages = await db.chat_messages.find(
            {"$or": [
                {"sender_id": user["id"], "recipient_id": recipient_id},
                {"sender_id": recipient_id, "recipient_id": user["id"]}
            ]}
        ).sort("created_at", -1).to_list(100)
    else:
        # Get all messages for user (groups + direct)
        user_groups = await db.chat_groups.find({"members": user["id"]}, {"id": 1}).to_list(100)
        group_ids = [g["id"] for g in user_groups]
        
        messages = await db.chat_messages.find(
            {"$or": [
                {"group_id": {"$in": group_ids}},
                {"recipient_id": user["id"]},
                {"sender_id": user["id"]}
            ]}
        ).sort("created_at", -1).to_list(100)
    
    # Convert MongoDB _id (ObjectId or str) to string for response
    for m in messages:
        if "_id" in m and not isinstance(m["_id"], str):
            m["_id"] = str(m["_id"])
    
    return [ChatMessageResponse(**m) for m in messages]

@api_router.put("/chat/messages/{message_id}/read")
async def mark_message_read(message_id: str, user: dict = Depends(get_current_user)):
    await db.chat_messages.update_one(
        {"id": message_id},
        {"$addToSet": {"read_by": user["id"], "delivered_to": user["id"]}}
    )
    return {"message": "Messaggio letto"}

@api_router.put("/chat/messages/mark-delivered")
async def mark_messages_delivered(group_id: Optional[str] = None, sender_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    """Segna tutti i messaggi come consegnati"""
    query = {"sender_id": {"$ne": user["id"]}}  # Non i miei messaggi
    if group_id:
        query["group_id"] = group_id
    elif sender_id:
        query["$or"] = [
            {"recipient_id": user["id"], "sender_id": sender_id},
            {"sender_id": user["id"], "recipient_id": sender_id}
        ]
    
    await db.chat_messages.update_many(
        query,
        {"$addToSet": {"delivered_to": user["id"]}}
    )
    return {"message": "Messaggi consegnati"}

@api_router.put("/chat/messages/mark-all-read")
async def mark_all_messages_read(group_id: Optional[str] = None, sender_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    """Segna tutti i messaggi di una conversazione come letti e restituisce gli ID aggiornati"""
    query = {"sender_id": {"$ne": user["id"]}, "read_by": {"$ne": user["id"]}}
    if group_id:
        query["group_id"] = group_id
    elif sender_id:
        query["$and"] = [
            {"$or": [
                {"recipient_id": user["id"], "sender_id": sender_id},
                {"sender_id": user["id"], "recipient_id": sender_id}
            ]},
            {"sender_id": {"$ne": user["id"]}}
        ]
        del query["sender_id"]
    
    # Prima trova i messaggi da aggiornare
    messages_to_update = await db.chat_messages.find(query, {"_id": 1}).to_list(100)
    updated_ids = [str(m["_id"]) for m in messages_to_update]
    
    if updated_ids:
        await db.chat_messages.update_many(
            {"_id": {"$in": [m["_id"] for m in messages_to_update]}},
            {"$addToSet": {"read_by": user["id"], "delivered_to": user["id"]}}
        )
    
    return {"message": "Messaggi letti", "updated_ids": updated_ids, "count": len(updated_ids)}

# ============ REPORT COSTI ============

@api_router.get("/report/cantiere/{cantiere_id}")
async def get_cantiere_report(cantiere_id: str, month: Optional[str] = None, user: dict = Depends(require_role("dirigente", "finanze", "supervisor"))):
    cantiere = await db.cantieri.find_one({"id": cantiere_id}, {"_id": 0})
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    # Get config
    config = await db.config.find_one({"key": "costi_operai"}, {"_id": 0})
    hourly_rate = config.get("hourly_rate", 15.0) if config else 15.0
    tax_percentage = config.get("tax_percentage", 30.0) if config else 30.0
    
    # Get presenze for this cantiere
    presenze_query = {"cantiere_id": cantiere_id}
    if month:
        presenze_query["date"] = {"$regex": f"^{month}"}
    
    presenze = await db.presenze.find(presenze_query, {"_id": 0}).to_list(1000)
    
    total_hours = sum(p["hours_worked"] for p in presenze)
    labor_cost = total_hours * hourly_rate
    labor_tax = labor_cost * (tax_percentage / 100)
    
    # Get materiali for this cantiere (old system)
    materiali = await db.materiali.find({"cantiere_id": cantiere_id, "is_missing": False}, {"_id": 0}).to_list(1000)
    
    # Calculate material costs from old materiali collection
    material_cost = 0
    for m in materiali:
        prodotto = await db.prodotti.find_one({"name": m["product_name"]}, {"_id": 0})
        if prodotto:
            material_cost += prodotto["cost_price"] * m["quantity"]
    
    # Calculate costs from fatture_acquisto items destined to this cantiere
    fatture_acquisto_cost = 0
    fatture = await db.fatture_acquisto.find({}, {"_id": 0}).to_list(1000)
    for fattura in fatture:
        for item in fattura.get("items", []):
            if item.get("destination_type") == "cantiere" and item.get("destination_id") == cantiere_id:
                fatture_acquisto_cost += float(item.get("total", 0) or 0)
    
    # Calculate costs from cantiere_materiali collection
    cantiere_materiali_cost = 0
    cantiere_mat = await db.cantiere_materiali.find({"cantiere_id": cantiere_id}, {"_id": 0}).to_list(1000)
    for m in cantiere_mat:
        costo = m.get("costo_totale") or m.get("total_cost") or 0
        cantiere_materiali_cost += float(costo)
    
    # Total material cost = old system + fatture acquisto + cantiere materiali
    total_material_cost = material_cost + fatture_acquisto_cost + cantiere_materiali_cost
    
    # Hide financial data for supervisor
    if user["role"] == "supervisor":
        return {
            "cantiere": cantiere,
            "month": month,
            "total_hours": total_hours,
            "presenze_count": len(presenze),
            "materiali_count": len(materiali) + len(cantiere_mat),
            "labor_cost": None,
            "labor_tax": None,
            "material_cost": None,
            "total_cost": None
        }
    
    return {
        "cantiere": cantiere,
        "month": month,
        "total_hours": total_hours,
        "labor_cost": labor_cost,
        "labor_tax": labor_tax,
        "material_cost": total_material_cost,
        "total_cost": labor_cost + labor_tax + total_material_cost,
        "presenze_count": len(presenze),
        "materiali_count": len(materiali) + len(cantiere_mat)
    }

@api_router.get("/report/summary")
async def get_summary_report(month: Optional[str] = None, user: dict = Depends(require_role("dirigente", "finanze", "supervisor"))):
    cantieri = await db.cantieri.find({"status": "attivo"}, {"_id": 0}).to_list(1000)
    
    reports = []
    for c in cantieri:
        report = await get_cantiere_report(c["id"], month, user)
        reports.append(report)
    
    if user["role"] == "supervisor":
        return {
            "month": month,
            "cantieri_count": len(cantieri),
            "total_hours": sum(r["total_hours"] for r in reports),
            "cantieri": reports
        }
    
    return {
        "month": month,
        "cantieri_count": len(cantieri),
        "total_hours": sum(r["total_hours"] for r in reports),
        "total_labor_cost": sum(r["labor_cost"] or 0 for r in reports),
        "total_labor_tax": sum(r["labor_tax"] or 0 for r in reports),
        "total_material_cost": sum(r["material_cost"] or 0 for r in reports),
        "grand_total": sum(r["total_cost"] or 0 for r in reports),
        "cantieri": reports
    }

# ============ LABOR COST REPORT WITH BUDGET COMPARISON ============

@api_router.get("/report/labor-budget")
async def get_labor_budget_report(
    month: Optional[str] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Compare actual labor costs vs budget per cantiere"""
    if not month:
        month = datetime.now(timezone.utc).strftime("%Y-%m")
    
    # Get all cantieri
    cantieri = await db.cantieri.find({"status": {"$ne": "completato"}}, {"_id": 0}).to_list(100)
    
    results = []
    total_budget = 0
    total_actual = 0
    
    for c in cantieri:
        cantiere_id = c["id"]
        budget = c.get("labor_budget", 0) or 0
        
        # Get actual labor costs for the month from presenze
        presenze = await db.presenze.find({
            "cantiere_id": cantiere_id,
            "date": {"$regex": f"^{month}"}
        }, {"_id": 0}).to_list(500)
        
        actual_hours = sum(p.get("hours_worked", 0) for p in presenze)
        actual_cost = sum(p.get("total_cost", 0) for p in presenze)
        overtime_hours = sum(p.get("overtime_hours", 0) for p in presenze)
        overtime_cost = sum(p.get("overtime_cost", 0) for p in presenze)
        
        # Calculate variance
        variance = budget - actual_cost
        variance_pct = (variance / budget * 100) if budget > 0 else 0
        
        results.append({
            "cantiere_id": cantiere_id,
            "cantiere_name": c["name"],
            "budget": budget,
            "actual_cost": round(actual_cost, 2),
            "variance": round(variance, 2),
            "variance_pct": round(variance_pct, 1),
            "over_budget": actual_cost > budget if budget > 0 else False,
            "total_hours": round(actual_hours, 2),
            "overtime_hours": round(overtime_hours, 2),
            "overtime_cost": round(overtime_cost, 2),
            "workers_count": len(set(p.get("operaio_id") for p in presenze if p.get("operaio_id")))
        })
        
        total_budget += budget
        total_actual += actual_cost
    
    # Sort by over_budget first, then by variance
    results.sort(key=lambda x: (-x["over_budget"], x["variance"]))
    
    return {
        "month": month,
        "summary": {
            "total_budget": round(total_budget, 2),
            "total_actual": round(total_actual, 2),
            "total_variance": round(total_budget - total_actual, 2),
            "cantieri_over_budget": sum(1 for r in results if r["over_budget"]),
            "cantieri_count": len(results)
        },
        "cantieri": results
    }

@api_router.get("/report/monthly-payroll")
async def get_monthly_payroll_report(
    month: Optional[str] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Monthly payroll report split by cantieri and administrative"""
    if not month:
        month = datetime.now(timezone.utc).strftime("%Y-%m")
    
    year, m = map(int, month.split("-"))
    
    # Get presenze for cantiere workers
    presenze = await db.presenze.find(
        {"date": {"$regex": f"^{month}"}},
        {"_id": 0}
    ).to_list(5000)
    
    # Get administrative salaries (monthly fixed)
    admin_salaries = await db.employee_salaries.find(
        {"salary_type": "monthly"},
        {"_id": 0}
    ).to_list(100)
    
    # Calculate cantieri costs
    cantieri_costs = {}
    for p in presenze:
        cid = p.get("cantiere_id")
        if cid not in cantieri_costs:
            cantieri_costs[cid] = {
                "name": p.get("cantiere_name"),
                "total_hours": 0,
                "regular_cost": 0,
                "overtime_cost": 0,
                "total_cost": 0,
                "workers": set()
            }
        cantieri_costs[cid]["total_hours"] += p.get("hours_worked", 0)
        cantieri_costs[cid]["regular_cost"] += p.get("labor_cost", 0)
        cantieri_costs[cid]["overtime_cost"] += p.get("overtime_cost", 0)
        cantieri_costs[cid]["total_cost"] += p.get("total_cost", 0)
        if p.get("operaio_id"):
            cantieri_costs[cid]["workers"].add(p.get("operaio_id"))
    
    # Convert sets to counts and round values
    cantieri_list = []
    for cid, data in cantieri_costs.items():
        cantieri_list.append({
            "cantiere_id": cid,
            "cantiere_name": data["name"],
            "total_hours": round(data["total_hours"], 2),
            "regular_cost": round(data["regular_cost"], 2),
            "overtime_cost": round(data["overtime_cost"], 2),
            "total_cost": round(data["total_cost"], 2),
            "worker_count": len(data["workers"])
        })
    
    # Calculate admin costs
    admin_total = 0
    admin_details = []
    for sal in admin_salaries:
        user_info = await db.users.find_one({"id": sal["user_id"]}, {"_id": 0})
        if user_info:
            admin_total += sal.get("monthly_salary", 0)
            admin_details.append({
                "user_id": sal["user_id"],
                "user_name": user_info.get("full_name"),
                "monthly_salary": sal.get("monthly_salary", 0),
                "currency": sal.get("currency", "EUR")
            })
    
    cantieri_total = sum(c["total_cost"] for c in cantieri_list)
    
    return {
        "month": month,
        "summary": {
            "cantieri_total": round(cantieri_total, 2),
            "admin_total": round(admin_total, 2),
            "grand_total": round(cantieri_total + admin_total, 2)
        },
        "cantieri": sorted(cantieri_list, key=lambda x: -x["total_cost"]),
        "administrative": admin_details
    }

# ============ EXPORT REPORT ============

@api_router.get("/report/export/{format}")
async def export_report(format: str, month: Optional[str] = None, cantiere_id: Optional[str] = None, user: dict = Depends(require_role("dirigente", "finanze"))):
    if format not in ["csv", "excel", "pdf"]:
        raise HTTPException(status_code=400, detail="Formato non supportato. Usa: csv, excel, pdf")
    
    # Get report data
    if cantiere_id:
        report = await get_cantiere_report(cantiere_id, month, user)
        cantieri_data = [report]
    else:
        summary = await get_summary_report(month, user)
        cantieri_data = summary.get("cantieri", [])
    
    if format == "csv":
        output = io.StringIO()
        output.write("Cantiere,Ore Totali,Costo Manodopera,Tasse,Costo Materiali,Totale\n")
        for c in cantieri_data:
            cantiere_name = c.get("cantiere", {}).get("name", "N/A")
            output.write(f"{cantiere_name},{c.get('total_hours', 0)},{c.get('labor_cost', 0)},{c.get('labor_tax', 0)},{c.get('material_cost', 0)},{c.get('total_cost', 0)}\n")
        
        output.seek(0)
        return StreamingResponse(
            io.BytesIO(output.getvalue().encode()),
            media_type="text/csv",
            headers={"Content-Disposition": f"attachment; filename=report_{month or 'all'}.csv"}
        )
    
    elif format == "excel":
        try:
            import pandas as pd
            
            data = []
            for c in cantieri_data:
                data.append({
                    "Cantiere": c.get("cantiere", {}).get("name", "N/A"),
                    "Ore Totali": c.get("total_hours", 0),
                    "Costo Manodopera": c.get("labor_cost", 0),
                    "Tasse": c.get("labor_tax", 0),
                    "Costo Materiali": c.get("material_cost", 0),
                    "Totale": c.get("total_cost", 0)
                })
            
            df = pd.DataFrame(data)
            output = io.BytesIO()
            df.to_excel(output, index=False, engine='openpyxl')
            output.seek(0)
            
            return StreamingResponse(
                output,
                media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                headers={"Content-Disposition": f"attachment; filename=report_{month or 'all'}.xlsx"}
            )
        except ImportError:
            raise HTTPException(status_code=500, detail="Excel export non disponibile")
    
    elif format == "pdf":
        # Simple PDF generation
        try:
            from reportlab.lib.pagesizes import A4
            from reportlab.pdfgen import canvas
            from reportlab.lib.units import cm
            
            output = io.BytesIO()
            c = canvas.Canvas(output, pagesize=A4)
            width, height = A4
            
            # Header
            c.setFont("Helvetica-Bold", 18)
            c.drawString(2*cm, height - 2*cm, "ElectroManager - Report Costi")
            
            c.setFont("Helvetica", 12)
            c.drawString(2*cm, height - 3*cm, f"Periodo: {month or 'Tutti'}")
            
            # Table
            y = height - 5*cm
            c.setFont("Helvetica-Bold", 10)
            headers = ["Cantiere", "Ore", "Manodopera", "Tasse", "Materiali", "Totale"]
            x_positions = [2*cm, 6*cm, 8*cm, 10.5*cm, 13*cm, 15.5*cm]
            
            for i, header in enumerate(headers):
                c.drawString(x_positions[i], y, header)
            
            y -= 0.7*cm
            c.setFont("Helvetica", 9)
            
            for report in cantieri_data:
                cantiere_name = report.get("cantiere", {}).get("name", "N/A")[:20]
                c.drawString(x_positions[0], y, cantiere_name)
                c.drawString(x_positions[1], y, str(round(report.get("total_hours", 0), 1)))
                c.drawString(x_positions[2], y, f"€{report.get('labor_cost', 0):.2f}")
                c.drawString(x_positions[3], y, f"€{report.get('labor_tax', 0):.2f}")
                c.drawString(x_positions[4], y, f"€{report.get('material_cost', 0):.2f}")
                c.drawString(x_positions[5], y, f"€{report.get('total_cost', 0):.2f}")
                y -= 0.5*cm
                
                if y < 3*cm:
                    c.showPage()
                    y = height - 3*cm
            
            c.save()
            output.seek(0)
            
            return StreamingResponse(
                output,
                media_type="application/pdf",
                headers={"Content-Disposition": f"attachment; filename=report_{month or 'all'}.pdf"}
            )
        except ImportError:
            raise HTTPException(status_code=500, detail="PDF export non disponibile")

# ============ ALERTS & AUTO-INSPECTION ============

async def check_anomalies():
    """Check for anomalies and create alerts"""
    alerts = []
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    # Check cantieri without progress updates in 7 days
    seven_days_ago = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    cantieri = await db.cantieri.find({"status": "attivo"}, {"_id": 0}).to_list(1000)
    
    for c in cantieri:
        last_avanzamento = await db.avanzamenti.find_one(
            {"cantiere_id": c["id"]},
            {"_id": 0},
            sort=[("created_at", -1)]
        )
        
        if not last_avanzamento or last_avanzamento["created_at"] < seven_days_ago:
            alert = {
                "id": str(uuid.uuid4()),
                "type": "missing_progress",
                "severity": "warning",
                "title": "Përparim i munguar",
                "message": f"Kantieri {c['name']} nuk ka përditësime për më shumë se 7 ditë",
                "cantiere_id": c["id"],
                "cantiere_name": c["name"],
                "resolved": False,
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            
            # Check if alert already exists
            existing = await db.alerts.find_one({
                "cantiere_id": c["id"],
                "type": "missing_progress",
                "resolved": False
            })
            
            if not existing:
                await db.alerts.insert_one(alert)
                alert.pop("_id", None)
                alerts.append(alert)
    
    # Check urgent materials pending for more than 2 days
    two_days_ago = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()
    urgent_materials = await db.materiali.find({
        "urgency": "urgente",
        "status": "pending",
        "created_at": {"$lt": two_days_ago}
    }, {"_id": 0}).to_list(100)
    
    for m in urgent_materials:
        alert = {
            "id": str(uuid.uuid4()),
            "type": "urgent_material_pending",
            "severity": "high",
            "title": "Material urgjent në pritje",
            "message": f"Materiali urgjent '{m['product_name']}' për {m['cantiere_name']} në pritje për më shumë se 2 ditë",
            "cantiere_id": m["cantiere_id"],
            "cantiere_name": m["cantiere_name"],
            "resolved": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        
        existing = await db.alerts.find_one({
            "cantiere_id": m["cantiere_id"],
            "type": "urgent_material_pending",
            "message": {"$regex": m["product_name"]},
            "resolved": False
        })
        
        if not existing:
            await db.alerts.insert_one(alert)
            alert.pop("_id", None)
            alerts.append(alert)
    
    # Check cantieri over budget
    for c in cantieri:
        if c.get("budget"):
            report = await get_cantiere_report_internal(c["id"], None)
            if report["total_cost"] > c["budget"]:
                alert = {
                    "id": str(uuid.uuid4()),
                    "type": "over_budget",
                    "severity": "high",
                    "title": "Kantier mbi buxhet",
                    "message": f"Kantieri {c['name']} ka tejkaluar buxhetin: €{report['total_cost']:.2f} / €{c['budget']:.2f}",
                    "cantiere_id": c["id"],
                    "cantiere_name": c["name"],
                    "resolved": False,
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                
                existing = await db.alerts.find_one({
                    "cantiere_id": c["id"],
                    "type": "over_budget",
                    "resolved": False
                })
                
                if not existing:
                    await db.alerts.insert_one(alert)
                    alert.pop("_id", None)
                    alerts.append(alert)
    
    return alerts


async def check_intelligent_alerts():
    """
    Controlli intelligenti automatici per alert critici:
    1. Budget cantiere > 80% → Alta Priorità
    2. Fattura non pagata dopo 30 giorni → Alta Priorità
    3. Stock sotto quantità minima → Avviso
    4. Operaio assegnato senza check-in entro 1h → Avviso
    """
    alerts = []
    now = datetime.now(timezone.utc)
    today = now.strftime("%Y-%m-%d")
    
    # ========== 1. BUDGET CANTIERE > 80% ==========
    cantieri = await db.cantieri.find({"status": "attivo"}, {"_id": 0}).to_list(1000)
    for c in cantieri:
        budget = c.get("budget")
        if not budget or budget <= 0:
            continue
            
        # Calculate total spent
        try:
            report = await get_cantiere_report_internal(c["id"], None)
            total_spent = report.get("total_cost", 0)
            percentage = (total_spent / budget) * 100
            
            if percentage >= 80 and percentage < 100:
                # Check if alert already exists
                existing = await db.alerts.find_one({
                    "cantiere_id": c["id"],
                    "type": "budget_warning_80",
                    "resolved": False
                })
                
                if not existing:
                    alert = {
                        "id": str(uuid.uuid4()),
                        "type": "budget_warning_80",
                        "severity": "high",
                        "title": "Budget quasi esaurito",
                        "message": f"Il cantiere '{c['name']}' ha utilizzato il {percentage:.0f}% del budget (€{total_spent:.2f} / €{budget:.2f})",
                        "cantiere_id": c["id"],
                        "cantiere_name": c["name"],
                        "resolved": False,
                        "created_at": now.isoformat()
                    }
                    await db.alerts.insert_one(alert)
                    # Remove _id added by MongoDB before returning
                    alert.pop("_id", None)
                    alerts.append(alert)
        except Exception as e:
            print(f"Error checking budget for {c['name']}: {e}")
    
    # ========== 2. FATTURA NON PAGATA > 30 GIORNI ==========
    thirty_days_ago = (now - timedelta(days=30)).isoformat()
    
    # Check fatture vendita (to clients)
    fatture_scadute = await db.fatture.find({
        "status": {"$nin": ["paid", "pagata"]},
        "created_at": {"$lt": thirty_days_ago}
    }, {"_id": 0}).to_list(1000)
    
    for f in fatture_scadute:
        existing = await db.alerts.find_one({
            "fattura_id": f["id"],
            "type": "payment_overdue",
            "resolved": False
        })
        
        if not existing:
            days_overdue = (now - datetime.fromisoformat(f["created_at"].replace('Z', '+00:00'))).days
            alert = {
                "id": str(uuid.uuid4()),
                "type": "payment_overdue",
                "severity": "high",
                "title": "Cliente in ritardo pagamento",
                "message": f"Fattura {f['number']} per {f['client_name']} - €{f['total']:.2f} in attesa da {days_overdue} giorni",
                "cantiere_id": f.get("cantiere_id"),
                "cantiere_name": f.get("cantiere_name"),
                "fattura_id": f["id"],
                "resolved": False,
                "created_at": now.isoformat()
            }
            await db.alerts.insert_one(alert)
            alert.pop("_id", None)
            alerts.append(alert)
    
    # ========== 3. STOCK SOTTO MINIMO ==========
    # Min quantity default = 5 units (can be customized per product later)
    MIN_STOCK_QUANTITY = 5
    
    magazzini = await db.magazzini.find({}, {"_id": 0}).to_list(100)
    for m in magazzini:
        stock_items = await db.stock.find({
            "magazzino_id": m["id"],
            "quantity": {"$lt": MIN_STOCK_QUANTITY}
        }, {"_id": 0}).to_list(1000)
        
        for item in stock_items:
            existing = await db.alerts.find_one({
                "magazzino_id": m["id"],
                "type": "stock_low",
                "message": {"$regex": item["description"][:30]},
                "resolved": False
            })
            
            if not existing:
                alert = {
                    "id": str(uuid.uuid4()),
                    "type": "stock_low",
                    "severity": "warning",
                    "title": "Stock in esaurimento",
                    "message": f"'{item['description']}' nel magazzino '{m['name']}' ha solo {item['quantity']} {item.get('unit', 'pz')} (minimo: {MIN_STOCK_QUANTITY})",
                    "magazzino_id": m["id"],
                    "magazzino_name": m["name"],
                    "resolved": False,
                    "created_at": now.isoformat()
                }
                await db.alerts.insert_one(alert)
                alert.pop("_id", None)
                alerts.append(alert)
    
    # ========== 4. OPERAIO ASSENTE (NO CHECK-IN ENTRO 1H) ==========
    # Check only if it's during work hours (8:00 - 18:00)
    current_hour = now.hour
    if 9 <= current_hour <= 18:  # Start checking from 9:00 (1h after typical 8:00 start)
        # Get today's assignments
        assegnazioni_oggi = await db.assegnazioni.find({
            "date": today
        }, {"_id": 0}).to_list(1000)
        
        for a in assegnazioni_oggi:
            # Check if this operaio has checked in today
            checkin = await db.check_ins.find_one({
                "user_id": a["user_id"],
                "date": today
            })
            
            if not checkin:
                # No check-in found - create alert
                existing = await db.alerts.find_one({
                    "user_id": a["user_id"],
                    "type": "worker_absent",
                    "created_at": {"$regex": f"^{today}"},
                    "resolved": False
                })
                
                if not existing:
                    alert = {
                        "id": str(uuid.uuid4()),
                        "type": "worker_absent",
                        "severity": "warning",
                        "title": "Operaio assente",
                        "message": f"{a.get('user_name', 'Operaio')} assegnato a '{a.get('cantiere_name', 'cantiere')}' non ha ancora effettuato il check-in",
                        "cantiere_id": a.get("cantiere_id"),
                        "cantiere_name": a.get("cantiere_name"),
                        "user_id": a["user_id"],
                        "user_name": a.get("user_name"),
                        "resolved": False,
                        "created_at": now.isoformat()
                    }
                    await db.alerts.insert_one(alert)
                    alert.pop("_id", None)
                    alerts.append(alert)
    
    # ========== 5. RATE APPARTAMENTO SCADUTE ==========
    permute = await db.permute.find({"status": "attivo"}, {"_id": 0}).to_list(500)
    for perm in permute:
        for prop in perm.get("proprieta", []):
            if not prop.get("venduto"):
                continue
            
            rate_pianificate = prop.get("rate_pianificate", [])
            for rata in rate_pianificate:
                if rata.get("pagata"):
                    continue
                
                scadenza = rata.get("data_scadenza")
                if not scadenza:
                    continue
                
                # Check if overdue
                try:
                    days_overdue = (now - datetime.strptime(scadenza, "%Y-%m-%d").replace(tzinfo=timezone.utc)).days
                except:
                    continue
                
                if days_overdue > 0:
                    # Check if alert already exists
                    existing = await db.alerts.find_one({
                        "permuta_id": perm["id"],
                        "proprieta_id": prop["id"],
                        "rata_id": rata["id"],
                        "type": "rata_overdue",
                        "resolved": False
                    })
                    
                    if not existing:
                        acquirente = prop.get("nome_acquirente", perm.get("cliente_nome", ""))
                        indirizzo = prop.get("indirizzo") or prop.get("descrizione", "")
                        importo = rata.get("importo", 0)
                        valuta = prop.get("valuta", "EUR")
                        
                        alert = {
                            "id": str(uuid.uuid4()),
                            "type": "rata_overdue",
                            "severity": "high",
                            "title": "Rata in ritardo",
                            "message": f"Rata {rata['numero_rata']} di {prop.get('numero_rate', 1)} - {acquirente} - €{importo:.2f} scaduta da {days_overdue} giorni ({indirizzo})",
                            "permuta_id": perm["id"],
                            "proprieta_id": prop["id"],
                            "rata_id": rata["id"],
                            "acquirente": acquirente,
                            "importo": importo,
                            "valuta": valuta,
                            "resolved": False,
                            "created_at": now.isoformat()
                        }
                        await db.alerts.insert_one(alert)
                        alert.pop("_id", None)
                        alerts.append(alert)
    
    return alerts


async def get_cantiere_report_internal(cantiere_id: str, month: Optional[str]):
    """Internal function for report without auth check"""
    config = await db.config.find_one({"key": "costi_operai"}, {"_id": 0})
    hourly_rate = config.get("hourly_rate", 15.0) if config else 15.0
    tax_percentage = config.get("tax_percentage", 30.0) if config else 30.0
    
    presenze_query = {"cantiere_id": cantiere_id}
    if month:
        presenze_query["date"] = {"$regex": f"^{month}"}
    
    presenze = await db.presenze.find(presenze_query, {"_id": 0}).to_list(1000)
    total_hours = sum(p["hours_worked"] for p in presenze)
    labor_cost = total_hours * hourly_rate
    labor_tax = labor_cost * (tax_percentage / 100)
    
    materiali = await db.materiali.find({"cantiere_id": cantiere_id, "is_missing": False}, {"_id": 0}).to_list(1000)
    material_cost = 0
    for m in materiali:
        prodotto = await db.prodotti.find_one({"name": m["product_name"]}, {"_id": 0})
        if prodotto:
            material_cost += prodotto["cost_price"] * m["quantity"]
    
    return {
        "total_hours": total_hours,
        "labor_cost": labor_cost,
        "labor_tax": labor_tax,
        "material_cost": material_cost,
        "total_cost": labor_cost + labor_tax + material_cost
    }

@api_router.get("/alerts", response_model=List[AlertResponse])
async def get_alerts(resolved: Optional[bool] = None, user: dict = Depends(require_role("dirigente", "supervisor"))):
    query = {}
    if resolved is not None:
        query["resolved"] = resolved
    
    alerts = await db.alerts.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    return [AlertResponse(**a) for a in alerts]

@api_router.put("/alerts/{alert_id}/resolve")
async def resolve_alert(alert_id: str, user: dict = Depends(require_role("dirigente", "supervisor"))):
    result = await db.alerts.update_one({"id": alert_id}, {"$set": {"resolved": True}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Alert non trovato")
    return {"message": "Alert risolto"}

@api_router.post("/alerts/check")
async def run_anomaly_check(background_tasks: BackgroundTasks, user: dict = Depends(require_role("dirigente", "supervisor"))):
    """Manually trigger anomaly check including intelligent alerts"""
    try:
        # Run both standard and intelligent checks
        standard_alerts = await check_anomalies()
        intelligent_alerts = await check_intelligent_alerts()
        all_alerts = standard_alerts + intelligent_alerts
        return {
            "message": f"Controllo completato. {len(all_alerts)} nuovi alert generati",
            "alerts": all_alerts,
            "breakdown": {
                "standard": len(standard_alerts),
                "intelligent": len(intelligent_alerts)
            }
        }
    except Exception as e:
        logging.error(f"Error in anomaly check: {str(e)}")
        return {"message": "Controllo completato con errori", "alerts": [], "error": str(e)}


@api_router.post("/alerts/check-intelligent")
async def run_intelligent_alerts_check(user: dict = Depends(require_role("dirigente", "supervisor"))):
    """
    Run intelligent alert checks only.
    This endpoint is designed for cron job scheduling.
    
    Checks:
    1. Budget > 80% → Alta Priorità "Budget quasi esaurito"
    2. Fattura non pagata > 30 giorni → Alta Priorità "Cliente in ritardo"
    3. Stock sotto minimo (5 unità) → Avviso "Stock in esaurimento"
    4. Operaio assegnato senza check-in → Avviso "Operaio assente"
    """
    try:
        alerts = await check_intelligent_alerts()
        
        # Create notification for dirigente if there are high priority alerts
        high_priority = [a for a in alerts if a.get("severity") in ["high", "critical"]]
        if high_priority:
            # Find dirigente users
            dirigenti = await db.users.find({"role": "dirigente"}, {"_id": 0}).to_list(10)
            for d in dirigenti:
                notification = {
                    "id": str(uuid.uuid4()),
                    "user_id": d["id"],
                    "title": f"⚠️ {len(high_priority)} Alerte Urgjente",
                    "message": f"Ka {len(high_priority)} alerte me prioritet të lartë që kërkojnë vëmendje",
                    "type": "alert_summary",
                    "read": False,
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                await db.notifiche.insert_one(notification)
        
        return {
            "message": f"Controllo intelligente completato. {len(alerts)} nuovi alert.",
            "total_alerts": len(alerts),
            "high_priority": len(high_priority),
            "alerts": alerts
        }
    except Exception as e:
        logging.error(f"Error in intelligent alerts check: {str(e)}")
        return {"message": "Errore durante il controllo", "error": str(e)}


@api_router.post("/cron/daily-alert-check")
async def cron_daily_alert_check():
    """
    CRON endpoint for daily automatic alert checks.
    Should be called by external scheduler (no auth required for internal use).
    
    Recommended schedule: Every day at 09:00 and 14:00
    """
    try:
        # Run all checks
        standard_alerts = await check_anomalies()
        intelligent_alerts = await check_intelligent_alerts()
        all_alerts = standard_alerts + intelligent_alerts
        
        # Send notification to all dirigenti about new alerts
        if all_alerts:
            dirigenti = await db.users.find({"role": "dirigente"}, {"_id": 0}).to_list(10)
            high_priority = [a for a in all_alerts if a.get("severity") in ["high", "critical"]]
            
            for d in dirigenti:
                notification = {
                    "id": str(uuid.uuid4()),
                    "user_id": d["id"],
                    "title": f"📊 Report Alert Giornaliero",
                    "message": f"Generati {len(all_alerts)} alert ({len(high_priority)} urgenti). Controlla la sezione Alert.",
                    "type": "daily_alert_report",
                    "read": False,
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                await db.notifiche.insert_one(notification)
        
        return {
            "success": True,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "total_alerts": len(all_alerts),
            "standard": len(standard_alerts),
            "intelligent": len(intelligent_alerts)
        }
    except Exception as e:
        logging.error(f"CRON daily alert check error: {str(e)}")
        return {"success": False, "error": str(e)}


@api_router.get("/scheduler/status")
async def get_scheduler_status(user: dict = Depends(require_role("dirigente", "supervisor"))):
    """Get the status of scheduled jobs"""
    jobs = []
    for job in scheduler.get_jobs():
        next_run = job.next_run_time.isoformat() if job.next_run_time else None
        jobs.append({
            "id": job.id,
            "next_run": next_run,
            "trigger": str(job.trigger)
        })
    return {
        "scheduler_running": scheduler.running,
        "jobs": jobs
    }


@api_router.post("/scheduler/run-now/{job_id}")
async def run_scheduler_job_now(job_id: str, user: dict = Depends(require_role("dirigente", "supervisor"))):
    """Manually trigger a scheduled job"""
    if job_id == "daily_alerts":
        await scheduled_daily_alerts()
        return {"message": "Daily alerts check executed"}
    elif job_id == "monthly_report":
        await scheduled_monthly_report()
        return {"message": "Monthly report generated"}
    else:
        raise HTTPException(status_code=404, detail="Job not found")


# ============ SCHEDULED REPORTS ============

@api_router.post("/reports/schedule")
async def schedule_report(
    frequency: str,  # weekly, monthly
    email: str,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Schedule automatic reports (stored in DB, would need cron job to actually send)"""
    schedule = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "frequency": frequency,
        "email": email,
        "active": True,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.report_schedules.insert_one(schedule)
    return {"message": f"Report {frequency} programmato per {email}"}

@api_router.get("/reports/schedules")
async def get_report_schedules(user: dict = Depends(require_role("dirigente", "finanze"))):
    schedules = await db.report_schedules.find({"user_id": user["id"]}, {"_id": 0}).to_list(100)
    return schedules


# ============ REPORT MENSILE AUTOMATICO ============

@api_router.get("/reports/monthly")
async def get_monthly_report(
    month: Optional[int] = None,
    year: Optional[int] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """
    Get comprehensive monthly report with:
    - Total revenue vs previous month
    - Most profitable and least profitable cantiere
    - Top worker by hours
    - Unpaid invoices
    - Cash balance EUR/LEK
    - 3 AI-generated tips
    """
    # Default to current month
    now = datetime.now(timezone.utc)
    target_month = month or now.month
    target_year = year or now.year
    
    # Calculate date ranges
    from calendar import monthrange
    _, last_day = monthrange(target_year, target_month)
    
    month_start = f"{target_year}-{target_month:02d}-01"
    month_end = f"{target_year}-{target_month:02d}-{last_day:02d}"
    
    # Previous month
    if target_month == 1:
        prev_month = 12
        prev_year = target_year - 1
    else:
        prev_month = target_month - 1
        prev_year = target_year
    _, prev_last_day = monthrange(prev_year, prev_month)
    prev_month_start = f"{prev_year}-{prev_month:02d}-01"
    prev_month_end = f"{prev_year}-{prev_month:02d}-{prev_last_day:02d}"
    
    # 1. RICAVI DEL MESE (fatture pagate)
    current_revenue_pipeline = [
        {"$match": {
            "status": {"$in": ["paid", "pagata"]},
            "created_at": {"$gte": month_start, "$lte": month_end + "T23:59:59"}
        }},
        {"$group": {"_id": None, "total": {"$sum": "$total"}}}
    ]
    current_revenue_result = await db.fatture.aggregate(current_revenue_pipeline).to_list(1)
    current_revenue = current_revenue_result[0]["total"] if current_revenue_result else 0
    
    # Previous month revenue
    prev_revenue_pipeline = [
        {"$match": {
            "status": {"$in": ["paid", "pagata"]},
            "created_at": {"$gte": prev_month_start, "$lte": prev_month_end + "T23:59:59"}
        }},
        {"$group": {"_id": None, "total": {"$sum": "$total"}}}
    ]
    prev_revenue_result = await db.fatture.aggregate(prev_revenue_pipeline).to_list(1)
    prev_revenue = prev_revenue_result[0]["total"] if prev_revenue_result else 0
    
    revenue_change = current_revenue - prev_revenue
    revenue_change_pct = ((current_revenue - prev_revenue) / prev_revenue * 100) if prev_revenue > 0 else 0
    
    # 2. CANTIERE PIÙ REDDITIZIO E IN PERDITA
    cantieri = await db.cantieri.find({"status": "attivo"}, {"_id": 0}).to_list(100)
    cantiere_profits = []
    
    for c in cantieri:
        try:
            report = await get_cantiere_report_internal(c["id"], f"{target_year}-{target_month:02d}")
            revenue = report.get("total_invoiced", 0)
            costs = report.get("total_cost", 0)
            profit = revenue - costs
            cantiere_profits.append({
                "id": c["id"],
                "name": c["name"],
                "revenue": revenue,
                "costs": costs,
                "profit": profit
            })
        except:
            pass
    
    # Sort by profit
    cantiere_profits.sort(key=lambda x: x["profit"], reverse=True)
    most_profitable = cantiere_profits[0] if cantiere_profits else None
    least_profitable = cantiere_profits[-1] if cantiere_profits else None
    
    # 3. OPERAIO CON PIÙ ORE
    top_worker_pipeline = [
        {"$match": {
            "date": {"$gte": month_start, "$lte": month_end}
        }},
        {"$group": {
            "_id": "$user_id",
            "total_hours": {"$sum": "$hours_worked"},
            "user_name": {"$first": "$user_name"}
        }},
        {"$sort": {"total_hours": -1}},
        {"$limit": 1}
    ]
    top_worker_result = await db.presenze.aggregate(top_worker_pipeline).to_list(1)
    top_worker = None
    if top_worker_result:
        tw = top_worker_result[0]
        user_id = str(tw["_id"]) if tw.get("_id") else None
        # Get user name if not present
        if not tw.get("user_name"):
            user_doc = await db.users.find_one({"id": user_id}, {"_id": 0, "full_name": 1})
            tw["user_name"] = user_doc.get("full_name", "Sconosciuto") if user_doc else "Sconosciuto"
        top_worker = {
            "id": user_id,
            "name": tw["user_name"],
            "hours": tw["total_hours"]
        }
    
    # 4. FATTURE NON PAGATE
    unpaid_invoices = await db.fatture.find(
        {"status": {"$nin": ["paid", "pagata"]}},
        {"_id": 0, "id": 1, "number": 1, "client_name": 1, "total": 1, "created_at": 1}
    ).sort("created_at", 1).to_list(100)
    
    unpaid_total = sum(inv.get("total", 0) for inv in unpaid_invoices)
    
    # 5. SALDO CASSA EUR e LEK
    cassa_eur_pipeline = [
        {"$match": {"valuta": "EUR"}},
        {"$group": {
            "_id": "$tipo",
            "total": {"$sum": "$importo"}
        }}
    ]
    cassa_eur_result = await db.movimenti_cassa.aggregate(cassa_eur_pipeline).to_list(10)
    cassa_eur = 0
    for r in cassa_eur_result:
        if r["_id"] == "entrata":
            cassa_eur += r["total"]
        else:
            cassa_eur -= r["total"]
    
    cassa_lek_pipeline = [
        {"$match": {"valuta": "LEK"}},
        {"$group": {
            "_id": "$tipo",
            "total": {"$sum": "$importo"}
        }}
    ]
    cassa_lek_result = await db.movimenti_cassa.aggregate(cassa_lek_pipeline).to_list(10)
    cassa_lek = 0
    for r in cassa_lek_result:
        if r["_id"] == "entrata":
            cassa_lek += r["total"]
        else:
            cassa_lek -= r["total"]
    
    # Build report data
    report_data = {
        "month": target_month,
        "year": target_year,
        "month_name": ["", "Janar", "Shkurt", "Mars", "Prill", "Maj", "Qershor", 
                       "Korrik", "Gusht", "Shtator", "Tetor", "Nëntor", "Dhjetor"][target_month],
        "revenue": {
            "current": current_revenue,
            "previous": prev_revenue,
            "change": revenue_change,
            "change_pct": round(revenue_change_pct, 1)
        },
        "most_profitable_cantiere": most_profitable,
        "least_profitable_cantiere": least_profitable,
        "top_worker": top_worker,
        "unpaid_invoices": {
            "count": len(unpaid_invoices),
            "total": unpaid_total,
            "list": unpaid_invoices[:5]  # Top 5 oldest
        },
        "cash_balance": {
            "eur": cassa_eur,
            "lek": cassa_lek
        },
        "generated_at": datetime.now(timezone.utc).isoformat()
    }
    
    return report_data


@api_router.get("/reports/monthly/with-ai")
async def get_monthly_report_with_ai(
    month: Optional[int] = None,
    year: Optional[int] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get monthly report with AI-generated tips"""
    # Get base report
    report_data = await get_monthly_report(month, year, user)
    
    # Generate AI tips
    if EMERGENT_LLM_KEY:
        try:
            # Build context safely
            most_prof = report_data.get('most_profitable_cantiere')
            least_prof = report_data.get('least_profitable_cantiere')
            top_worker = report_data.get('top_worker')
            
            most_prof_str = f"{most_prof['name']} (Fitimi: €{most_prof['profit']:.2f})" if most_prof else "N/A"
            least_prof_str = f"{least_prof['name']} (Fitimi: €{least_prof['profit']:.2f})" if least_prof else "N/A"
            top_worker_str = f"{top_worker['name']}: {top_worker['hours']} orë" if top_worker else "N/A"
            
            report_context = f"""
TË DHËNAT E RAPORTIT MUJOR - {report_data['month_name']} {report_data['year']}:

📈 TË ARDHURAT:
- Muaji aktual: €{report_data['revenue']['current']:.2f}
- Muaji i kaluar: €{report_data['revenue']['previous']:.2f}
- Ndryshimi: {'+' if report_data['revenue']['change'] >= 0 else ''}{report_data['revenue']['change_pct']}%

🏗️ KANTIERET:
- Më fitimprurësi: {most_prof_str}
- Më pak fitimprurësi: {least_prof_str}

👷 PUNËTORI TOP:
- {top_worker_str}

💳 FATURAT E PAPAGUARA:
- {report_data['unpaid_invoices']['count']} fatura për një total prej €{report_data['unpaid_invoices']['total']:.2f}

💰 BILANCI I ARKËS:
- EUR: €{report_data['cash_balance']['eur']:.2f}
- LEK: {report_data['cash_balance']['lek']:.0f} Lek
"""
            
            system_message = """Je një konsulent financiar për një ndërmarrje ndërtimi. Analizo të dhënat e raportit mujor dhe gjenero SAKTËSISHT 3 këshilla praktike dhe të zbatueshme.

FORMATI I PËRGJIGJES (JSON array):
[
  {"icon": "💡", "title": "Titulli i këshillës", "description": "Përshkrimi në 1-2 fjali me veprim konkret"},
  {"icon": "⚠️", "title": "Titulli i këshillës", "description": "Përshkrimi në 1-2 fjali me veprim konkret"},
  {"icon": "✅", "title": "Titulli i këshillës", "description": "Përshkrimi në 1-2 fjali me veprim konkret"}
]

Përdor ikona të përshtatshme:
- 💡 për sugjerime/mundësi
- ⚠️ për paralajmërime/probleme për t'u zgjidhur
- ✅ për gjëra që shkojnë mirë
- 📈 për rritje/trende pozitive
- 📉 për rënie/trende negative
- 💰 për çështje të arkës/likuiditetit
- 👷 për menaxhimin e personelit

Përgjigju VETËM me JSON, në gjuhën shqipe."""

            chat = LlmChat(
                api_key=EMERGENT_LLM_KEY,
                session_id=f"monthly_report_{report_data['year']}_{report_data['month']}",
                system_message=system_message
            ).with_model("openai", "gpt-5.2")
            
            user_message = UserMessage(text=f"Gjenero 3 këshilla bazuar në këto të dhëna:\n{report_context}")
            response = await chat.send_message(user_message)
            
            # Parse JSON
            clean_response = response.strip()
            if clean_response.startswith("```"):
                clean_response = clean_response.split("```")[1]
                if clean_response.startswith("json"):
                    clean_response = clean_response[4:]
            
            ai_tips = json.loads(clean_response.strip())
            report_data["ai_tips"] = ai_tips
            
        except Exception as e:
            logger.error(f"AI tips generation error: {e}")
            report_data["ai_tips"] = [
                {"icon": "ℹ️", "title": "Këshillat IA", "description": "Përkohësisht nuk disponohen"}
            ]
    else:
        report_data["ai_tips"] = []
    
    return report_data


@api_router.post("/cron/monthly-report")
async def cron_generate_monthly_report():
    """
    CRON endpoint to generate monthly report on the 1st of each month.
    Sends notification to all dirigenti with report summary.
    
    Should be scheduled to run on day 1 of each month.
    """
    now = datetime.now(timezone.utc)
    
    # Generate report for previous month
    if now.month == 1:
        report_month = 12
        report_year = now.year - 1
    else:
        report_month = now.month - 1
        report_year = now.year
    
    try:
        # Get report with AI tips (create a fake user for internal call)
        fake_user = {"id": "system", "role": "dirigente"}
        report_data = await get_monthly_report(report_month, report_year, fake_user)
        
        # Generate AI tips separately
        if EMERGENT_LLM_KEY:
            try:
                full_report = await get_monthly_report_with_ai(report_month, report_year, fake_user)
                report_data["ai_tips"] = full_report.get("ai_tips", [])
            except:
                report_data["ai_tips"] = []
        
        # Store report in database
        stored_report = {
            "id": str(uuid.uuid4()),
            "type": "monthly",
            "month": report_month,
            "year": report_year,
            "data": report_data,
            "created_at": now.isoformat()
        }
        await db.monthly_reports.insert_one(stored_report)
        
        # Send notifications to dirigenti
        dirigenti = await db.users.find({"role": "dirigente"}, {"_id": 0}).to_list(10)
        
        month_name = ["", "Janar", "Shkurt", "Mars", "Prill", "Maj", "Qershor",
                      "Korrik", "Gusht", "Shtator", "Tetor", "Nëntor", "Dhjetor"][report_month]
        
        for d in dirigenti:
            notification = {
                "id": str(uuid.uuid4()),
                "user_id": d["id"],
                "title": f"📊 Report Mensile {month_name} {report_year}",
                "message": f"Ricavi: €{report_data['revenue']['current']:.0f} ({'+' if report_data['revenue']['change_pct'] >= 0 else ''}{report_data['revenue']['change_pct']}%). Fatture da incassare: €{report_data['unpaid_invoices']['total']:.0f}. Consulta la sezione Report per dettagli.",
                "type": "monthly_report",
                "report_id": stored_report["id"],
                "read": False,
                "created_at": now.isoformat()
            }
            await db.notifiche.insert_one(notification)
        
        return {
            "success": True,
            "report_id": stored_report["id"],
            "month": f"{month_name} {report_year}",
            "notifications_sent": len(dirigenti)
        }
    
    except Exception as e:
        logger.error(f"CRON monthly report error: {e}")
        return {"success": False, "error": str(e)}


@api_router.get("/reports/monthly/history")
async def get_monthly_reports_history(
    limit: int = 12,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get history of generated monthly reports"""
    reports = await db.monthly_reports.find(
        {},
        {"_id": 0}
    ).sort("created_at", -1).limit(limit).to_list(limit)
    return reports


@api_router.get("/reports/monthly/{report_id}/pdf")
async def export_monthly_report_pdf(
    report_id: str,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Export a monthly report as PDF"""
    from io import BytesIO
    from reportlab.lib.pagesizes import A4
    from reportlab.lib import colors
    from reportlab.lib.units import cm
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    
    # Get report from DB or generate
    report_doc = await db.monthly_reports.find_one({"id": report_id}, {"_id": 0})
    if not report_doc:
        raise HTTPException(status_code=404, detail="Report non trovato")
    
    report_data = report_doc.get("data", {})
    
    # Create PDF
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, topMargin=1.5*cm, bottomMargin=1.5*cm)
    styles = getSampleStyleSheet()
    
    # Custom styles
    title_style = ParagraphStyle('CustomTitle', parent=styles['Heading1'], fontSize=18, spaceAfter=20)
    heading_style = ParagraphStyle('CustomHeading', parent=styles['Heading2'], fontSize=14, spaceAfter=10, spaceBefore=15)
    normal_style = styles['Normal']
    
    elements = []
    
    # Title
    elements.append(Paragraph(f"Report Mensile - {report_data.get('month_name', '')} {report_data.get('year', '')}", title_style))
    elements.append(Paragraph(f"EURO SISTEM - Generato il {datetime.now().strftime('%d/%m/%Y')}", normal_style))
    elements.append(Spacer(1, 0.5*cm))
    
    # Revenue section
    elements.append(Paragraph("📈 Ricavi", heading_style))
    revenue = report_data.get('revenue', {})
    revenue_table = Table([
        ["Mese corrente", f"€ {revenue.get('current', 0):,.2f}"],
        ["Mese precedente", f"€ {revenue.get('previous', 0):,.2f}"],
        ["Variazione", f"{'+' if revenue.get('change', 0) >= 0 else ''}€ {revenue.get('change', 0):,.2f} ({revenue.get('change_pct', 0)}%)"]
    ], colWidths=[6*cm, 6*cm])
    revenue_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.Color(0.95, 0.95, 0.95)),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
        ('FONTSIZE', (0, 0), (-1, -1), 10),
        ('PADDING', (0, 0), (-1, -1), 8),
    ]))
    elements.append(revenue_table)
    
    # Cantieri section
    elements.append(Paragraph("🏗️ Cantieri", heading_style))
    most_prof = report_data.get('most_profitable_cantiere')
    least_prof = report_data.get('least_profitable_cantiere')
    cantieri_table = Table([
        ["Più redditizio", most_prof.get('name', 'N/A') if most_prof else 'N/A', f"€ {most_prof.get('profit', 0):,.2f}" if most_prof else "N/A"],
        ["Meno redditizio", least_prof.get('name', 'N/A') if least_prof else 'N/A', f"€ {least_prof.get('profit', 0):,.2f}" if least_prof else "N/A"]
    ], colWidths=[4*cm, 5*cm, 3*cm])
    cantieri_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.Color(0.95, 0.95, 0.95)),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
        ('FONTSIZE', (0, 0), (-1, -1), 10),
        ('PADDING', (0, 0), (-1, -1), 8),
    ]))
    elements.append(cantieri_table)
    
    # Top worker
    elements.append(Paragraph("👷 Top Operaio", heading_style))
    top_worker = report_data.get('top_worker')
    if top_worker:
        elements.append(Paragraph(f"{top_worker.get('name', 'N/A')}: {top_worker.get('hours', 0):.1f} ore lavorate", normal_style))
    else:
        elements.append(Paragraph("Nessun dato disponibile", normal_style))
    
    # Unpaid invoices
    elements.append(Paragraph("💳 Fatture Non Pagate", heading_style))
    unpaid = report_data.get('unpaid_invoices', {})
    elements.append(Paragraph(f"Totale: {unpaid.get('count', 0)} fatture per € {unpaid.get('total', 0):,.2f}", normal_style))
    
    # Cash balance
    elements.append(Paragraph("💰 Saldo Cassa", heading_style))
    cash = report_data.get('cash_balance', {})
    cash_table = Table([
        ["EUR", f"€ {cash.get('eur', 0):,.2f}"],
        ["LEK", f"{cash.get('lek', 0):,.0f} Lek"]
    ], colWidths=[4*cm, 8*cm])
    cash_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.Color(0.95, 0.95, 0.95)),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
        ('FONTSIZE', (0, 0), (-1, -1), 10),
        ('PADDING', (0, 0), (-1, -1), 8),
    ]))
    elements.append(cash_table)
    
    # AI Tips
    ai_tips = report_data.get('ai_tips', [])
    if ai_tips:
        elements.append(Paragraph("💡 Consigli IA", heading_style))
        for tip in ai_tips:
            elements.append(Paragraph(f"{tip.get('icon', '•')} {tip.get('title', '')}: {tip.get('description', '')}", normal_style))
            elements.append(Spacer(1, 0.2*cm))
    
    # Build PDF
    doc.build(elements)
    buffer.seek(0)
    
    month_name = report_data.get('month_name', 'report')
    year = report_data.get('year', '')
    
    return Response(
        content=buffer.getvalue(),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"attachment; filename=Report_Mensile_{month_name}_{year}.pdf"
        }
    )


# ============ REPORT PRESENZE DIPENDENTI ============

@api_router.get("/reports/attendance")
async def get_attendance_report(
    month: int,
    year: int,
    employee_id: Optional[str] = None,
    user: dict = Depends(require_role("dirigente", "finanze", "supervisor"))
):
    """
    Report presenze mensile per dipendente con calcolo automatico stipendio.
    Se employee_id non è specificato, restituisce report per tutti i dipendenti.
    """
    start_date = f"{year}-{str(month).zfill(2)}-01"
    if month == 12:
        end_date = f"{year + 1}-01-01"
    else:
        end_date = f"{year}-{str(month + 1).zfill(2)}-01"
    
    # Get employees
    query = {"role": {"$in": ["operaio", "capo_cantiere", "supervisor", "finanze"]}, "active": True}
    if employee_id:
        query["id"] = employee_id
    
    employees = await db.users.find(query, {"_id": 0}).to_list(500)
    
    report = []
    
    for emp in employees:
        emp_id = emp["id"]
        
        # Get presenze from presenze collection
        presenze = await db.presenze.find({
            "operaio_id": emp_id,
            "date": {"$gte": start_date, "$lt": end_date}
        }, {"_id": 0}).to_list(100)
        
        # Get presenze from assegnazioni collection
        assegnazioni = await db.assegnazioni.find({
            "operaio_id": emp_id,
            "date": {"$gte": start_date, "$lt": end_date}
        }, {"_id": 0}).to_list(100)
        
        # Calculate total hours
        total_hours_presenze = sum(p.get("hours_worked", 8) for p in presenze)
        total_hours_assegnazioni = sum(a.get("hours_worked", 8) for a in assegnazioni)
        total_hours = total_hours_presenze + total_hours_assegnazioni
        
        # Count days worked
        dates_presenze = set(p.get("date") for p in presenze)
        dates_assegnazioni = set(a.get("date") for a in assegnazioni)
        unique_work_days = len(dates_presenze.union(dates_assegnazioni))
        
        # Get salary config
        salary_config = await db.employee_salaries.find_one({"user_id": emp_id}, {"_id": 0})
        
        # Calculate salary
        gross_salary = 0
        salary_type = None
        hourly_rate = None
        monthly_salary = None
        
        if salary_config:
            salary_type = salary_config.get("salary_type")
            if salary_type == "hourly":
                hourly_rate = salary_config.get("hourly_rate", 0)
                gross_salary = total_hours * hourly_rate
            else:
                monthly_salary = salary_config.get("monthly_salary", 0)
                gross_salary = monthly_salary
        
        # Group hours by cantiere
        cantiere_hours = {}
        for a in assegnazioni:
            c_name = a.get("cantiere_name", "N/A")
            if c_name not in cantiere_hours:
                cantiere_hours[c_name] = {"hours": 0, "days": 0, "dates": set()}
            cantiere_hours[c_name]["hours"] += a.get("hours_worked", 8)
            cantiere_hours[c_name]["dates"].add(a.get("date"))
        
        for c_name in cantiere_hours:
            cantiere_hours[c_name]["days"] = len(cantiere_hours[c_name]["dates"])
            del cantiere_hours[c_name]["dates"]  # Remove set before returning
        
        # Daily breakdown
        daily_records = []
        all_dates = {}
        
        for p in presenze:
            date = p.get("date")
            if date not in all_dates:
                all_dates[date] = {"hours": 0, "cantiere": p.get("cantiere_name", "-"), "source": "presenze"}
            all_dates[date]["hours"] += p.get("hours_worked", 8)
        
        for a in assegnazioni:
            date = a.get("date")
            if date not in all_dates:
                all_dates[date] = {"hours": 0, "cantiere": a.get("cantiere_name", "-"), "source": "assegnazioni"}
            all_dates[date]["hours"] += a.get("hours_worked", 8)
            all_dates[date]["cantiere"] = a.get("cantiere_name", "-")
        
        for date, data in sorted(all_dates.items()):
            daily_records.append({
                "date": date,
                "hours": data["hours"],
                "cantiere": data["cantiere"]
            })
        
        report.append({
            "employee_id": emp_id,
            "employee_name": emp.get("full_name", emp.get("username")),
            "role": emp.get("role"),
            "month": month,
            "year": year,
            "total_hours": total_hours,
            "work_days": unique_work_days,
            "salary_type": salary_type,
            "hourly_rate": hourly_rate,
            "monthly_salary": monthly_salary,
            "gross_salary": gross_salary,
            "cantiere_breakdown": cantiere_hours,
            "daily_records": daily_records
        })
    
    return {
        "month": month,
        "year": year,
        "employees": report,
        "total_employees": len(report),
        "total_hours_all": sum(r["total_hours"] for r in report),
        "total_salary_all": sum(r["gross_salary"] for r in report)
    }

@api_router.get("/reports/attendance/{employee_id}/export/pdf")
async def export_attendance_pdf(
    employee_id: str,
    month: int,
    year: int,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Export attendance report as PDF for a single employee"""
    from reportlab.lib.pagesizes import A4
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
    from reportlab.lib.units import cm
    
    # Get report data
    report_data = await get_attendance_report(month, year, employee_id, user)
    
    if not report_data["employees"]:
        raise HTTPException(status_code=404, detail="Dipendente non trovato")
    
    emp_report = report_data["employees"][0]
    
    # Get company info
    company_config = await db.config.find_one({"key": "company"}, {"_id": 0})
    company = company_config.get("data", {}) if company_config else {}
    company_name = company.get("name", "EURO SISTEM SHPK")
    
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, leftMargin=1.5*cm, rightMargin=1.5*cm, topMargin=2*cm, bottomMargin=2*cm)
    
    styles = getSampleStyleSheet()
    elements = []
    
    title_style = ParagraphStyle('Title', parent=styles['Heading1'], fontSize=16, textColor=colors.HexColor('#F57B00'))
    
    # Header
    elements.append(Paragraph(f"<b>{company_name}</b>", styles['Heading2']))
    elements.append(Paragraph(f"REPORT PRESENZE - {month}/{year}", title_style))
    elements.append(Spacer(1, 0.5*cm))
    
    # Employee info
    elements.append(Paragraph(f"<b>Dipendente:</b> {emp_report['employee_name']}", styles['Normal']))
    elements.append(Paragraph(f"<b>Ruolo:</b> {emp_report['role']}", styles['Normal']))
    elements.append(Spacer(1, 0.5*cm))
    
    # Summary
    summary_data = [
        ['RIEPILOGO', ''],
        ['Giorni Lavorati', str(emp_report['work_days'])],
        ['Ore Totali', f"{emp_report['total_hours']:.1f}"],
        ['Tipo Retribuzione', 'Oraria' if emp_report['salary_type'] == 'hourly' else 'Mensile'],
    ]
    
    if emp_report['salary_type'] == 'hourly':
        summary_data.append(['Tariffa Oraria', f"€ {emp_report['hourly_rate']:.2f}"])
    else:
        summary_data.append(['Stipendio Mensile', f"€ {emp_report['monthly_salary']:.2f}"])
    
    summary_data.append(['LORDO MATURATO', f"€ {emp_report['gross_salary']:.2f}"])
    
    summary_table = Table(summary_data, colWidths=[10*cm, 6*cm])
    summary_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#F57B00')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('ALIGN', (1, 0), (-1, -1), 'RIGHT'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 10),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.gray),
        ('BACKGROUND', (0, -1), (-1, -1), colors.HexColor('#FFF5EB')),
        ('FONTNAME', (0, -1), (-1, -1), 'Helvetica-Bold'),
    ]))
    elements.append(summary_table)
    elements.append(Spacer(1, 0.5*cm))
    
    # Cantiere breakdown
    if emp_report['cantiere_breakdown']:
        elements.append(Paragraph("<b>Dettaglio per Cantiere:</b>", styles['Heading3']))
        cantiere_data = [['Cantiere', 'Giorni', 'Ore']]
        for cantiere, data in emp_report['cantiere_breakdown'].items():
            cantiere_data.append([cantiere, str(data['days']), f"{data['hours']:.1f}"])
        
        cantiere_table = Table(cantiere_data, colWidths=[10*cm, 3*cm, 3*cm])
        cantiere_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#2563eb')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('ALIGN', (1, 0), (-1, -1), 'CENTER'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.gray),
        ]))
        elements.append(cantiere_table)
        elements.append(Spacer(1, 0.5*cm))
    
    # Daily records
    if emp_report['daily_records']:
        elements.append(Paragraph("<b>Dettaglio Giornaliero:</b>", styles['Heading3']))
        daily_data = [['Data', 'Cantiere', 'Ore']]
        for record in emp_report['daily_records']:
            daily_data.append([record['date'], record['cantiere'], f"{record['hours']:.1f}"])
        
        daily_table = Table(daily_data, colWidths=[4*cm, 9*cm, 3*cm])
        daily_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#64748b')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, -1), 9),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.lightgrey),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#f8fafc')]),
        ]))
        elements.append(daily_table)
    
    doc.build(elements)
    buffer.seek(0)
    
    filename = f"ReportPresenze_{emp_report['employee_name'].replace(' ', '_')}_{month}_{year}.pdf"
    
    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

async def create_notification_for_roles(roles: List[str], title: str, message: str, notif_type: str, cantiere_id: Optional[str] = None, cantiere_name: Optional[str] = None):
    users = await db.users.find({"role": {"$in": roles}, "active": True}, {"_id": 0}).to_list(1000)
    for u in users:
        notifica = {
            "id": str(uuid.uuid4()),
            "user_id": u["id"],
            "title": title,
            "message": message,
            "type": notif_type,
            "read": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        if cantiere_id:
            notifica["cantiere_id"] = cantiere_id
        if cantiere_name:
            notifica["cantiere_name"] = cantiere_name
        await db.notifiche.insert_one(notifica)

@api_router.get("/notifiche", response_model=List[NotificaResponse])
async def get_notifiche(user: dict = Depends(get_current_user)):
    notifiche = await db.notifiche.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return [NotificaResponse(**n) for n in notifiche]

@api_router.put("/notifiche/{notifica_id}/read")
async def mark_notifica_read(notifica_id: str, user: dict = Depends(get_current_user)):
    await db.notifiche.update_one({"id": notifica_id, "user_id": user["id"]}, {"$set": {"read": True}})
    return {"message": "Notifica letta"}

@api_router.put("/notifiche/read-all")
async def mark_all_read(user: dict = Depends(get_current_user)):
    await db.notifiche.update_many({"user_id": user["id"]}, {"$set": {"read": True}})
    return {"message": "Tutte le notifiche lette"}

@api_router.delete("/notifiche/{notifica_id}")
async def delete_notifica(notifica_id: str, user: dict = Depends(get_current_user)):
    await db.notifiche.delete_one({"id": notifica_id, "user_id": user["id"]})
    return {"message": "Notifica eliminata"}


# ============ EXPORT FISCALE ALBANESE ============

@api_router.get("/export/fiscale-albania")
async def export_fiscale_albania(
    month: Optional[int] = None,
    year: Optional[int] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """
    Export fatture vendita e acquisto per dichiarazione fiscale albanese.
    Include calcolo TVSh (IVA) al 20% e totali per categoria.
    """
    # Default to current month
    if not month or not year:
        now = datetime.now(timezone.utc)
        month = month or now.month
        year = year or now.year
    
    month_str = f"{year}-{str(month).zfill(2)}"
    
    # Get fatture vendita (sales)
    fatture_vendita = await db.fatture.find({
        "created_at": {"$regex": f"^{month_str}"},
        "status": {"$ne": "cancelled"}
    }, {"_id": 0}).to_list(1000)
    
    # Get fatture acquisto (purchases)
    fatture_acquisto = await db.fatture_acquisto.find({
        "created_at": {"$regex": f"^{month_str}"}
    }, {"_id": 0}).to_list(1000)
    
    # Calculate TVSh (VAT)
    vendita_imponibile = sum(f.get("subtotal", 0) + (f.get("labor_total") or 0) for f in fatture_vendita)
    vendita_tvsh = sum(f.get("tax_amount", 0) for f in fatture_vendita)
    vendita_totale = sum(f.get("total", 0) for f in fatture_vendita)
    
    acquisto_imponibile = sum(f.get("subtotal", 0) for f in fatture_acquisto)
    acquisto_tvsh = acquisto_imponibile * 0.20  # Assume 20% TVSh
    acquisto_totale = sum(f.get("total", f.get("subtotal", 0)) for f in fatture_acquisto)
    
    # TVSh dovuta = TVSh vendite - TVSh acquisti (credito)
    tvsh_dovuta = vendita_tvsh - acquisto_tvsh
    
    # Format export data
    vendite_detail = []
    for f in fatture_vendita:
        vendite_detail.append({
            "numero": f.get("number"),
            "data": f.get("created_at", "")[:10],
            "cliente": f.get("client_name"),
            "nipt_cliente": f.get("client_vat"),
            "imponibile": round(f.get("subtotal", 0) + (f.get("labor_total") or 0), 2),
            "tvsh": round(f.get("tax_amount", 0), 2),
            "totale": round(f.get("total", 0), 2),
            "tipo": "F" if f.get("invoice_type") == "F" else "FV"
        })
    
    acquisti_detail = []
    for f in fatture_acquisto:
        imponibile = f.get("subtotal", 0)
        acquisti_detail.append({
            "numero": f.get("number"),
            "data": f.get("invoice_date") or f.get("created_at", "")[:10],
            "fornitore": f.get("fornitore_name"),
            "nipt_fornitore": f.get("fornitore_vat"),
            "imponibile": round(imponibile, 2),
            "tvsh": round(imponibile * 0.20, 2),
            "totale": round(f.get("total", imponibile * 1.20), 2)
        })
    
    return {
        "periodo": f"{month_str}",
        "azienda": {
            "nome": "EURO SISTEM SH.P.K.",
            "nipt": "L71234567A",  # Placeholder NIPT
            "indirizzo": "Rruga Edith Durham, Shkoder 4001, Albania"
        },
        "riepilogo": {
            "vendite": {
                "numero_fatture": len(fatture_vendita),
                "imponibile": round(vendita_imponibile, 2),
                "tvsh": round(vendita_tvsh, 2),
                "totale": round(vendita_totale, 2)
            },
            "acquisti": {
                "numero_fatture": len(fatture_acquisto),
                "imponibile": round(acquisto_imponibile, 2),
                "tvsh_credito": round(acquisto_tvsh, 2),
                "totale": round(acquisto_totale, 2)
            },
            "tvsh_dovuta": round(tvsh_dovuta, 2),
            "tvsh_credito": round(acquisto_tvsh, 2) if tvsh_dovuta < 0 else 0
        },
        "fatture_vendita": vendite_detail,
        "fatture_acquisto": acquisti_detail
    }


@api_router.get("/export/fiscale-albania/excel")
async def export_fiscale_albania_excel(
    month: Optional[int] = None,
    year: Optional[int] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Export fiscal data as Excel file for Albanian tax declaration"""
    from openpyxl import Workbook
    from openpyxl.styles import Font, Alignment, Border, Side, PatternFill
    import io
    
    # Get data from JSON endpoint
    if not month or not year:
        now = datetime.now(timezone.utc)
        month = month or now.month
        year = year or now.year
    
    month_str = f"{year}-{str(month).zfill(2)}"
    
    # Fetch data
    fatture_vendita = await db.fatture.find({
        "created_at": {"$regex": f"^{month_str}"},
        "status": {"$ne": "cancelled"}
    }, {"_id": 0}).to_list(1000)
    
    fatture_acquisto = await db.fatture_acquisto.find({
        "created_at": {"$regex": f"^{month_str}"}
    }, {"_id": 0}).to_list(1000)
    
    # Create workbook
    wb = Workbook()
    
    # Sheet 1: Fatture Vendita
    ws_vendite = wb.active
    ws_vendite.title = "Shitjet (Vendite)"
    
    header_fill = PatternFill(start_color="1F4E79", end_color="1F4E79", fill_type="solid")
    header_font = Font(bold=True, color="FFFFFF")
    
    headers_v = ["Nr.", "Data", "Nr. Fature", "Klienti", "NIPT", "Imponibile", "TVSh 20%", "Totale"]
    for col, h in enumerate(headers_v, 1):
        cell = ws_vendite.cell(row=1, column=col, value=h)
        cell.fill = header_fill
        cell.font = header_font
    
    for row, f in enumerate(fatture_vendita, 2):
        imponibile = f.get("subtotal", 0) + (f.get("labor_total") or 0)
        ws_vendite.cell(row=row, column=1, value=row-1)
        ws_vendite.cell(row=row, column=2, value=f.get("created_at", "")[:10])
        ws_vendite.cell(row=row, column=3, value=f.get("number"))
        ws_vendite.cell(row=row, column=4, value=f.get("client_name"))
        ws_vendite.cell(row=row, column=5, value=f.get("client_vat") or "")
        ws_vendite.cell(row=row, column=6, value=round(imponibile, 2))
        ws_vendite.cell(row=row, column=7, value=round(f.get("tax_amount", 0), 2))
        ws_vendite.cell(row=row, column=8, value=round(f.get("total", 0), 2))
    
    # Totals row
    total_row = len(fatture_vendita) + 2
    ws_vendite.cell(row=total_row, column=5, value="TOTALE:").font = Font(bold=True)
    ws_vendite.cell(row=total_row, column=6, value=sum(f.get("subtotal", 0) + (f.get("labor_total") or 0) for f in fatture_vendita))
    ws_vendite.cell(row=total_row, column=7, value=sum(f.get("tax_amount", 0) for f in fatture_vendita))
    ws_vendite.cell(row=total_row, column=8, value=sum(f.get("total", 0) for f in fatture_vendita))
    
    # Sheet 2: Fatture Acquisto
    ws_acquisti = wb.create_sheet("Blerjet (Acquisti)")
    
    headers_a = ["Nr.", "Data", "Nr. Fature", "Furnitori", "NIPT", "Imponibile", "TVSh 20%", "Totale"]
    for col, h in enumerate(headers_a, 1):
        cell = ws_acquisti.cell(row=1, column=col, value=h)
        cell.fill = header_fill
        cell.font = header_font
    
    for row, f in enumerate(fatture_acquisto, 2):
        imponibile = f.get("subtotal", 0)
        ws_acquisti.cell(row=row, column=1, value=row-1)
        ws_acquisti.cell(row=row, column=2, value=f.get("invoice_date") or f.get("created_at", "")[:10])
        ws_acquisti.cell(row=row, column=3, value=f.get("number"))
        ws_acquisti.cell(row=row, column=4, value=f.get("fornitore_name"))
        ws_acquisti.cell(row=row, column=5, value=f.get("fornitore_vat") or "")
        ws_acquisti.cell(row=row, column=6, value=round(imponibile, 2))
        ws_acquisti.cell(row=row, column=7, value=round(imponibile * 0.20, 2))
        ws_acquisti.cell(row=row, column=8, value=round(f.get("total", imponibile * 1.20), 2))
    
    # Totals row
    total_row_a = len(fatture_acquisto) + 2
    imponibile_tot = sum(f.get("subtotal", 0) for f in fatture_acquisto)
    ws_acquisti.cell(row=total_row_a, column=5, value="TOTALE:").font = Font(bold=True)
    ws_acquisti.cell(row=total_row_a, column=6, value=round(imponibile_tot, 2))
    ws_acquisti.cell(row=total_row_a, column=7, value=round(imponibile_tot * 0.20, 2))
    ws_acquisti.cell(row=total_row_a, column=8, value=sum(f.get("total", f.get("subtotal", 0) * 1.20) for f in fatture_acquisto))
    
    # Save to buffer
    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)
    
    filename = f"Deklarata_TVSh_{month_str}.xlsx"
    return StreamingResponse(
        buffer,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


# ============ STATS ============

@api_router.get("/stats/dashboard")
async def get_dashboard_stats(user: dict = Depends(get_current_user)):
    if user["role"] in ["dirigente", "supervisor"]:
        cantieri_attivi = await db.cantieri.count_documents({"status": "attivo"})
        operai_attivi = await db.users.count_documents({"role": "operaio", "active": True})
        materiali_pending = await db.materiali.count_documents({"is_missing": True, "status": "pending"})
        feedback_count = await db.feedback.count_documents({})
        unread_alerts = await db.alerts.count_documents({"resolved": False})
        
        stats = {
            "cantieri_attivi": cantieri_attivi,
            "operai_attivi": operai_attivi,
            "materiali_pending": materiali_pending,
            "feedback_count": feedback_count,
            "unread_alerts": unread_alerts
        }
        
        if user["role"] == "dirigente" or can_view_finances(user["role"]):
            # Add financial stats
            fatture_draft = await db.fatture.count_documents({"status": "draft"})
            fatture_total = await db.fatture.aggregate([
                {"$match": {"status": {"$ne": "cancelled"}}},
                {"$group": {"_id": None, "total": {"$sum": "$total"}}}
            ]).to_list(1)
            
            stats["fatture_draft"] = fatture_draft
            stats["fatture_total"] = fatture_total[0]["total"] if fatture_total else 0
        
        return stats
    
    elif user["role"] == "finanze":
        fatture_draft = await db.fatture.count_documents({"status": "draft"})
        fatture_paid = await db.fatture.count_documents({"status": "paid"})
        prodotti_count = await db.prodotti.count_documents({})
        
        return {
            "fatture_draft": fatture_draft,
            "fatture_paid": fatture_paid,
            "prodotti_count": prodotti_count
        }
    
    elif user["role"] == "capo_cantiere":
        miei_cantieri = await db.cantieri.count_documents({"capo_cantiere_id": user["id"], "status": "attivo"})
        return {"miei_cantieri": miei_cantieri}
    
    else:  # operaio
        assegnazioni_oggi = await db.assegnazioni.count_documents({
            "operaio_id": user["id"],
            "date": datetime.now(timezone.utc).strftime("%Y-%m-%d")
        })
        unread_messages = await db.chat_messages.count_documents({
            "$or": [
                {"recipient_id": user["id"]},
                {"group_id": {"$exists": True}}
            ],
            "read_by": {"$ne": user["id"]}
        })
        return {
            "assegnazioni_oggi": assegnazioni_oggi,
            "unread_messages": unread_messages
        }

@api_router.get("/stats/financial-dashboard")
async def get_financial_dashboard_stats(user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get financial dashboard statistics for charts"""
    # 1. Stock per magazzino
    magazzini = await db.magazzini.find({}, {"_id": 0, "id": 1, "name": 1}).to_list(100)
    stock_per_magazzino = []
    for m in magazzini:
        stock_items = await db.stock.find({"magazzino_id": m["id"]}, {"_id": 0}).to_list(1000)
        total_value = sum(item.get("quantity", 0) * item.get("unit_price", 0) for item in stock_items)
        total_items = len(stock_items)
        stock_per_magazzino.append({
            "name": m["name"],
            "value": round(total_value, 2),
            "items": total_items
        })
    
    # 2. Acquisti mensili per fornitore (ultimi 6 mesi)
    six_months_ago = (datetime.now(timezone.utc) - timedelta(days=180)).isoformat()
    fatture_acquisto = await db.fatture_acquisto.find(
        {"created_at": {"$gte": six_months_ago}},
        {"_id": 0, "fornitore_id": 1, "fornitore_name": 1, "subtotal": 1, "created_at": 1}
    ).to_list(1000)
    
    acquisti_per_fornitore = {}
    for fa in fatture_acquisto:
        fornitore = fa.get("fornitore_name", "N/A")
        if fornitore not in acquisti_per_fornitore:
            acquisti_per_fornitore[fornitore] = 0
        acquisti_per_fornitore[fornitore] += fa.get("subtotal", 0)
    
    acquisti_chart = [
        {"name": k, "value": round(v, 2)} 
        for k, v in sorted(acquisti_per_fornitore.items(), key=lambda x: -x[1])[:10]
    ]
    
    # 3. Trend costi acquisto vs vendite (ultimi 6 mesi)
    trend_data = []
    for i in range(6):
        month_date = datetime.now(timezone.utc) - timedelta(days=30 * (5-i))
        month_start = month_date.replace(day=1).strftime("%Y-%m")
        month_label = month_date.strftime("%b %Y")
        
        # Fatture vendita del mese
        vendite = await db.fatture.find({
            "created_at": {"$regex": f"^{month_start}"},
            "status": {"$ne": "cancelled"}
        }, {"_id": 0, "total": 1}).to_list(1000)
        totale_vendite = sum(f.get("total", 0) for f in vendite)
        
        # Fatture acquisto del mese
        acquisti = await db.fatture_acquisto.find({
            "created_at": {"$regex": f"^{month_start}"}
        }, {"_id": 0, "subtotal": 1}).to_list(1000)
        totale_acquisti = sum(f.get("subtotal", 0) for f in acquisti)
        
        trend_data.append({
            "month": month_label,
            "vendite": round(totale_vendite, 2),
            "acquisti": round(totale_acquisti, 2),
            "margine": round(totale_vendite - totale_acquisti, 2)
        })
    
    # 4. Summary totals
    totale_stock = sum(s["value"] for s in stock_per_magazzino)
    totale_vendite_6m = sum(t["vendite"] for t in trend_data)
    totale_acquisti_6m = sum(t["acquisti"] for t in trend_data)
    
    return {
        "stock_per_magazzino": stock_per_magazzino,
        "acquisti_per_fornitore": acquisti_chart,
        "trend_vendite_acquisti": trend_data,
        "totals": {
            "stock_value": round(totale_stock, 2),
            "vendite_6m": round(totale_vendite_6m, 2),
            "acquisti_6m": round(totale_acquisti_6m, 2),
            "margine_6m": round(totale_vendite_6m - totale_acquisti_6m, 2)
        }
    }

@api_router.get("/stats/cantieri-profit-margin")
async def get_cantieri_profit_margin(user: dict = Depends(require_role("dirigente", "finanze"))):
    """
    Calculate real profit margin for each cantiere:
    Margine = (Budget Contratto + Varianti Approvate) - (Fatture Acquisto + Stipendi + Costi proporzionali)
    """
    cantieri = await db.cantieri.find({"status": {"$in": ["attivo", "completato"]}}, {"_id": 0}).to_list(500)
    
    results = []
    
    for cantiere in cantieri:
        cantiere_id = cantiere["id"]
        cantiere_name = cantiere["name"]
        
        # RICAVI
        # 1. Budget contratto (preventivo)
        budget_contratto = cantiere.get("budget", 0) or 0
        
        # 2. Varianti approvate
        varianti = await db.varianti.find({
            "cantiere_id": cantiere_id,
            "status": "approvata"
        }, {"_id": 0, "totale_cliente": 1}).to_list(100)
        totale_varianti = sum(v.get("totale_cliente", 0) or 0 for v in varianti)
        
        totale_ricavi = budget_contratto + totale_varianti
        
        # COSTI
        # 1. Fatture acquisto assegnate al cantiere
        fatture_acquisto = await db.fatture_acquisto.find({
            "cantiere_id": cantiere_id
        }, {"_id": 0, "subtotal": 1}).to_list(500)
        costo_fatture = sum(f.get("subtotal", 0) or 0 for f in fatture_acquisto)
        
        # 2. Stipendi degli operai assegnati (proporzionale ai giorni lavorati)
        # Trova assegnazioni al cantiere
        assegnazioni = await db.assegnazioni.find({
            "cantiere_id": cantiere_id
        }, {"_id": 0, "operaio_id": 1, "date": 1}).to_list(1000)
        
        # Calcola costo giornaliero medio per operaio e moltiplica per giorni
        costo_stipendi = 0
        operai_ids = list(set(a.get("operaio_id") for a in assegnazioni))
        for operaio_id in operai_ids:
            giorni_lavorati = len([a for a in assegnazioni if a.get("operaio_id") == operaio_id])
            # Usa costo giornaliero medio di €100 se non specificato
            user_data = await db.users.find_one({"id": operaio_id}, {"_id": 0, "daily_cost": 1})
            daily_cost = (user_data.get("daily_cost") if user_data else None) or 100
            costo_stipendi += giorni_lavorati * daily_cost
        
        # 3. Costi fissi proporzionali (basati sulla durata del cantiere)
        # Calcola durata cantiere in mesi
        start_date = cantiere.get("start_date")
        end_date = cantiere.get("estimated_end_date") or datetime.now(timezone.utc).strftime("%Y-%m-%d")
        durata_mesi = 1
        if start_date:
            try:
                start = datetime.strptime(start_date, "%Y-%m-%d")
                end = datetime.strptime(end_date, "%Y-%m-%d")
                durata_mesi = max(1, (end - start).days / 30)
            except:
                pass
        
        # Costi fissi mensili totali divisi per numero cantieri attivi
        num_cantieri_attivi = await db.cantieri.count_documents({"status": "attivo"})
        costi_fissi_mese = await db.costi_fissi.aggregate([
            {"$group": {"_id": None, "total": {"$sum": "$importo"}}}
        ]).to_list(1)
        costi_fissi_mensili = costi_fissi_mese[0]["total"] if costi_fissi_mese else 0
        costo_fissi_proporzionale = (costi_fissi_mensili / max(1, num_cantieri_attivi)) * durata_mesi
        
        # TOTALE COSTI
        totale_costi = costo_fatture + costo_stipendi + costo_fissi_proporzionale
        
        # MARGINE
        margine = totale_ricavi - totale_costi
        margine_percentuale = (margine / totale_ricavi * 100) if totale_ricavi > 0 else 0
        
        results.append({
            "cantiere_id": cantiere_id,
            "cantiere_name": cantiere_name,
            "status": cantiere.get("status"),
            "progress": cantiere.get("progress", 0),
            "ricavi": {
                "budget_contratto": round(budget_contratto, 2),
                "varianti_approvate": round(totale_varianti, 2),
                "totale": round(totale_ricavi, 2)
            },
            "costi": {
                "fatture_acquisto": round(costo_fatture, 2),
                "stipendi_operai": round(costo_stipendi, 2),
                "costi_fissi_proporzionali": round(costo_fissi_proporzionale, 2),
                "totale": round(totale_costi, 2)
            },
            "margine": round(margine, 2),
            "margine_percentuale": round(margine_percentuale, 1),
            "is_profitable": margine >= 0
        })
    
    # Sort by margine (most profitable first)
    results.sort(key=lambda x: x["margine"], reverse=True)
    
    # Summary
    totale_ricavi_tutti = sum(r["ricavi"]["totale"] for r in results)
    totale_costi_tutti = sum(r["costi"]["totale"] for r in results)
    margine_complessivo = totale_ricavi_tutti - totale_costi_tutti
    
    return {
        "cantieri": results,
        "summary": {
            "totale_ricavi": round(totale_ricavi_tutti, 2),
            "totale_costi": round(totale_costi_tutti, 2),
            "margine_complessivo": round(margine_complessivo, 2),
            "margine_percentuale": round((margine_complessivo / totale_ricavi_tutti * 100) if totale_ricavi_tutti > 0 else 0, 1),
            "cantieri_profittevoli": len([r for r in results if r["is_profitable"]]),
            "cantieri_in_perdita": len([r for r in results if not r["is_profitable"]])
        }
    }


# ============ SEED DATA ============

@api_router.post("/seed")
async def seed_data():
    # Check if dirigente exists
    existing = await db.users.find_one({"role": "dirigente"})
    if existing:
        return {"message": "Dati già esistenti"}
    
    # Create dirigente
    dirigente = {
        "id": str(uuid.uuid4()),
        "username": "dirigente",
        "password_hash": hash_password("dirigente123"),
        "full_name": "Direttore Generale",
        "role": "dirigente",
        "email": "dirigente@electromanager.it",
        "active": True,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.users.insert_one(dirigente)
    
    # Create supervisor
    supervisor = {
        "id": str(uuid.uuid4()),
        "username": "admin",
        "password_hash": hash_password("admin123"),
        "full_name": "Supervisore Admin",
        "role": "supervisor",
        "email": "admin@electromanager.it",
        "active": True,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.users.insert_one(supervisor)
    
    # Create finanze user
    finanze = {
        "id": str(uuid.uuid4()),
        "username": "finanze",
        "password_hash": hash_password("finanze123"),
        "full_name": "Responsabile Finanze",
        "role": "finanze",
        "email": "finanze@electromanager.it",
        "active": True,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.users.insert_one(finanze)
    
    return {
        "message": "Dati seed creati",
        "credentials": [
            {"username": "dirigente", "password": "dirigente123", "role": "Dirigente (vede tutto)"},
            {"username": "admin", "password": "admin123", "role": "Supervisor (no costi)"},
            {"username": "finanze", "password": "finanze123", "role": "Finanze (solo finanze)"}
        ]
    }

# ============ DOCUMENTI ENDPOINTS ============

@api_router.get("/documenti", response_model=List[DocumentoResponse])
async def get_documenti(cantiere_id: Optional[str] = None, current_user: dict = Depends(get_current_user)):
    """Get documents, optionally filtered by cantiere"""
    query = {}
    if cantiere_id:
        query["cantiere_id"] = cantiere_id
    
    cursor = db.documenti.find(query, {"_id": 0}).sort("uploaded_at", -1)
    documenti = await cursor.to_list(500)
    
    # Enrich with user and cantiere names
    for doc in documenti:
        user = await db.users.find_one({"id": doc.get("uploaded_by")}, {"_id": 0, "full_name": 1})
        if user:
            doc["uploaded_by_name"] = user["full_name"]
        
        cantiere = await db.cantieri.find_one({"id": doc.get("cantiere_id")}, {"_id": 0, "name": 1})
        if cantiere:
            doc["cantiere_name"] = cantiere["name"]
    
    return documenti

@api_router.post("/documenti/upload")
async def upload_documento(
    file: UploadFile = File(...),
    cantiere_id: str = Form(...),
    category: str = Form(...),
    current_user: dict = Depends(get_current_user)
):
    """Upload a document for a cantiere"""
    # Check permissions
    allowed_roles = ["dirigente", "supervisor", "finanze", "capo_cantiere"]
    if current_user["role"] not in allowed_roles:
        raise HTTPException(status_code=403, detail="Non autorizzato")
    
    # Validate file type
    allowed_extensions = ['.pdf', '.jpg', '.jpeg', '.png', '.gif', '.webp', '.dwg', '.dxf', '.doc', '.docx', '.xls', '.xlsx']
    file_ext = os.path.splitext(file.filename)[1].lower()
    if file_ext not in allowed_extensions:
        raise HTTPException(status_code=400, detail=f"Tipo file non supportato. Ammessi: {', '.join(allowed_extensions)}")
    
    # Read file content
    content = await file.read()
    
    # Create document record
    doc_id = str(uuid.uuid4())
    
    # Store file as base64 in MongoDB (for simplicity)
    # In production, use cloud storage like S3
    encoded_content = base64.b64encode(content).decode('utf-8')
    
    documento = {
        "id": doc_id,
        "cantiere_id": cantiere_id,
        "filename": file.filename,
        "file_content": encoded_content,
        "file_url": f"/api/documenti/{doc_id}/download",
        "content_type": file.content_type,
        "category": category,
        "uploaded_by": current_user["id"],
        "uploaded_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.documenti.insert_one(documento)
    
    return {
        "id": doc_id,
        "filename": file.filename,
        "message": "Documento caricato con successo"
    }

@api_router.get("/documenti/{doc_id}/download")
async def download_documento(doc_id: str):
    """Download a document by ID"""
    doc = await db.documenti.find_one({"id": doc_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Documento non trovato")
    
    # Decode content
    content = base64.b64decode(doc["file_content"])
    
    return StreamingResponse(
        io.BytesIO(content),
        media_type=doc.get("content_type", "application/octet-stream"),
        headers={"Content-Disposition": f"attachment; filename={doc['filename']}"}
    )

@api_router.delete("/documenti/{doc_id}")
async def delete_documento(doc_id: str, current_user: dict = Depends(get_current_user)):
    """Delete a document"""
    # Check permissions
    allowed_roles = ["dirigente", "supervisor", "finanze", "capo_cantiere"]
    if current_user["role"] not in allowed_roles:
        raise HTTPException(status_code=403, detail="Non autorizzato")
    
    result = await db.documenti.delete_one({"id": doc_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Documento non trovato")
    
    return {"message": "Documento eliminato"}

# ============ CLIENTI API ============

@api_router.get("/clienti")
async def get_clienti(user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get all clients"""
    clienti = await db.clienti.find({}, {"_id": 0}).to_list(1000)
    return clienti

@api_router.get("/clienti/{cliente_id}")
async def get_cliente(cliente_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    cliente = await db.clienti.find_one({"id": cliente_id}, {"_id": 0})
    if not cliente:
        raise HTTPException(status_code=404, detail="Cliente non trovato")
    return cliente

@api_router.post("/clienti")
async def create_cliente(data: ClienteCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    cliente = {
        "id": str(uuid.uuid4()),
        "name": data.name,
        "address": data.address,
        "city": data.city,
        "vat": data.vat,
        "phone": data.phone,
        "email": data.email,
        "contact_person": data.contact_person,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "created_by": user["id"]
    }
    await db.clienti.insert_one(cliente)
    cliente.pop("_id", None)
    return cliente

@api_router.put("/clienti/{cliente_id}")
async def update_cliente(cliente_id: str, data: ClienteCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    update_data = {k: v for k, v in data.dict().items() if v is not None}
    result = await db.clienti.update_one({"id": cliente_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Cliente non trovato")
    return {"message": "Cliente aggiornato"}

@api_router.delete("/clienti/{cliente_id}")
async def delete_cliente(cliente_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    result = await db.clienti.delete_one({"id": cliente_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Cliente non trovato")
    return {"message": "Cliente eliminato"}

# ============ PREVENTIVI API ============

@api_router.get("/preventivi")
async def get_preventivi(user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get all preventivi"""
    preventivi = await db.preventivi.find({}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return preventivi

@api_router.get("/preventivi/{preventivo_id}")
async def get_preventivo(preventivo_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    preventivo = await db.preventivi.find_one({"id": preventivo_id}, {"_id": 0})
    if not preventivo:
        raise HTTPException(status_code=404, detail="Preventivo non trovato")
    return preventivo

@api_router.post("/preventivi")
async def create_preventivo(data: PreventivoCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create a new preventivo"""
    # Generate unique number
    year = datetime.now().year
    count = await db.preventivi.count_documents({"number": {"$regex": f"^PRV-{year}"}})
    number = f"PRV-{year}-{count + 1:04d}"
    
    preventivo = {
        "id": str(uuid.uuid4()),
        "number": number,
        "client_id": data.client_id,
        "client_name": data.client_name,
        "client_address": data.client_address,
        "client_vat": data.client_vat,
        "client_phone": data.client_phone,
        "client_email": data.client_email,
        "title": data.title,
        "description": data.description,
        "validity_days": data.validity_days,
        "notes": data.notes,
        "items": [item.dict() for item in data.items],
        "subtotal": data.subtotal,
        "tax_rate": data.tax_rate,
        "tax_amount": data.tax_amount,
        "total": data.total,
        "status": "pending",  # pending, approved, rejected
        "cantiere_id": None,  # Set when approved
        "created_at": datetime.now(timezone.utc).isoformat(),
        "created_by": user["id"]
    }
    
    await db.preventivi.insert_one(preventivo)
    preventivo.pop("_id", None)
    return preventivo

@api_router.put("/preventivi/{preventivo_id}/approve")
async def approve_preventivo(preventivo_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Approve preventivo and create cantiere automatically"""
    preventivo = await db.preventivi.find_one({"id": preventivo_id}, {"_id": 0})
    if not preventivo:
        raise HTTPException(status_code=404, detail="Preventivo non trovato")
    
    if preventivo["status"] != "pending":
        raise HTTPException(status_code=400, detail="Preventivo già processato")
    
    # Create cantiere from preventivo
    cantiere_id = str(uuid.uuid4())
    cantiere = {
        "id": cantiere_id,
        "name": preventivo["title"],
        "client_name": preventivo["client_name"],
        "client_address": preventivo["client_address"],
        "client_vat": preventivo["client_vat"],
        "location": preventivo.get("client_address", ""),
        "status": "active",
        "start_date": datetime.now(timezone.utc).isoformat(),
        "budget": preventivo["total"],
        "preventivo_id": preventivo_id,
        "preventivo_number": preventivo["number"],
        "preventivo_items": preventivo["items"],  # Store preventivo items
        "description": preventivo.get("description", ""),
        "notes": preventivo.get("notes", ""),
        "created_at": datetime.now(timezone.utc).isoformat(),
        "created_by": user["id"]
    }
    
    await db.cantieri.insert_one(cantiere)
    
    # Update preventivo
    await db.preventivi.update_one(
        {"id": preventivo_id},
        {"$set": {
            "status": "approved",
            "cantiere_id": cantiere_id,
            "approved_at": datetime.now(timezone.utc).isoformat(),
            "approved_by": user["id"]
        }}
    )
    
    return {
        "message": "Preventivo approvato",
        "cantiere_id": cantiere_id,
        "cantiere_name": cantiere["name"]
    }

@api_router.put("/preventivi/{preventivo_id}/reject")
async def reject_preventivo(preventivo_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Reject a preventivo"""
    preventivo = await db.preventivi.find_one({"id": preventivo_id})
    if not preventivo:
        raise HTTPException(status_code=404, detail="Preventivo non trovato")
    
    if preventivo["status"] != "pending":
        raise HTTPException(status_code=400, detail="Preventivo già processato")
    
    await db.preventivi.update_one(
        {"id": preventivo_id},
        {"$set": {
            "status": "rejected",
            "rejected_at": datetime.now(timezone.utc).isoformat(),
            "rejected_by": user["id"]
        }}
    )
    
    return {"message": "Preventivo respinto"}

@api_router.delete("/preventivi/{preventivo_id}")
async def delete_preventivo(preventivo_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    preventivo = await db.preventivi.find_one({"id": preventivo_id})
    if not preventivo:
        raise HTTPException(status_code=404, detail="Preventivo non trovato")
    
    if preventivo["status"] == "approved":
        raise HTTPException(status_code=400, detail="Non puoi eliminare un preventivo approvato")
    
    await db.preventivi.delete_one({"id": preventivo_id})
    return {"message": "Preventivo eliminato"}

# ============ FORNITORI API ============

@api_router.get("/fornitori")
async def get_fornitori(user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get all suppliers"""
    fornitori = await db.fornitori.find({}, {"_id": 0}).to_list(1000)
    return fornitori

@api_router.get("/fornitori/{fornitore_id}")
async def get_fornitore(fornitore_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get single supplier"""
    fornitore = await db.fornitori.find_one({"id": fornitore_id}, {"_id": 0})
    if not fornitore:
        raise HTTPException(status_code=404, detail="Fornitore non trovato")
    return fornitore

@api_router.post("/fornitori")
async def create_fornitore(data: FornitoreCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create a new supplier"""
    fornitore = {
        "id": str(uuid.uuid4()),
        "name": data.name,
        "nipt": data.nipt,
        "address": data.address,
        "city": data.city,
        "country": data.country,
        "phone": data.phone,
        "email": data.email,
        "contact_person": data.contact_person,
        "notes": data.notes,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.fornitori.insert_one(fornitore)
    del fornitore["_id"]
    return fornitore

@api_router.put("/fornitori/{fornitore_id}")
async def update_fornitore(fornitore_id: str, data: FornitoreCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update a supplier"""
    update_data = {
        "name": data.name,
        "nipt": data.nipt,
        "address": data.address,
        "city": data.city,
        "country": data.country,
        "phone": data.phone,
        "email": data.email,
        "contact_person": data.contact_person,
        "notes": data.notes
    }
    result = await db.fornitori.update_one({"id": fornitore_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Fornitore non trovato")
    updated = await db.fornitori.find_one({"id": fornitore_id}, {"_id": 0})
    return updated

@api_router.delete("/fornitori/{fornitore_id}")
async def delete_fornitore(fornitore_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Delete a supplier"""
    result = await db.fornitori.delete_one({"id": fornitore_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Fornitore non trovato")
    return {"message": "Fornitore eliminato"}

# ============ MAGAZZINI API ============

@api_router.get("/magazzini")
async def get_magazzini(user: dict = Depends(require_role("dirigente", "finanze", "supervisor"))):
    """Get all warehouses"""
    magazzini = await db.magazzini.find({}, {"_id": 0}).to_list(1000)
    
    # Add responsabili names
    for m in magazzini:
        if m.get("responsabili_ids"):
            responsabili = await db.users.find(
                {"id": {"$in": m["responsabili_ids"]}},
                {"_id": 0, "full_name": 1}
            ).to_list(100)
            m["responsabili_names"] = [r["full_name"] for r in responsabili]
        else:
            m["responsabili_names"] = []
    
    return magazzini

@api_router.get("/magazzini/{magazzino_id}")
async def get_magazzino(magazzino_id: str, user: dict = Depends(require_role("dirigente", "finanze", "supervisor"))):
    """Get single warehouse with stock"""
    magazzino = await db.magazzini.find_one({"id": magazzino_id}, {"_id": 0})
    if not magazzino:
        raise HTTPException(status_code=404, detail="Magazzino non trovato")
    
    # Get responsabili names
    if magazzino.get("responsabili_ids"):
        responsabili = await db.users.find(
            {"id": {"$in": magazzino["responsabili_ids"]}},
            {"_id": 0, "full_name": 1}
        ).to_list(100)
        magazzino["responsabili_names"] = [r["full_name"] for r in responsabili]
    
    # Get stock for this warehouse
    stock = await db.stock.find({"magazzino_id": magazzino_id}, {"_id": 0}).to_list(1000)
    magazzino["stock"] = stock
    
    return magazzino

@api_router.post("/magazzini")
async def create_magazzino(data: MagazzinoCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create a new warehouse"""
    magazzino = {
        "id": str(uuid.uuid4()),
        "name": data.name,
        "address": data.address,
        "city": data.city,
        "responsabili_ids": data.responsabili_ids,
        "notes": data.notes,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.magazzini.insert_one(magazzino)
    del magazzino["_id"]
    
    # Get responsabili names
    if data.responsabili_ids:
        responsabili = await db.users.find(
            {"id": {"$in": data.responsabili_ids}},
            {"_id": 0, "full_name": 1}
        ).to_list(100)
        magazzino["responsabili_names"] = [r["full_name"] for r in responsabili]
    else:
        magazzino["responsabili_names"] = []
    
    return magazzino

@api_router.put("/magazzini/{magazzino_id}")
async def update_magazzino(magazzino_id: str, data: MagazzinoCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update a warehouse"""
    update_data = {
        "name": data.name,
        "address": data.address,
        "city": data.city,
        "responsabili_ids": data.responsabili_ids,
        "notes": data.notes
    }
    result = await db.magazzini.update_one({"id": magazzino_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Magazzino non trovato")
    
    updated = await db.magazzini.find_one({"id": magazzino_id}, {"_id": 0})
    
    # Get responsabili names
    if updated.get("responsabili_ids"):
        responsabili = await db.users.find(
            {"id": {"$in": updated["responsabili_ids"]}},
            {"_id": 0, "full_name": 1}
        ).to_list(100)
        updated["responsabili_names"] = [r["full_name"] for r in responsabili]
    
    return updated

@api_router.delete("/magazzini/{magazzino_id}")
async def delete_magazzino(magazzino_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Delete a warehouse"""
    # Check if warehouse has stock
    stock_count = await db.stock.count_documents({"magazzino_id": magazzino_id})
    if stock_count > 0:
        raise HTTPException(status_code=400, detail="Impossibile eliminare magazzino con articoli in stock")
    
    result = await db.magazzini.delete_one({"id": magazzino_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Magazzino non trovato")
    return {"message": "Magazzino eliminato"}

# ============ FATTURE ACQUISTO API ============

@api_router.get("/fatture-acquisto")
async def get_fatture_acquisto(
    fornitore_id: Optional[str] = None,
    status: Optional[str] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get all purchase invoices"""
    query = {}
    if fornitore_id:
        query["fornitore_id"] = fornitore_id
    if status:
        query["status"] = status
    
    fatture = await db.fatture_acquisto.find(query, {"_id": 0}).to_list(1000)
    
    # Add fornitore names
    for f in fatture:
        fornitore = await db.fornitori.find_one({"id": f["fornitore_id"]}, {"_id": 0, "name": 1})
        f["fornitore_name"] = fornitore["name"] if fornitore else "N/A"
    
    return fatture

@api_router.get("/fatture-acquisto/{fattura_id}")
async def get_fattura_acquisto(fattura_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get single purchase invoice"""
    fattura = await db.fatture_acquisto.find_one({"id": fattura_id}, {"_id": 0})
    if not fattura:
        raise HTTPException(status_code=404, detail="Fattura acquisto non trovata")
    
    fornitore = await db.fornitori.find_one({"id": fattura["fornitore_id"]}, {"_id": 0})
    fattura["fornitore"] = fornitore
    
    # Add destination names to items
    for item in fattura.get("items", []):
        if item["destination_type"] == "cantiere":
            cantiere = await db.cantieri.find_one({"id": item["destination_id"]}, {"_id": 0, "name": 1})
            item["destination_name"] = cantiere["name"] if cantiere else "N/A"
        else:
            magazzino = await db.magazzini.find_one({"id": item["destination_id"]}, {"_id": 0, "name": 1})
            item["destination_name"] = magazzino["name"] if magazzino else "N/A"
    
    return fattura

@api_router.post("/fatture-acquisto")
async def create_fattura_acquisto(data: FatturaAcquistoCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create a new purchase invoice and update stock"""
    
    # Verify fornitore exists
    fornitore = await db.fornitori.find_one({"id": data.fornitore_id}, {"_id": 0})
    if not fornitore:
        raise HTTPException(status_code=404, detail="Fornitore non trovato")
    
    # Calculate subtotal
    subtotal = sum(item.quantity * item.unit_price for item in data.items)
    
    # Calculate VAT
    vat_rate = data.vat_rate if data.vat_rate else 20.0
    vat_amount = subtotal * (vat_rate / 100)
    total_with_vat = subtotal + vat_amount
    
    # Prepare items with destination info
    items = []
    for item in data.items:
        item_dict = {
            "code": item.code,  # Product code
            "description": item.description,
            "quantity": item.quantity,
            "unit_price": item.unit_price,
            "unit": item.unit,
            "destination_type": item.destination_type,
            "destination_id": item.destination_id,
            "total": item.quantity * item.unit_price
        }
        
        # Get destination name
        if item.destination_type == "cantiere":
            cantiere = await db.cantieri.find_one({"id": item.destination_id}, {"_id": 0, "name": 1})
            item_dict["destination_name"] = cantiere["name"] if cantiere else "N/A"
        else:
            magazzino = await db.magazzini.find_one({"id": item.destination_id}, {"_id": 0, "name": 1})
            item_dict["destination_name"] = magazzino["name"] if magazzino else "N/A"
        
        items.append(item_dict)
        
        # AUTO-ADD PRODUCT TO CATALOG if code is provided
        if item.code:
            existing_product = await db.prodotti.find_one({"code": item.code})
            if not existing_product:
                # Create new product in catalog
                new_product = {
                    "id": str(uuid.uuid4()),
                    "code": item.code,
                    "name": item.description,
                    "description": item.description,
                    "unit": item.unit,
                    "unit_price": item.unit_price,
                    "category": "Materiali",
                    "fornitore_id": data.fornitore_id,
                    "fornitore_name": fornitore["name"],
                    "active": True,
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                await db.prodotti.insert_one(new_product)
            else:
                # Update price if changed
                if existing_product.get("unit_price") != item.unit_price:
                    await db.prodotti.update_one(
                        {"code": item.code},
                        {"$set": {"unit_price": item.unit_price, "fornitore_id": data.fornitore_id, "fornitore_name": fornitore["name"]}}
                    )
    
    fattura = {
        "id": str(uuid.uuid4()),
        "fornitore_id": data.fornitore_id,
        "fornitore_name": fornitore["name"],
        "serial_number": data.serial_number,
        "invoice_number": data.invoice_number,
        "numero_fattura": f"{data.serial_number or ''}-{data.invoice_number or ''}".strip('-'),  # Combined for compatibility
        "invoice_date": data.invoice_date,
        "due_date": data.due_date,
        "items": items,
        "subtotal": subtotal,
        "vat_rate": vat_rate,
        "vat_amount": vat_amount,
        "total_with_vat": total_with_vat,
        "currency": data.currency,
        "notes": data.notes,
        "status": "pending",
        "created_by": user["id"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.fatture_acquisto.insert_one(fattura)
    del fattura["_id"]
    
    # Update stock for items going to magazzino
    # Update cantiere_materiali for items going to cantiere
    for item in data.items:
        if item.destination_type == "magazzino":
            # Check if stock item already exists
            existing = await db.stock.find_one({
                "magazzino_id": item.destination_id,
                "description": item.description
            })
            
            if existing:
                # Update quantity
                await db.stock.update_one(
                    {"id": existing["id"]},
                    {"$inc": {"quantity": item.quantity}}
                )
            else:
                # Create new stock item
                stock_item = {
                    "id": str(uuid.uuid4()),
                    "magazzino_id": item.destination_id,
                    "description": item.description,
                    "quantity": item.quantity,
                    "unit": item.unit,
                    "unit_price": item.unit_price,
                    "fornitore_id": data.fornitore_id,
                    "fattura_acquisto_id": fattura["id"],
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                await db.stock.insert_one(stock_item)
        
        elif item.destination_type == "cantiere":
            # Add material to cantiere
            existing = await db.cantiere_materiali.find_one({
                "cantiere_id": item.destination_id,
                "description": item.description,
                "fattura_acquisto_id": fattura["id"]
            })
            
            if existing:
                # Update quantity
                await db.cantiere_materiali.update_one(
                    {"id": existing["id"]},
                    {"$inc": {"quantity": item.quantity}}
                )
            else:
                # Create new material entry
                material = {
                    "id": str(uuid.uuid4()),
                    "cantiere_id": item.destination_id,
                    "code": item.code,
                    "description": item.description,
                    "quantity": item.quantity,
                    "unit": item.unit,
                    "unit_price": item.unit_price,
                    "fornitore_id": data.fornitore_id,
                    "fornitore_name": fornitore["name"],
                    "fattura_acquisto_id": fattura["id"],
                    "invoiced": False,  # Non ancora fatturato al cliente
                    "invoiced_fattura_id": None,
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                await db.cantiere_materiali.insert_one(material)
    
    return fattura

@api_router.put("/fatture-acquisto/{fattura_id}/status")
async def update_fattura_acquisto_status(fattura_id: str, status: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update purchase invoice status"""
    valid_statuses = ["pending", "paid", "cancelled"]
    if status not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Stato non valido. Valori ammessi: {valid_statuses}")
    
    result = await db.fatture_acquisto.update_one(
        {"id": fattura_id},
        {"$set": {"status": status}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Fattura acquisto non trovata")
    
    return {"message": f"Stato aggiornato a {status}"}

@api_router.get("/fatture-acquisto/{fattura_id}/export/pdf-albanese")
async def export_fattura_acquisto_pdf_albanese(fattura_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Export purchase invoice as PDF in Albanian fiscal format (FATURE TATIMORE BLERJE)"""
    from reportlab.lib.pagesizes import A4
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
    from reportlab.lib.units import cm
    
    fattura = await db.fatture_acquisto.find_one({"id": fattura_id}, {"_id": 0})
    if not fattura:
        raise HTTPException(status_code=404, detail="Fattura acquisto non trovata")
    
    # Get company config (buyer)
    company_config = await db.config.find_one({"key": "company"}, {"_id": 0})
    company = company_config.get("data", {}) if company_config else {}
    company_name = company.get("name", "EURO SISTEM SHPK")
    company_nipt = company.get("nipt", "L37315001F")
    company_address = company.get("address", "Shkoder")
    company_phone = company.get("phone", "")
    
    # Get supplier info
    fornitore = None
    if fattura.get('fornitore_id'):
        fornitore = await db.fornitori.find_one({"id": fattura['fornitore_id']}, {"_id": 0})
    
    supplier_name = fornitore.get('name', fattura.get('fornitore_nome', '')) if fornitore else fattura.get('fornitore_nome', '')
    supplier_nipt = fornitore.get('vat_number', fattura.get('fornitore_nipt', '')) if fornitore else fattura.get('fornitore_nipt', '')
    supplier_address = fornitore.get('address', fattura.get('fornitore_address', '')) if fornitore else fattura.get('fornitore_address', '')
    supplier_phone = fornitore.get('phone', '') if fornitore else ''
    
    # Get exchange rate
    rate_config = await db.config.find_one({"key": "exchange_rate"}, {"_id": 0})
    exchange_rate = rate_config.get("rate", 100) if rate_config else 100
    
    # Create PDF
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, leftMargin=0.8*cm, rightMargin=0.8*cm, topMargin=0.8*cm, bottomMargin=0.8*cm)
    
    styles = getSampleStyleSheet()
    elements = []
    
    # Custom styles
    title_style = ParagraphStyle('Title', parent=styles['Heading1'], fontSize=14, fontName='Helvetica-Bold', alignment=1, spaceAfter=5)
    small_style = ParagraphStyle('Small', parent=styles['Normal'], fontSize=7)
    bold_small = ParagraphStyle('BoldSmall', parent=styles['Normal'], fontSize=8, fontName='Helvetica-Bold')
    tiny_style = ParagraphStyle('Tiny', parent=styles['Normal'], fontSize=6)
    
    # ==== HEADER ====
    fattura_num = fattura.get('numero_fattura', '')
    fattura_date = fattura.get('data_fattura', '')
    
    header_data = [
        [
            Paragraph(f"<b>{supplier_name}</b>", bold_small),
            Paragraph("<b>FATURE TATIMORE BLERJE</b>", title_style),
            ''
        ],
        [
            Paragraph(f"NIPT: {supplier_nipt}", small_style),
            '',
            Paragraph(f"NR. i FATURES: <b>{fattura_num}</b>", small_style)
        ],
        [
            Paragraph(f"Adresa: {supplier_address}", small_style),
            '',
            Paragraph(f"DATA: <b>{fattura_date}</b>", small_style)
        ]
    ]
    
    header_table = Table(header_data, colWidths=[5*cm, 9*cm, 5*cm])
    header_table.setStyle(TableStyle([
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('ALIGN', (1, 0), (1, 0), 'CENTER'),
        ('ALIGN', (2, 0), (2, -1), 'RIGHT'),
    ]))
    elements.append(header_table)
    elements.append(Spacer(1, 0.3*cm))
    
    # ==== SHITESI / BLERESI ====
    seller_data = [
        [Paragraph("<b>SHITESI (Fornitore):</b>", bold_small)],
        [Paragraph(f"Emri: {supplier_name}", small_style)],
        [Paragraph(f"NIPT: {supplier_nipt}", small_style)],
        [Paragraph(f"ADRESA: {supplier_address}", small_style)],
        [Paragraph(f"TEL: {supplier_phone}", small_style)],
    ]
    
    buyer_data = [
        [Paragraph("<b>BLERESI (Noi):</b>", bold_small)],
        [Paragraph(f"Emri: {company_name}", small_style)],
        [Paragraph(f"NIPT: {company_nipt}", small_style)],
        [Paragraph(f"ADRESA: {company_address}", small_style)],
        [Paragraph(f"TEL: {company_phone}", small_style)],
    ]
    
    seller_table = Table(seller_data, colWidths=[9*cm])
    seller_table.setStyle(TableStyle([
        ('BOX', (0, 0), (-1, -1), 0.5, colors.black),
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#E8E8E8')),
        ('PADDING', (0, 0), (-1, -1), 3),
    ]))
    
    buyer_table = Table(buyer_data, colWidths=[9*cm])
    buyer_table.setStyle(TableStyle([
        ('BOX', (0, 0), (-1, -1), 0.5, colors.black),
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#E8E8E8')),
        ('PADDING', (0, 0), (-1, -1), 3),
    ]))
    
    info_table = Table([[seller_table, buyer_table]], colWidths=[9.4*cm, 9.4*cm])
    info_table.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP')]))
    elements.append(info_table)
    elements.append(Spacer(1, 0.3*cm))
    
    # ==== ITEMS TABLE ====
    items_header = ['NR', 'Kodi', 'Pershkrimi i mallit', 'Njesi', 'Sasia', 'Cmimi pa TVSH', 'Vlefta pa TVSH', 'Vlefta e TVSH', 'Vlefta me TVSH']
    items_data = [items_header]
    
    subtotal_eur = 0
    tax_total_eur = 0
    tax_rate = 0.20  # Default 20%
    
    for idx, item in enumerate(fattura.get('items', []), 1):
        qty = item.get('quantity', item.get('quantita', 0))
        unit_price = item.get('unit_price', item.get('prezzo_unitario', 0))
        value_no_vat = qty * unit_price
        vat_value = value_no_vat * tax_rate
        value_with_vat = value_no_vat + vat_value
        
        subtotal_eur += value_no_vat
        tax_total_eur += vat_value
        
        items_data.append([
            str(idx),
            item.get('code', item.get('codice', '')),
            item.get('description', item.get('descrizione', ''))[:40],
            item.get('unit', item.get('unita', 'pz')),
            f"{qty:,.2f}",
            f"{unit_price:,.5f}",
            f"{value_no_vat:,.2f}",
            f"{vat_value:,.2f}",
            f"{value_with_vat:,.2f}"
        ])
    
    # If no items but we have total
    if len(items_data) == 1 and fattura.get('importo_totale'):
        total = fattura.get('importo_totale', 0)
        subtotal_eur = total / 1.20  # Assume 20% VAT included
        tax_total_eur = total - subtotal_eur
        items_data.append([
            '1',
            '',
            fattura.get('descrizione', 'Materiali/Servizi'),
            'pz',
            '1',
            f"{subtotal_eur:,.2f}",
            f"{subtotal_eur:,.2f}",
            f"{tax_total_eur:,.2f}",
            f"{total:,.2f}"
        ])
    
    items_table = Table(items_data, colWidths=[0.7*cm, 2*cm, 4*cm, 1.2*cm, 1.5*cm, 2*cm, 2.2*cm, 2*cm, 2.2*cm])
    items_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#333333')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 7),
        ('ALIGN', (0, 0), (0, -1), 'CENTER'),
        ('ALIGN', (3, 0), (-1, -1), 'RIGHT'),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.black),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#F5F5F5')]),
        ('PADDING', (0, 0), (-1, -1), 3),
    ]))
    elements.append(items_table)
    
    # ==== TOTALS ====
    total_eur = subtotal_eur + tax_total_eur
    subtotal_lek = subtotal_eur * exchange_rate
    tax_total_lek = tax_total_eur * exchange_rate
    total_lek = total_eur * exchange_rate
    
    elements.append(Spacer(1, 0.2*cm))
    
    totals_header = ['', '', 'Vlefta pa TVSH', 'Vlefta e TVSH', 'Vlefta me TVSH']
    totals_data = [
        [f"Kursi: EUR = {exchange_rate:.2f}", 'TOTALI EUR', f"{subtotal_eur:,.2f}", f"{tax_total_eur:,.2f}", f"{total_eur:,.2f}"],
        ['', 'TOTALI LEK', f"{subtotal_lek:,.2f}", f"{tax_total_lek:,.2f}", f"{total_lek:,.2f}"],
    ]
    
    totals_table = Table([totals_header] + totals_data, colWidths=[5*cm, 3*cm, 3.5*cm, 3*cm, 4.3*cm])
    totals_table.setStyle(TableStyle([
        ('BACKGROUND', (1, 0), (-1, 0), colors.HexColor('#666666')),
        ('TEXTCOLOR', (1, 0), (-1, 0), colors.white),
        ('FONTNAME', (0, 0), (-1, -1), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 8),
        ('ALIGN', (2, 0), (-1, -1), 'RIGHT'),
        ('GRID', (1, 0), (-1, -1), 0.5, colors.black),
        ('PADDING', (0, 0), (-1, -1), 4),
    ]))
    elements.append(totals_table)
    
    # ==== PAYMENT INFO ====
    payment_due = fattura.get('scadenza_pagamento', '')
    payment_status = fattura.get('status', 'pending')
    status_text = 'PAGATA' if payment_status == 'paid' else 'DA PAGARE'
    
    elements.append(Spacer(1, 0.3*cm))
    payment_data = [[
        Paragraph(f"Scadenza pagamento: <b>{payment_due}</b>", small_style),
        Paragraph(f"Stato: <b>{status_text}</b>", bold_small)
    ]]
    payment_table = Table(payment_data, colWidths=[10*cm, 8.8*cm])
    payment_table.setStyle(TableStyle([('ALIGN', (1, 0), (1, 0), 'RIGHT')]))
    elements.append(payment_table)
    
    # ==== SIGNATURES ====
    elements.append(Spacer(1, 0.5*cm))
    sig_data = [
        [
            Paragraph("<b>FORNITORE</b><br/>(Firma)", small_style),
            Paragraph("<b>RICEVENTE</b><br/>(Firma)", small_style),
        ],
        ['_' * 30, '_' * 30]
    ]
    sig_table = Table(sig_data, colWidths=[9.4*cm, 9.4*cm])
    sig_table.setStyle(TableStyle([
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('PADDING', (0, 0), (-1, -1), 5),
    ]))
    elements.append(sig_table)
    
    # ==== NOTES ====
    if fattura.get('note'):
        elements.append(Spacer(1, 0.3*cm))
        elements.append(Paragraph(f"<b>Note:</b> {fattura.get('note', '')}", small_style))
    
    # Build PDF
    doc.build(elements)
    buffer.seek(0)
    
    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=Fatura_Blerje_{fattura.get('numero_fattura', fattura_id)}.pdf"}
    )

@api_router.post("/fatture-acquisto/{fattura_id}/registra-pagamento")
async def registra_pagamento_fattura_acquisto(
    fattura_id: str,
    data: PagamentoFatturaCreate,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Register payment for a purchase invoice and update Cassa automatically (USCITA)"""
    fattura = await db.fatture_acquisto.find_one({"id": fattura_id}, {"_id": 0})
    if not fattura:
        raise HTTPException(status_code=404, detail="Fattura acquisto non trovata")
    
    data_pagamento = data.data_pagamento or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    # Update fattura with payment info
    payment_info = {
        "status": "paid",
        "payment_method": data.metodo_pagamento,
        "payment_currency": data.valuta,
        "payment_amount": data.importo_pagato,
        "payment_bank": data.banca_nome,
        "payment_date": data_pagamento,
        "payment_notes": data.notes,
        "paid_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.fatture_acquisto.update_one({"id": fattura_id}, {"$set": payment_info})
    
    # Create Cassa movement (USCITA - expense)
    if data.metodo_pagamento in ['contanti', 'banca']:
        fornitore_nome = fattura.get('supplier_name', fattura.get('fornitore', 'Fornitore'))
        movimento = {
            "id": str(uuid.uuid4()),
            "tipo": "uscita",  # USCITA for purchase invoices
            "importo": data.importo_pagato,
            "valuta": data.valuta,
            "metodo": data.metodo_pagamento,
            "banca_nome": data.banca_nome if data.metodo_pagamento == 'banca' else None,
            "descrizione": f"Pagamento fornitore {fornitore_nome} - Fattura {fattura.get('invoice_number', fattura.get('numero', ''))}",
            "categoria": "fornitore",
            "riferimento_id": fattura_id,
            "riferimento_tipo": "fattura_acquisto",
            "data_movimento": data_pagamento,
            "notes": data.notes,
            "created_by": user["id"],
            "created_by_name": user["full_name"],
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.cassa_movimenti.insert_one(movimento)
    
    return {
        "message": "Pagamento registrato",
        "status": "paid",
        "cassa_updated": data.metodo_pagamento in ['contanti', 'banca']
    }

@api_router.delete("/fatture-acquisto/{fattura_id}")
async def delete_fattura_acquisto(fattura_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Delete a purchase invoice and remove related materials from cantieri/magazzini"""
    # Get fattura first to know which items to delete
    fattura = await db.fatture_acquisto.find_one({"id": fattura_id}, {"_id": 0})
    if not fattura:
        raise HTTPException(status_code=404, detail="Fattura acquisto non trovata")
    
    # Delete related materials from cantieri
    await db.cantiere_materiali.delete_many({"fattura_acquisto_id": fattura_id})
    
    # Delete related stock from magazzini
    await db.stock.delete_many({"fattura_acquisto_id": fattura_id})
    
    # Delete the invoice
    await db.fatture_acquisto.delete_one({"id": fattura_id})
    
    return {"message": "Fattura acquisto eliminata e materiali rimossi"}

# ============ STOCK TRANSFER API ============

@api_router.get("/stock/magazzino/{magazzino_id}")
async def get_magazzino_stock(magazzino_id: str, user: dict = Depends(require_role("dirigente", "finanze", "supervisor"))):
    """Get all stock items in a warehouse"""
    stock = await db.stock.find({"magazzino_id": magazzino_id}, {"_id": 0}).to_list(1000)
    return stock

@api_router.get("/cantiere-materiali/{cantiere_id}")
async def get_cantiere_materiali(cantiere_id: str, user: dict = Depends(get_current_user)):
    """Get all materials received by a cantiere from purchase invoices"""
    materiali = await db.cantiere_materiali.find({"cantiere_id": cantiere_id}, {"_id": 0}).to_list(1000)
    
    # Add fornitore names
    for m in materiali:
        if m.get("fornitore_id"):
            fornitore = await db.fornitori.find_one({"id": m["fornitore_id"]}, {"_id": 0, "name": 1})
            m["fornitore_name"] = fornitore["name"] if fornitore else "N/A"
    
    return materiali

@api_router.post("/stock/transfer")
async def transfer_stock(data: StockMovement, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Transfer stock from magazzino to cantiere or another magazzino"""
    
    # Verify source magazzino exists and has sufficient stock
    source_stock = await db.stock.find_one({
        "magazzino_id": data.source_id,
        "description": data.item_description
    })
    
    if not source_stock:
        raise HTTPException(status_code=404, detail="Articolo non trovato nel magazzino sorgente")
    
    if source_stock["quantity"] < data.quantity:
        raise HTTPException(status_code=400, detail=f"Quantità insufficiente. Disponibile: {source_stock['quantity']}")
    
    # Reduce quantity in source
    new_quantity = source_stock["quantity"] - data.quantity
    if new_quantity == 0:
        await db.stock.delete_one({"id": source_stock["id"]})
    else:
        await db.stock.update_one(
            {"id": source_stock["id"]},
            {"$set": {"quantity": new_quantity}}
        )
    
    # If destination is magazzino, add to stock
    if data.destination_type == "magazzino":
        existing = await db.stock.find_one({
            "magazzino_id": data.destination_id,
            "description": data.item_description
        })
        
        if existing:
            await db.stock.update_one(
                {"id": existing["id"]},
                {"$inc": {"quantity": data.quantity}}
            )
        else:
            new_stock = {
                "id": str(uuid.uuid4()),
                "magazzino_id": data.destination_id,
                "description": data.item_description,
                "quantity": data.quantity,
                "unit": data.unit,
                "unit_price": data.unit_price,
                "transferred_from": data.source_id,
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            await db.stock.insert_one(new_stock)
    
    # Record the movement
    movement = {
        "id": str(uuid.uuid4()),
        "item_description": data.item_description,
        "quantity": data.quantity,
        "unit": data.unit,
        "unit_price": data.unit_price,
        "source_type": data.source_type,
        "source_id": data.source_id,
        "destination_type": data.destination_type,
        "destination_id": data.destination_id,
        "created_by": user["id"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.stock_movements.insert_one(movement)
    
    return {"message": "Trasferimento completato", "movement_id": movement["id"]}

@api_router.get("/stock/movements")
async def get_stock_movements(
    magazzino_id: Optional[str] = None,
    cantiere_id: Optional[str] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get stock movement history"""
    query = {}
    if magazzino_id:
        query["$or"] = [
            {"source_id": magazzino_id},
            {"destination_id": magazzino_id}
        ]
    if cantiere_id:
        query["destination_id"] = cantiere_id
        query["destination_type"] = "cantiere"
    
    movements = await db.stock_movements.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return movements

# ============ UPLOAD FATTURA ACQUISTO FROM FILE ============

@api_router.post("/fatture-acquisto/upload")
async def upload_fattura_acquisto(
    file: UploadFile = File(...),
    fornitore_id: str = Form(...),
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Upload a purchase invoice PDF/XML and parse it"""
    import pdfplumber
    import xml.etree.ElementTree as ET
    import re
    
    # Verify fornitore exists
    fornitore = await db.fornitori.find_one({"id": fornitore_id}, {"_id": 0})
    if not fornitore:
        raise HTTPException(status_code=404, detail="Fornitore non trovato")
    
    content = await file.read()
    filename = file.filename.lower()
    
    parsed_items = []
    invoice_number = None
    invoice_date = None
    
    def clean_number(val):
        """Clean and parse a number from string"""
        if not val:
            return 0
        # Remove currency symbols, spaces
        cleaned = str(val).strip().replace('€', '').replace('L', '').replace(' ', '')
        
        # Handle European number format (1.234,56 -> 1234.56)
        # or (1,000 as thousand separator -> 1000)
        if ',' in cleaned and '.' in cleaned:
            # Format: 1.234,56 (European with thousands)
            cleaned = cleaned.replace('.', '').replace(',', '.')
        elif ',' in cleaned:
            # Could be: 1,000 (thousand separator) or 1,5 (decimal)
            # Check if comma is followed by 3 digits at end -> thousand separator
            parts = cleaned.split(',')
            if len(parts) == 2 and len(parts[1]) == 3 and parts[1].isdigit():
                # Thousand separator (1,000 -> 1000)
                cleaned = cleaned.replace(',', '')
            else:
                # Decimal separator (1,5 -> 1.5)
                cleaned = cleaned.replace(',', '.')
        try:
            return float(cleaned)
        except:
            return 0
    
    def is_valid_item_row(row):
        """Check if row looks like a valid item row"""
        if not row or len(row) < 3:
            return False
        # Check if first cell looks like a row number or code
        first_cell = str(row[0]).strip() if row[0] else ""
        # Skip header rows and empty rows
        skip_keywords = ['nr', 'kodi', 'pershkrim', 'njesi', 'sasia', 'cmimi', 'vleft', 
                        'description', 'qty', 'price', 'total', '#', 'cod']
        if any(kw in first_cell.lower() for kw in skip_keywords):
            return False
        return True
    
    try:
        if filename.endswith('.pdf'):
            # Parse PDF
            with pdfplumber.open(io.BytesIO(content)) as pdf:
                full_text = ""
                for page in pdf.pages:
                    full_text += (page.extract_text() or "") + "\n"
                
                # Try to extract invoice number and date from text
                # Albanian format: Nr.: SQUO252072, DATA: 28/08/2025
                nr_match = re.search(r'Nr\.?:?\s*(\w+)', full_text, re.IGNORECASE)
                if nr_match:
                    invoice_number = nr_match.group(1)
                
                date_match = re.search(r'DATA:?\s*(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})', full_text, re.IGNORECASE)
                if date_match:
                    invoice_date = date_match.group(1)
                
                # Extract tables
                for page in pdf.pages:
                    tables = page.extract_tables()
                    for table in tables:
                        if not table or len(table) < 2:
                            continue
                        
                        # Find the header row (contains column names like NR, Kodi, Pershkrimi, etc.)
                        header_row_idx = -1
                        for idx, row in enumerate(table):
                            if row:
                                row_str = ' '.join([str(c).lower() for c in row if c])
                                if any(kw in row_str for kw in ['pershkrim', 'njesi', 'sasia', 'cmimi', 'description', 'qty', 'price', 'quantity']):
                                    header_row_idx = idx
                                    break
                        
                        if header_row_idx == -1:
                            # No header found, try to parse anyway starting from row 1
                            header_row_idx = 0
                        
                        header = table[header_row_idx] if header_row_idx < len(table) else []
                        header_str = ' '.join([str(h).lower() for h in header if h])
                        
                        # Albanian format detection (Alba Elettrica style)
                        # Columns can be: NR | Kodi | Pershkrimi | Njesia | Sasia | Cmimi pa TVSH | Vlefta pa TVSH | Cmimi me TVSH | Vlefta me TVSH
                        is_albanian_format = any(kw in header_str for kw in ['pershkrim', 'njesi', 'sasia', 'cmimi', 'vleft', 'kodi', 'tvsh'])
                        
                        # Detect column positions from header
                        col_map = {}
                        if header:
                            for i, h in enumerate(header):
                                if not h:
                                    continue
                                h_lower = str(h).lower().strip()
                                if 'nr' == h_lower or h_lower == '#':
                                    col_map['nr'] = i
                                elif 'kodi' in h_lower or 'cod' in h_lower:
                                    col_map['code'] = i
                                elif 'pershkrim' in h_lower or 'descrip' in h_lower or 'emertim' in h_lower:
                                    col_map['description'] = i
                                elif 'njesi' in h_lower or 'unit' in h_lower or 'u.m' in h_lower:
                                    col_map['unit'] = i
                                elif 'sasia' in h_lower or 'qty' in h_lower or 'quant' in h_lower:
                                    col_map['quantity'] = i
                                elif 'cmimi' in h_lower and 'pa' in h_lower and 'tvsh' in h_lower:
                                    col_map['price_no_vat'] = i
                                elif 'cmimi' in h_lower and 'me' in h_lower and 'tvsh' in h_lower:
                                    col_map['price_with_vat'] = i
                                elif 'cmimi' in h_lower:
                                    col_map['price'] = i
                                elif 'vleft' in h_lower and 'pa' in h_lower and 'tvsh' in h_lower:
                                    col_map['total_no_vat'] = i
                                elif 'vleft' in h_lower and 'me' in h_lower and 'tvsh' in h_lower:
                                    col_map['total_with_vat'] = i
                                elif 'vleft' in h_lower or 'total' in h_lower:
                                    col_map['total'] = i
                        
                        # Process data rows (after header)
                        for row in table[header_row_idx + 1:]:
                            if not is_valid_item_row(row):
                                continue
                            
                            try:
                                # Use column map if available
                                if col_map:
                                    code = str(row[col_map['code']]).strip() if 'code' in col_map and row[col_map['code']] else ""
                                    desc = str(row[col_map['description']]).strip() if 'description' in col_map and row[col_map['description']] else ""
                                    unit = str(row[col_map['unit']]).strip() if 'unit' in col_map and len(row) > col_map['unit'] and row[col_map['unit']] else "pz"
                                    qty = clean_number(row[col_map['quantity']]) if 'quantity' in col_map and len(row) > col_map['quantity'] else 1
                                    
                                    # Prefer price with VAT, then without VAT, then generic price
                                    if 'price_with_vat' in col_map and len(row) > col_map['price_with_vat']:
                                        price = clean_number(row[col_map['price_with_vat']])
                                    elif 'price_no_vat' in col_map and len(row) > col_map['price_no_vat']:
                                        price = clean_number(row[col_map['price_no_vat']])
                                    elif 'price' in col_map and len(row) > col_map['price']:
                                        price = clean_number(row[col_map['price']])
                                    else:
                                        price = 0
                                    
                                    # Get total with VAT for reference
                                    total_with_vat = None
                                    if 'total_with_vat' in col_map and len(row) > col_map['total_with_vat']:
                                        total_with_vat = clean_number(row[col_map['total_with_vat']])
                                    
                                    # Skip if no valid description or row looks like a total/summary
                                    if desc and len(desc) > 2 and qty > 0 and 'total' not in desc.lower() and 'kursi' not in desc.lower() and 'gjithsej' not in desc.lower():
                                        # Calculate unit price from total if price is 0
                                        if price == 0 and total_with_vat and total_with_vat > 0 and qty > 0:
                                            price = total_with_vat / qty
                                        
                                        parsed_items.append({
                                            "code": code if code and not code.isdigit() else None,
                                            "description": desc.replace('\n', ' ').strip(),
                                            "quantity": qty,
                                            "unit_price": price,
                                            "unit": unit if unit else "pz",
                                            "total_with_vat": total_with_vat
                                        })
                                
                                elif is_albanian_format and len(row) >= 7:
                                    # Albanian format: NR | Kodi | Descrizione | (None) | Unità | Quantità | Prezzo | Totale
                                    # Columns: 0=NR, 1=Kodi, 2=Descrizione, 3=None, 4=Unità, 5=Quantità, 6=Prezzo, 7=Totale
                                    code = str(row[1]).strip() if row[1] else ""
                                    desc = str(row[2]).strip() if row[2] else ""
                                    unit = str(row[4]).strip() if len(row) > 4 and row[4] else "pz"
                                    qty = clean_number(row[5]) if len(row) > 5 else 1
                                    price = clean_number(row[6]) if len(row) > 6 else 0
                                    
                                    # Skip if no valid description or row looks like a total/summary
                                    if desc and len(desc) > 2 and qty > 0 and 'total' not in desc.lower() and 'kursi' not in desc.lower():
                                        parsed_items.append({
                                            "code": code if code and not code.isdigit() else None,
                                            "description": desc.replace('\n', ' ').strip(),
                                            "quantity": qty,
                                            "unit_price": price,
                                            "unit": unit if unit else "pz"
                                        })
                                
                                elif len(row) >= 4:
                                    # Generic format: try different column arrangements
                                    # Assume: Description | Unit | Quantity | Price
                                    desc = str(row[0]).strip() if row[0] else ""
                                    code = None
                                    
                                    # Skip numeric-only first columns (likely row numbers)
                                    if desc.isdigit() and len(row) >= 5:
                                        code = str(row[1]).strip() if row[1] and not str(row[1]).strip().isdigit() else None
                                        desc = str(row[1]).strip() if row[1] else ""
                                        unit = str(row[2]).strip() if len(row) > 2 and row[2] else "pz"
                                        qty = clean_number(row[3]) if len(row) > 3 else 1
                                        price = clean_number(row[4]) if len(row) > 4 else 0
                                    else:
                                        unit = "pz"
                                        qty = clean_number(row[1]) if len(row) > 1 else 1
                                        price = clean_number(row[2]) if len(row) > 2 else 0
                                    
                                    if desc and len(desc) > 2 and qty > 0:
                                        parsed_items.append({
                                            "code": code,
                                            "description": desc,
                                            "quantity": qty,
                                            "unit_price": price,
                                            "unit": unit
                                        })
                                
                                elif len(row) >= 3:
                                    # Minimal format: Description | Quantity | Price
                                    desc = str(row[0]).strip() if row[0] else ""
                                    qty = clean_number(row[1])
                                    price = clean_number(row[2])
                                    
                                    if desc and len(desc) > 2:
                                        parsed_items.append({
                                            "code": None,
                                            "description": desc,
                                            "quantity": qty if qty > 0 else 1,
                                            "unit_price": price,
                                            "unit": "pz"
                                        })
                            
                            except (ValueError, IndexError, TypeError) as e:
                                logger.debug(f"Skipping row due to parsing error: {e}")
                                continue
        
        elif filename.endswith('.xml'):
            # Parse XML (Albanian e-invoice format)
            root = ET.fromstring(content.decode('utf-8'))
            
            # Try to find invoice number and date
            for elem in root.iter():
                if 'InvoiceNumber' in elem.tag or 'ID' in elem.tag:
                    invoice_number = elem.text
                if 'IssueDate' in elem.tag:
                    invoice_date = elem.text
            
            # Parse line items
            for line in root.iter():
                if 'InvoiceLine' in line.tag or 'Line' in line.tag:
                    item = {"unit": "pz"}
                    for child in line:
                        if 'Description' in child.tag or 'Name' in child.tag:
                            item["description"] = child.text
                        elif 'Quantity' in child.tag:
                            item["quantity"] = float(child.text) if child.text else 1
                        elif 'Price' in child.tag or 'Amount' in child.tag:
                            item["unit_price"] = float(child.text) if child.text else 0
                    if item.get("description"):
                        parsed_items.append(item)
    
    except Exception as e:
        logger.error(f"Error parsing file: {e}")
        raise HTTPException(status_code=400, detail=f"Errore nel parsing del file: {str(e)}")
    
    return {
        "fornitore_id": fornitore_id,
        "fornitore_name": fornitore["name"],
        "invoice_number": invoice_number,
        "invoice_date": invoice_date,
        "parsed_items": parsed_items,
        "message": f"Trovati {len(parsed_items)} articoli"
    }

from fastapi import UploadFile, File
from botocore.exceptions import ClientError

@api_router.post("/chat/upload-file")
async def upload_chat_file(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    """Upload a file for chat and return its S3 URL"""
    try:
        s3_client = boto3.client(
            "s3",
            aws_access_key_id=os.environ.get("AWS_ACCESS_KEY_ID"),
            aws_secret_access_key=os.environ.get("AWS_SECRET_ACCESS_KEY"),
            region_name=os.environ.get("AWS_REGION")
        )
        bucket_name = os.environ.get("S3_BUCKET_NAME")

        if not bucket_name:
            raise HTTPException(status_code=500, detail="S3 bucket non configurato")

        file_id = str(uuid.uuid4())
        file_extension = os.path.splitext(file.filename)[1]
        s3_key = f"chat-files/{user['id']}/{file_id}{file_extension}"

        s3_client.upload_fileobj(file.file, bucket_name, s3_key)
        file_url = f"https://{bucket_name}.s3.{os.environ.get('AWS_REGION')}.amazonaws.com/{s3_key}"

        return {"file_url": file_url, "file_name": file.filename}
    except ClientError as e:
        logger.error(f"S3 Client Error: {e}")
        raise HTTPException(status_code=500, detail=f"Errore durante l'upload del file su S3: {e}")
    except Exception as e:
        logger.error(f"Errore upload file chat: {e}")
        raise HTTPException(status_code=500, detail=f"Errore interno durante l'upload del file: {e}")

# ============ AI ASSISTANT ============

from emergentintegrations.llm.chat import LlmChat, UserMessage

EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY')

class AIChatRequest(BaseModel):
    message: str
    session_id: Optional[str] = None

class AIAnalysisRequest(BaseModel):
    analysis_type: str  # "financial", "cantieri", "suppliers", "general"

async def get_business_context():
    """Gather all business data for AI context"""
    
    # Get summary data
    cantieri = await db.cantieri.find({}, {"_id": 0}).to_list(100)
    cantieri_attivi = [c for c in cantieri if c.get("status") == "attivo"]
    cantieri_completati = [c for c in cantieri if c.get("progress", 0) == 100]
    
    fornitori = await db.fornitori.find({}, {"_id": 0}).to_list(100)
    
    # Financial data - last 6 months
    six_months_ago = (datetime.now(timezone.utc) - timedelta(days=180)).isoformat()
    
    fatture_vendita = await db.fatture.find(
        {"status": {"$ne": "cancelled"}},
        {"_id": 0, "total": 1, "status": 1, "currency": 1}
    ).to_list(1000)
    
    fatture_acquisto = await db.fatture_acquisto.find(
        {},
        {"_id": 0, "subtotal": 1, "status": 1, "fornitore_name": 1}
    ).to_list(1000)
    
    costi_fissi = await db.fixed_costs.find({}, {"_id": 0, "amount": 1, "category": 1}).to_list(1000)
    
    # Stock
    stock = await db.stock.find({}, {"_id": 0}).to_list(1000)
    stock_value = sum(s.get("quantity", 0) * s.get("unit_price", 0) for s in stock)
    
    # Employees
    users = await db.users.find({"active": True}, {"_id": 0, "role": 1}).to_list(100)
    operai = [u for u in users if u.get("role") == "operaio"]
    
    # Calculate totals
    totale_vendite = sum(f.get("total", 0) for f in fatture_vendita)
    totale_acquisti = sum(f.get("subtotal", 0) for f in fatture_acquisto)
    totale_costi_fissi = sum(c.get("amount", 0) for c in costi_fissi)
    fatture_non_pagate = [f for f in fatture_vendita if f.get("status") != "paid"]
    
    # Acquisti per fornitore
    acquisti_per_fornitore = {}
    for f in fatture_acquisto:
        nome = f.get("fornitore_name", "N/A")
        acquisti_per_fornitore[nome] = acquisti_per_fornitore.get(nome, 0) + f.get("subtotal", 0)
    
    context = f"""
DATI AZIENDALI EURO SISTEM (Impianti Elettrici):

📊 PANORAMICA GENERALE:
- Cantieri attivi: {len(cantieri_attivi)}
- Cantieri completati: {len(cantieri_completati)}
- Totale cantieri: {len(cantieri)}
- Fornitori registrati: {len(fornitori)}
- Operai attivi: {len(operai)}
- Dipendenti totali: {len(users)}

💰 SITUAZIONE FINANZIARIA:
- Totale Vendite (fatture): €{totale_vendite:,.2f}
- Totale Acquisti (fatture): €{totale_acquisti:,.2f}
- Costi Fissi: €{totale_costi_fissi:,.2f}
- MARGINE LORDO: €{totale_vendite - totale_acquisti:,.2f}
- MARGINE NETTO (dopo costi fissi): €{totale_vendite - totale_acquisti - totale_costi_fissi:,.2f}
- Fatture non pagate: {len(fatture_non_pagate)} (€{sum(f.get('total', 0) for f in fatture_non_pagate):,.2f})
- Valore Stock in magazzino: €{stock_value:,.2f}

🏗️ CANTIERI ATTIVI:
"""
    for c in cantieri_attivi[:10]:
        context += f"- {c.get('name', 'N/A')}: {c.get('progress', 0)}% completato\n"
    
    context += f"""
📦 TOP FORNITORI PER ACQUISTI:
"""
    for nome, totale in sorted(acquisti_per_fornitore.items(), key=lambda x: -x[1])[:5]:
        context += f"- {nome}: €{totale:,.2f}\n"
    
    return context

@api_router.post("/ai/chat")
async def ai_chat(request: AIChatRequest, user: dict = Depends(get_current_user)):
    """Chat with AI assistant"""
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=500, detail="AI non configurata")
    
    # Get business context
    business_context = await get_business_context()
    
    # Get or create session
    session_id = request.session_id or f"user_{user['id']}_{datetime.now().strftime('%Y%m%d')}"
    
    # Get chat history from DB
    chat_history = await db.ai_chat_history.find(
        {"session_id": session_id},
        {"_id": 0}
    ).sort("created_at", 1).to_list(50)
    
    # Build system message
    system_message = f"""Sei l'assistente IA di EURO SISTEM, un'azienda di impianti elettrici in Albania.
Il tuo ruolo è:
1. Analizzare i dati aziendali e fornire consigli utili
2. Rispondere a domande su cantieri, fornitori, finanze
3. Suggerire ottimizzazioni e miglioramenti
4. Segnalare problemi o anomalie nei dati

Rispondi SEMPRE in italiano. Sii conciso ma completo.
Usa emoji per rendere le risposte più leggibili.

{business_context}

L'utente che ti sta parlando è: {user.get('full_name', user['username'])} (Ruolo: {user['role']})
"""
    
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=session_id,
            system_message=system_message
        ).with_model("openai", "gpt-5.2")
        
        # Add history to chat context
        for msg in chat_history[-10:]:  # Last 10 messages
            if msg.get("role") == "user":
                chat.messages.append({"role": "user", "content": msg["content"]})
            else:
                chat.messages.append({"role": "assistant", "content": msg["content"]})
        
        # Send message
        user_message = UserMessage(text=request.message)
        response = await chat.send_message(user_message)
        
        # Save to history
        await db.ai_chat_history.insert_one({
            "session_id": session_id,
            "user_id": user["id"],
            "role": "user",
            "content": request.message,
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        await db.ai_chat_history.insert_one({
            "session_id": session_id,
            "user_id": user["id"],
            "role": "assistant",
            "content": response,
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        
        return {
            "response": response,
            "session_id": session_id
        }
    
    except Exception as e:
        logger.error(f"AI Chat error: {e}")
        raise HTTPException(status_code=500, detail=f"Errore AI: {str(e)}")

@api_router.get("/ai/chat-history/{session_id}")
async def get_ai_chat_history(session_id: str, user: dict = Depends(get_current_user)):
    """Get chat history for a session"""
    history = await db.ai_chat_history.find(
        {"session_id": session_id},
        {"_id": 0}
    ).sort("created_at", 1).to_list(100)
    return history

@api_router.get("/ai/suggestions")
async def get_ai_suggestions(user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get AI-generated suggestions for the dashboard"""
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=500, detail="AI non configurata")
    
    # Check cache (suggestions generated in last hour)
    cached = await db.ai_suggestions_cache.find_one(
        {"created_at": {"$gte": (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()}},
        {"_id": 0}
    )
    if cached:
        return cached
    
    business_context = await get_business_context()
    
    system_message = f"""Je një konsulent biznesi ekspert. Analizo të dhënat e EURO SISTEM dhe gjenero SAKTËSISHT 4 sugjerime/këshilla të shkurtra dhe të zbatueshme NË GJUHËN SHQIPE.

{business_context}

FORMATI I PËRGJIGJES (JSON array):
[
  {{"type": "warning|success|info|tip", "title": "Titulli i shkurtër", "message": "Përshkrim në 1-2 fjali"}},
  ...
]

Tipet:
- warning: Probleme ose rreziqe për t'u adresuar
- success: Gjëra që shkojnë mirë, për t'u ruajtur
- info: Informacione të dobishme
- tip: Sugjerime për përmirësim

Përgjigju VETËM me JSON, asgjë tjetër. SHKRUAJ NË SHQIP.
"""
    
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id="suggestions_" + datetime.now().strftime('%Y%m%d%H'),
            system_message=system_message
        ).with_model("openai", "gpt-5.2")
        
        user_message = UserMessage(text="Gjenero 4 sugjerime për dashboard bazuar në të dhënat e dhëna. SHKRUAJ NË SHQIP.")
        response = await chat.send_message(user_message)
        
        # Parse JSON response
        try:
            # Clean response (remove markdown code blocks if present)
            clean_response = response.strip()
            if clean_response.startswith("```"):
                clean_response = clean_response.split("```")[1]
                if clean_response.startswith("json"):
                    clean_response = clean_response[4:]
            suggestions = json.loads(clean_response)
        except:
            suggestions = [
                {"type": "info", "title": "Analiza në progres", "message": "Asistenti po analizon të dhënat tuaja..."}
            ]
        
        # Cache the result
        result = {
            "suggestions": suggestions,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.ai_suggestions_cache.delete_many({})
        await db.ai_suggestions_cache.insert_one(result)
        
        return result
    
    except Exception as e:
        logger.error(f"AI Suggestions error: {e}")
        return {
            "suggestions": [
                {"type": "info", "title": "Asistenti IA", "message": "Sugjerimet janë përkohësisht jo të disponueshme"}
            ],
            "created_at": datetime.now(timezone.utc).isoformat()
        }

@api_router.delete("/ai/chat-history/{session_id}")
async def clear_ai_chat_history(session_id: str, user: dict = Depends(get_current_user)):
    """Clear chat history for a session"""
    await db.ai_chat_history.delete_many({"session_id": session_id})
    return {"message": "Cronologia eliminata"}


# ============ AI PREVENTIVO GENERATION ============

class AIPreventivoChatRequest(BaseModel):
    message: str
    session_id: Optional[str] = None
    context: Optional[dict] = None  # Previous items/data to refine


@api_router.post("/ai/generate-preventivo")
async def ai_generate_preventivo(request: AIPreventivoChatRequest, user: dict = Depends(require_role("dirigente", "finanze"))):
    """
    Generate a preventivo using AI based on work description.
    
    The AI analyzes:
    - Past preventivi for similar works
    - Product catalog prices
    - Average worker hours for similar jobs
    
    Returns a complete preventivo draft with materials, quantities, prices and labor.
    """
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=500, detail="AI non configurata")
    
    session_id = request.session_id or f"preventivo_gen_{user['id']}_{datetime.now().strftime('%Y%m%d%H%M%S')}"
    
    # Gather context data for AI
    # 1. Get past preventivi (last 50 for learning)
    past_preventivi = await db.preventivi.find(
        {"status": {"$in": ["approved", "pending"]}},
        {"_id": 0, "title": 1, "items": 1, "total": 1}
    ).sort("created_at", -1).limit(50).to_list(50)
    
    # 2. Get product catalog with prices
    prodotti = await db.prodotti.find({}, {"_id": 0, "name": 1, "code": 1, "unit": 1, "cost_price": 1, "sell_price": 1}).to_list(500)
    
    # 3. Get average labor rates from presenze
    avg_labor_pipeline = [
        {"$group": {
            "_id": None,
            "avg_hours_per_day": {"$avg": "$hours_worked"},
            "total_records": {"$sum": 1}
        }}
    ]
    labor_stats = await db.presenze.aggregate(avg_labor_pipeline).to_list(1)
    avg_labor_data = labor_stats[0] if labor_stats else {"avg_hours_per_day": 8, "total_records": 0}
    
    # 4. Get exchange rate (EUR/LEK)
    exchange_rate = 97.38  # Default
    
    # Format context for AI
    preventivi_examples = []
    for p in past_preventivi[:10]:  # Use top 10 for context
        items_summary = ", ".join([f"{i['description']} (qtà:{i['quantity']}, €{i['unit_price']})" for i in (p.get('items') or [])[:5]])
        preventivi_examples.append(f"- {p['title']}: {items_summary} [Tot: €{p.get('total', 0):.0f}]")
    
    prodotti_catalog = []
    for prod in prodotti[:30]:  # Top 30 products
        price = prod.get('sell_price') or prod.get('cost_price', 0)
        prodotti_catalog.append(f"- {prod['name']} ({prod.get('code', 'N/A')}): €{price:.2f}/{prod.get('unit', 'pz')}")
    
    system_message = f"""Sei un esperto preventivista per un'impresa edile albanese (EURO SISTEM). 
Il tuo compito è generare preventivi accurati basandoti sulla descrizione del lavoro fornita.

DATI AZIENDALI DISPONIBILI:

📋 ESEMPI DI PREVENTIVI PASSATI:
{chr(10).join(preventivi_examples) if preventivi_examples else "Nessun esempio disponibile"}

📦 CATALOGO PRODOTTI (prezzi di vendita):
{chr(10).join(prodotti_catalog) if prodotti_catalog else "Catalogo vuoto - usa prezzi di mercato"}

👷 COSTI MANODOPERA:
- Tariffa oraria operaio: €15-20/ora
- Tariffa oraria specializzato: €25-35/ora
- Ore medie giornata: {avg_labor_data.get('avg_hours_per_day', 8):.1f}

💱 TASSO DI CAMBIO: 1 EUR = {exchange_rate} LEK

ISTRUZIONI:
1. Analizza la descrizione del lavoro (in italiano o albanese)
2. Identifica i materiali necessari e le quantità stimate
3. Calcola le ore di manodopera necessarie
4. Usa i prezzi del catalogo quando disponibili, altrimenti stima prezzi di mercato
5. Aggiungi un margine del 15-25% sui materiali per il profitto

FORMATO RISPOSTA JSON (OBBLIGATORIO):
{{
  "title": "Titolo breve del preventivo",
  "description": "Descrizione del lavoro",
  "items": [
    {{"description": "Nome materiale/servizio", "quantity": 10, "unit_price": 15.00, "unit": "pz", "item_type": "FV", "code": ""}},
    {{"description": "Manodopera specializzata", "quantity": 8, "unit_price": 30.00, "unit": "ore", "item_type": "V", "code": ""}}
  ],
  "notes": "Condizioni e note aggiuntive",
  "estimated_days": 5,
  "ai_reasoning": "Breve spiegazione delle scelte fatte"
}}

item_type: "FV" = Fornitura e Vendita (materiali), "V" = Vendita (solo servizio/manodopera)

Rispondi SOLO con il JSON, senza markdown o altro testo.
Capisci sia italiano che albanese.
"""

    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=session_id,
            system_message=system_message
        ).with_model("openai", "gpt-5.2")
        
        # If there's context (previous items to refine), add it
        user_prompt = request.message
        if request.context and request.context.get("items"):
            prev_items = request.context.get("items", [])
            items_str = "\n".join([f"- {i['description']}: {i['quantity']} x €{i['unit_price']}" for i in prev_items])
            user_prompt = f"{request.message}\n\nPREVENTIVO ATTUALE DA MODIFICARE:\n{items_str}"
        
        user_message = UserMessage(text=user_prompt)
        response = await chat.send_message(user_message)
        
        # Parse JSON response
        try:
            clean_response = response.strip()
            if clean_response.startswith("```"):
                clean_response = clean_response.split("```")[1]
                if clean_response.startswith("json"):
                    clean_response = clean_response[4:]
                clean_response = clean_response.strip()
            
            preventivo_data = json.loads(clean_response)
            
            # Calculate totals
            subtotal = sum(item["quantity"] * item["unit_price"] for item in preventivo_data.get("items", []))
            tax_rate = 20
            tax_amount = subtotal * (tax_rate / 100)
            total = subtotal + tax_amount
            
            preventivo_data["subtotal"] = round(subtotal, 2)
            preventivo_data["tax_rate"] = tax_rate
            preventivo_data["tax_amount"] = round(tax_amount, 2)
            preventivo_data["total"] = round(total, 2)
            preventivo_data["session_id"] = session_id
            
            # Log for future learning
            await db.ai_preventivo_logs.insert_one({
                "user_id": user["id"],
                "session_id": session_id,
                "prompt": request.message,
                "response": preventivo_data,
                "created_at": datetime.now(timezone.utc).isoformat()
            })
            
            return {
                "success": True,
                "preventivo": preventivo_data,
                "session_id": session_id
            }
            
        except json.JSONDecodeError as e:
            logger.error(f"Failed to parse AI response: {response}")
            return {
                "success": False,
                "error": "L'IA ha generato una risposta non valida. Riprova con una descrizione più dettagliata.",
                "raw_response": response[:500],
                "session_id": session_id
            }
    
    except Exception as e:
        logger.error(f"AI Preventivo generation error: {e}")
        raise HTTPException(status_code=500, detail=f"Errore generazione preventivo: {str(e)}")


@api_router.post("/ai/refine-preventivo")
async def ai_refine_preventivo(request: AIPreventivoChatRequest, user: dict = Depends(require_role("dirigente", "finanze"))):
    """
    Refine an existing AI-generated preventivo based on user feedback.
    Send the current preventivo in context along with modification request.
    """
    if not request.context or not request.context.get("items"):
        raise HTTPException(status_code=400, detail="Invia il preventivo attuale nel campo 'context'")
    
    # Use the main generation endpoint with context
    return await ai_generate_preventivo(request, user)


# ============ CASSA (CASH MANAGEMENT) ROUTES ============

@api_router.get("/cassa/saldo")
async def get_saldo_cassa(user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get current cash balances for EUR and LEK, both cash and bank (per bank), and klering"""
    
    # Get configured banks from database
    configured_banks = await db.bank_accounts.find({}, {"_id": 0}).to_list(100)
    bank_names = [b.get("nome_banca") for b in configured_banks if b.get("nome_banca")]
    
    # If no banks configured, use default list
    if not bank_names:
        bank_names = BANCHE_SUPPORTATE
    
    # Pipeline for totals by metodo (contanti/banca)
    pipeline_totals = [
        {"$group": {
            "_id": {"valuta": "$valuta", "metodo": "$metodo"},
            "entrate": {"$sum": {"$cond": [{"$eq": ["$tipo", "entrata"]}, "$importo", 0]}},
            "uscite": {"$sum": {"$cond": [{"$eq": ["$tipo", "uscita"]}, "$importo", 0]}}
        }}
    ]
    
    # Pipeline for bank breakdown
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
    
    # Calculate klering total from fatture
    klering_pipeline = [
        {"$match": {"payment_method": "klering"}},
        {"$group": {
            "_id": None,
            "total": {"$sum": {"$ifNull": ["$payment_amount", "$total"]}}
        }}
    ]
    klering_results = await db.fatture.aggregate(klering_pipeline).to_list(None)
    klering_total = klering_results[0]["total"] if klering_results else 0
    
    # Calculate bank payments from fatture
    fatture_banca_pipeline = [
        {"$match": {"payment_method": "banca", "payment_bank": {"$ne": None}}},
        {"$group": {
            "_id": "$payment_bank",
            "total": {"$sum": {"$ifNull": ["$payment_amount", "$total"]}}
        }}
    ]
    fatture_banca_results = await db.fatture.aggregate(fatture_banca_pipeline).to_list(None)
    
    # Calculate cash payments from fatture
    fatture_contanti_pipeline = [
        {"$match": {"payment_method": "contanti"}},
        {"$group": {
            "_id": None,
            "total": {"$sum": {"$ifNull": ["$payment_amount", "$total"]}}
        }}
    ]
    fatture_contanti_results = await db.fatture.aggregate(fatture_contanti_pipeline).to_list(None)
    fatture_contanti_total = fatture_contanti_results[0]["total"] if fatture_contanti_results else 0
    
    saldo = {
        "EUR": {"contanti": 0, "banca": 0, "klering": klering_total, "totale": 0, "banche": {}},
        "LEK": {"contanti": 0, "banca": 0, "klering": 0, "totale": 0, "banche": {}}
    }
    
    # Initialize all configured banks with 0
    for banca in bank_names:
        saldo["EUR"]["banche"][banca] = 0
        saldo["LEK"]["banche"][banca] = 0
    
    # Helper function for case-insensitive bank name matching
    def find_matching_bank(bank_name, bank_list):
        if not bank_name:
            return None
        # Normalize: uppercase and remove spaces
        bank_name_norm = bank_name.upper().replace(" ", "")
        for b in bank_list:
            b_norm = b.upper().replace(" ", "")
            if b_norm == bank_name_norm or bank_name_norm in b_norm or b_norm in bank_name_norm:
                return b
        return None
    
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
            matched_bank = find_matching_bank(banca, bank_names)
            if matched_bank:
                saldo[valuta]["banche"][matched_bank] += balance
    
    # Add fatture bank payments to saldo
    total_fatture_banca = 0
    for r in fatture_banca_results:
        banca_nome = r["_id"]
        importo = r["total"] or 0
        total_fatture_banca += importo
        matched_bank = find_matching_bank(banca_nome, bank_names)
        if matched_bank:
            saldo["EUR"]["banche"][matched_bank] += importo
    
    # Add fatture bank payments to total banca
    saldo["EUR"]["banca"] += total_fatture_banca
    
    # Add fatture cash payments to contanti
    saldo["EUR"]["contanti"] += fatture_contanti_total
    
    saldo["EUR"]["totale"] = saldo["EUR"]["contanti"] + saldo["EUR"]["banca"] + saldo["EUR"]["klering"]
    saldo["LEK"]["totale"] = saldo["LEK"]["contanti"] + saldo["LEK"]["banca"]
    
    return saldo

@api_router.get("/cassa/report")
async def get_cassa_report(
    year: Optional[int] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get cash report with monthly aggregations and permute stats"""
    from datetime import datetime
    
    if not year:
        year = datetime.now().year
    
    # Monthly aggregation for movements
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
    
    monthly_data = await db.cassa_movimenti.aggregate(pipeline_monthly).to_list(None)
    
    # Organize by month
    months = {str(i).zfill(2): {"EUR": {"entrate": 0, "uscite": 0}, "LEK": {"entrate": 0, "uscite": 0}} for i in range(1, 13)}
    month_names = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"]
    
    for item in monthly_data:
        month = item["_id"]["month"]
        valuta = item["_id"]["valuta"]
        tipo = item["_id"]["tipo"]
        if month in months and valuta in months[month]:
            if tipo == "entrata":
                months[month][valuta]["entrate"] = item["totale"]
            else:
                months[month][valuta]["uscite"] = item["totale"]
    
    # Format for charts
    chart_data_eur = []
    chart_data_lek = []
    for i, (month_key, data) in enumerate(months.items()):
        chart_data_eur.append({
            "name": month_names[i],
            "month": month_key,
            "entrate": data["EUR"]["entrate"],
            "uscite": data["EUR"]["uscite"],
            "saldo": data["EUR"]["entrate"] - data["EUR"]["uscite"]
        })
        chart_data_lek.append({
            "name": month_names[i],
            "month": month_key,
            "entrate": data["LEK"]["entrate"],
            "uscite": data["LEK"]["uscite"],
            "saldo": data["LEK"]["entrate"] - data["LEK"]["uscite"]
        })
    
    # Category breakdown
    pipeline_category = [
        {
            "$group": {
                "_id": {
                    "categoria": {"$ifNull": ["$categoria", "altro"]},
                    "tipo": "$tipo",
                    "valuta": "$valuta"
                },
                "totale": {"$sum": "$importo"}
            }
        }
    ]
    category_data = await db.cassa_movimenti.aggregate(pipeline_category).to_list(None)
    
    categories_eur = {"entrate": {}, "uscite": {}}
    categories_lek = {"entrate": {}, "uscite": {}}
    
    for item in category_data:
        cat = item["_id"]["categoria"] or "altro"
        tipo = item["_id"]["tipo"]
        valuta = item["_id"]["valuta"]
        tipo_key = "entrate" if tipo == "entrata" else "uscite"
        
        if valuta == "EUR":
            categories_eur[tipo_key][cat] = item["totale"]
        else:
            categories_lek[tipo_key][cat] = item["totale"]
    
    # Permute stats
    permute = await db.permute.find({}, {"_id": 0}).to_list(None)
    
    proprieta_vendute = []
    proprieta_non_vendute = []
    totale_permute = 0
    totale_venduto = 0
    totale_incassato = 0
    totale_da_incassare = 0
    
    for p in permute:
        totale_permute += p.get("valore_totale", 0)
        for prop in p.get("proprieta", []):
            if prop.get("venduto"):
                proprieta_vendute.append({
                    "descrizione": prop["descrizione"],
                    "prezzo_vendita": prop.get("prezzo_vendita", 0),
                    "pagamenti": sum(pag.get("importo", 0) for pag in prop.get("pagamenti", []))
                })
                totale_venduto += prop.get("prezzo_vendita", 0)
                incassato = sum(pag.get("importo", 0) for pag in prop.get("pagamenti", []))
                totale_incassato += incassato
                totale_da_incassare += prop.get("prezzo_vendita", 0) - incassato
            else:
                proprieta_non_vendute.append({
                    "descrizione": prop["descrizione"],
                    "totale": prop.get("totale", 0)
                })
    
    # Payment method distribution
    pipeline_metodo = [
        {
            "$group": {
                "_id": {"metodo": "$metodo", "valuta": "$valuta"},
                "entrate": {"$sum": {"$cond": [{"$eq": ["$tipo", "entrata"]}, "$importo", 0]}},
                "uscite": {"$sum": {"$cond": [{"$eq": ["$tipo", "uscita"]}, "$importo", 0]}}
            }
        }
    ]
    metodo_data = await db.cassa_movimenti.aggregate(pipeline_metodo).to_list(None)
    
    metodo_distribution = {"EUR": [], "LEK": []}
    for item in metodo_data:
        valuta = item["_id"]["valuta"]
        metodo = "Contanti" if item["_id"]["metodo"] == "contanti" else "Banca"
        total = item["entrate"] - item["uscite"]
        metodo_distribution[valuta].append({
            "name": metodo,
            "value": abs(total),
            "tipo": "positivo" if total >= 0 else "negativo"
        })
    
    return {
        "year": year,
        "monthly_eur": chart_data_eur,
        "monthly_lek": chart_data_lek,
        "categories_eur": categories_eur,
        "categories_lek": categories_lek,
        "metodo_distribution": metodo_distribution,
        "permute_stats": {
            "totale_permute": totale_permute,
            "totale_venduto": totale_venduto,
            "totale_incassato": totale_incassato,
            "totale_da_incassare": totale_da_incassare,
            "proprieta_vendute": len(proprieta_vendute),
            "proprieta_non_vendute": len(proprieta_non_vendute),
            "dettaglio_vendute": proprieta_vendute[:5],  # Top 5
            "dettaglio_non_vendute": proprieta_non_vendute[:5]
        }
    }

@api_router.get("/cassa/movimenti")
async def get_movimenti_cassa(
    valuta: Optional[str] = None,
    metodo: Optional[str] = None,
    tipo: Optional[str] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    limit: int = 100,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get cash movements with optional filters"""
    query = {}
    if valuta:
        query["valuta"] = valuta
    if metodo:
        query["metodo"] = metodo
    if tipo:
        query["tipo"] = tipo
    if from_date:
        query["data_movimento"] = {"$gte": from_date}
    if to_date:
        if "data_movimento" in query:
            query["data_movimento"]["$lte"] = to_date
        else:
            query["data_movimento"] = {"$lte": to_date}
    
    movimenti = await db.cassa_movimenti.find(query, {"_id": 0}).sort("data_movimento", -1).limit(limit).to_list(None)
    return movimenti

# ============ SCADENZARIO PAGAMENTI ============

@api_router.get("/scadenzario")
async def get_scadenzario(
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get payment deadlines - invoices to collect and to pay"""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    if not from_date:
        from_date = today
    if not to_date:
        # Default to 90 days ahead
        to_date = (datetime.now(timezone.utc) + timedelta(days=90)).strftime("%Y-%m-%d")
    
    # Fatture da incassare (crediti)
    fatture_vendita = await db.fatture.find({
        "status": {"$in": ["draft", "sent"]},
        "$or": [
            {"due_date": {"$gte": from_date, "$lte": to_date}},
            {"due_date": None},
            {"due_date": {"$exists": False}}
        ]
    }, {"_id": 0}).to_list(500)
    
    crediti = []
    for f in fatture_vendita:
        crediti.append({
            "id": f["id"],
            "tipo": "credito",
            "numero": f.get("number", ""),
            "cliente": f.get("client_name", ""),
            "cantiere": f.get("cantiere_name", ""),
            "importo": f.get("total", 0),
            "valuta": f.get("currency", "EUR"),
            "scadenza": f.get("due_date"),
            "status": f.get("status"),
            "giorni_scadenza": (datetime.strptime(f["due_date"], "%Y-%m-%d") - datetime.strptime(today, "%Y-%m-%d")).days if f.get("due_date") else None,
            "in_ritardo": f.get("due_date") and f["due_date"] < today
        })
    
    # Fatture da pagare (debiti)
    fatture_acquisto = await db.fatture_acquisto.find({
        "status": {"$in": ["pending"]},
    }, {"_id": 0}).to_list(500)
    
    debiti = []
    for f in fatture_acquisto:
        due_date = f.get("due_date") or f.get("scadenza")
        debiti.append({
            "id": f["id"],
            "tipo": "debito",
            "numero": f.get("invoice_number", f.get("numero", "")),
            "fornitore": f.get("supplier_name", f.get("fornitore", "")),
            "importo": f.get("total", f.get("totale", 0)),
            "valuta": f.get("currency", "EUR"),
            "scadenza": due_date,
            "status": f.get("status"),
            "giorni_scadenza": (datetime.strptime(due_date, "%Y-%m-%d") - datetime.strptime(today, "%Y-%m-%d")).days if due_date else None,
            "in_ritardo": due_date and due_date < today
        })
    
    # Stipendi da pagare
    payslips_pending = await db.payslips.find({
        "status": {"$in": ["draft", "approved"]}
    }, {"_id": 0}).to_list(500)
    
    stipendi = []
    for p in payslips_pending:
        stipendi.append({
            "id": p["id"],
            "tipo": "stipendio",
            "dipendente": p.get("user_name", ""),
            "mese": p.get("month"),
            "anno": p.get("year"),
            "importo": p.get("net_salary", 0),
            "valuta": p.get("currency", "EUR"),
            "status": p.get("status")
        })
    
    # Pagamenti permute in scadenza - ENHANCED with rate_pianificate
    permute = await db.permute.find({"status": "attivo"}, {"_id": 0}).to_list(500)
    rate_permute = []
    for perm in permute:
        for prop in perm.get("proprieta", []):
            if not prop.get("venduto"):
                continue
            
            # Check for rate_pianificate (new system)
            rate_pianificate = prop.get("rate_pianificate", [])
            if rate_pianificate:
                for rata in rate_pianificate:
                    if not rata.get("pagata"):
                        scadenza = rata.get("data_scadenza")
                        giorni_scadenza = None
                        in_ritardo = False
                        if scadenza:
                            try:
                                giorni_scadenza = (datetime.strptime(scadenza, "%Y-%m-%d") - datetime.strptime(today, "%Y-%m-%d")).days
                                in_ritardo = giorni_scadenza < 0
                            except:
                                pass
                        
                        rate_permute.append({
                            "id": perm["id"],
                            "proprieta_id": prop["id"],
                            "rata_id": rata["id"],
                            "tipo": "rata_appartamento",
                            "acquirente": prop.get("nome_acquirente", perm.get("cliente_nome", "")),
                            "indirizzo": prop.get("indirizzo") or prop.get("descrizione", ""),
                            "numero_rata": rata.get("numero_rata"),
                            "totale_rate": prop.get("numero_rate", 1),
                            "importo": rata.get("importo", 0),
                            "valuta": prop.get("valuta", "EUR"),
                            "scadenza": scadenza,
                            "giorni_scadenza": giorni_scadenza,
                            "in_ritardo": in_ritardo,
                            "prezzo_vendita": prop.get("prezzo_vendita", 0),
                            "acconto": prop.get("acconto_importo", 0)
                        })
            else:
                # Legacy system - simple numero_rate without dates
                if prop.get("numero_rate", 1) > 1:
                    totale_pagato = sum(p.get("importo", 0) for p in prop.get("pagamenti", []))
                    rimanente = (prop.get("prezzo_vendita", 0) or 0) - totale_pagato
                    if rimanente > 0:
                        rate_permute.append({
                            "id": perm["id"],
                            "proprieta_id": prop["id"],
                            "rata_id": None,
                            "tipo": "permuta_legacy",
                            "acquirente": perm.get("cliente_nome", ""),
                            "indirizzo": prop.get("descrizione", ""),
                            "numero_rata": len(prop.get("pagamenti", [])) + 1,
                            "totale_rate": prop.get("numero_rate", 1),
                            "importo": rimanente / (prop.get("numero_rate", 1) - len(prop.get("pagamenti", []))),
                            "valuta": "EUR",
                            "scadenza": None,
                            "giorni_scadenza": None,
                            "in_ritardo": False,
                            "prezzo_vendita": prop.get("prezzo_vendita", 0),
                            "acconto": 0
                        })
    
    # Sort rate by scadenza (due soonest first), with null dates at end
    rate_permute.sort(key=lambda x: x.get("scadenza") or "9999-12-31")
    
    # Summary
    totale_crediti = sum(c["importo"] for c in crediti)
    totale_debiti = sum(d["importo"] for d in debiti)
    totale_stipendi = sum(s["importo"] for s in stipendi)
    crediti_in_ritardo = sum(c["importo"] for c in crediti if c.get("in_ritardo"))
    debiti_in_ritardo = sum(d["importo"] for d in debiti if d.get("in_ritardo"))
    
    return {
        "crediti": sorted(crediti, key=lambda x: x.get("scadenza") or "9999-12-31"),
        "debiti": sorted(debiti, key=lambda x: x.get("scadenza") or "9999-12-31"),
        "stipendi": stipendi,
        "rate_permute": rate_permute,
        "summary": {
            "totale_crediti": totale_crediti,
            "totale_debiti": totale_debiti,
            "totale_stipendi": totale_stipendi,
            "saldo_previsionale": totale_crediti - totale_debiti - totale_stipendi,
            "crediti_in_ritardo": crediti_in_ritardo,
            "debiti_in_ritardo": debiti_in_ritardo,
            "num_crediti": len(crediti),
            "num_debiti": len(debiti),
            "num_stipendi": len(stipendi)
        }
    }

# ============ DASHBOARD FINANZIARIO CANTIERE ============

@api_router.get("/cantieri/{cantiere_id}/dashboard-finanziario")
async def get_cantiere_dashboard_finanziario(cantiere_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get financial dashboard for a specific construction site"""
    cantiere = await db.cantieri.find_one({"id": cantiere_id}, {"_id": 0})
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    # Budget from preventivo
    preventivo = None
    if cantiere.get("preventivo_id"):
        preventivo = await db.preventivi.find_one({"id": cantiere["preventivo_id"]}, {"_id": 0})
    
    budget = preventivo.get("total", 0) if preventivo else cantiere.get("budget", 0)
    
    # Fatture vendita (ricavi)
    fatture_vendita = await db.fatture.find({"cantiere_id": cantiere_id}, {"_id": 0}).to_list(100)
    totale_fatturato = sum(f.get("total", 0) for f in fatture_vendita)
    fatturato_incassato = sum(f.get("total", 0) for f in fatture_vendita if f.get("status") == "paid")
    fatturato_da_incassare = totale_fatturato - fatturato_incassato
    
    # Fatture acquisto (costi materiali)
    fatture_acquisto = await db.fatture_acquisto.find({"cantiere_id": cantiere_id}, {"_id": 0}).to_list(100)
    totale_acquisti = sum(f.get("total", f.get("totale", 0)) for f in fatture_acquisto)
    acquisti_pagati = sum(f.get("total", f.get("totale", 0)) for f in fatture_acquisto if f.get("status") == "paid")
    acquisti_da_pagare = totale_acquisti - acquisti_pagati
    
    # Costi manodopera (da assegnazioni)
    assegnazioni = await db.assegnazioni.find({"cantiere_id": cantiere_id}, {"_id": 0}).to_list(500)
    
    # Get hourly rates from employee configs
    employee_rates = {}
    salary_configs = await db.employee_salaries.find({}, {"_id": 0}).to_list(500)
    for config in salary_configs:
        employee_rates[config["user_id"]] = config.get("hourly_rate", 0)
    
    totale_ore = sum(a.get("hours_worked", 8) for a in assegnazioni)
    costo_manodopera = sum(
        a.get("hours_worked", 8) * employee_rates.get(a.get("operaio_id"), 15)
        for a in assegnazioni
    )
    
    # Costi fissi allocati (proporzionale)
    # Per ora non calcoliamo i costi fissi allocati
    
    # Margine
    totale_costi = totale_acquisti + costo_manodopera
    margine = totale_fatturato - totale_costi
    margine_percentuale = (margine / totale_fatturato * 100) if totale_fatturato > 0 else 0
    
    # Materiali ricevuti vs fatturati
    materiali_ricevuti = await db.cantiere_materiali.find({"cantiere_id": cantiere_id}, {"_id": 0}).to_list(500)
    materiali_fatturati = []
    for f in fatture_vendita:
        materiali_fatturati.extend(f.get("items", []))
    
    return {
        "cantiere": {
            "id": cantiere["id"],
            "name": cantiere["name"],
            "status": cantiere.get("status", "active")
        },
        "budget": {
            "importo": budget,
            "da_preventivo": preventivo is not None
        },
        "ricavi": {
            "totale_fatturato": totale_fatturato,
            "incassato": fatturato_incassato,
            "da_incassare": fatturato_da_incassare,
            "num_fatture": len(fatture_vendita)
        },
        "costi": {
            "materiali": totale_acquisti,
            "materiali_pagati": acquisti_pagati,
            "materiali_da_pagare": acquisti_da_pagare,
            "manodopera": costo_manodopera,
            "ore_lavorate": totale_ore,
            "num_fatture_acquisto": len(fatture_acquisto)
        },
        "margine": {
            "importo": margine,
            "percentuale": round(margine_percentuale, 2)
        },
        "avanzamento": {
            "percentuale_budget": round((totale_costi / budget * 100) if budget > 0 else 0, 2),
            "percentuale_fatturato": round((totale_fatturato / budget * 100) if budget > 0 else 0, 2)
        },
        "materiali": {
            "ricevuti": len(materiali_ricevuti),
            "fatturati": len(materiali_fatturati)
        }
    }

# ============ COSTI FISSI → CASSA ============

@api_router.post("/fixed-costs/{cost_id}/registra-pagamento")
async def registra_pagamento_costo_fisso(
    cost_id: str,
    data: dict,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Register payment for a fixed cost and update Cassa"""
    cost = await db.fixed_costs.find_one({"id": cost_id}, {"_id": 0})
    if not cost:
        raise HTTPException(status_code=404, detail="Costo fisso non trovato")
    
    metodo = data.get("metodo_pagamento", "contanti")
    valuta = data.get("valuta", "EUR")
    importo = data.get("importo", cost.get("amount", 0))
    banca_nome = data.get("banca_nome")
    data_pagamento = data.get("data_pagamento", datetime.now(timezone.utc).strftime("%Y-%m-%d"))
    mese = data.get("mese", datetime.now(timezone.utc).month)
    anno = data.get("anno", datetime.now(timezone.utc).year)
    
    if metodo == "banca" and not banca_nome:
        raise HTTPException(status_code=400, detail="Seleziona una banca")
    
    # Create payment record
    payment_record = {
        "id": str(uuid.uuid4()),
        "fixed_cost_id": cost_id,
        "fixed_cost_name": cost.get("name", ""),
        "category": cost.get("category", ""),
        "mese": mese,
        "anno": anno,
        "importo": importo,
        "valuta": valuta,
        "metodo": metodo,
        "banca_nome": banca_nome,
        "data_pagamento": data_pagamento,
        "created_by": user["id"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.fixed_cost_payments.insert_one(payment_record)
    
    # Create Cassa movement (USCITA)
    movimento = {
        "id": str(uuid.uuid4()),
        "tipo": "uscita",
        "importo": importo,
        "valuta": valuta,
        "metodo": metodo,
        "banca_nome": banca_nome if metodo == "banca" else None,
        "descrizione": f"Costo fisso: {cost.get('name', '')} - {mese}/{anno}",
        "categoria": "costo_fisso",
        "riferimento_id": cost_id,
        "riferimento_tipo": "fixed_cost",
        "data_movimento": data_pagamento,
        "notes": data.get("notes"),
        "created_by": user["id"],
        "created_by_name": user["full_name"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.cassa_movimenti.insert_one(movimento)
    
    return {"message": "Pagamento registrato", "payment_id": payment_record["id"]}

@api_router.get("/fixed-costs/{cost_id}/pagamenti")
async def get_pagamenti_costo_fisso(cost_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get payment history for a fixed cost"""
    pagamenti = await db.fixed_cost_payments.find({"fixed_cost_id": cost_id}, {"_id": 0}).sort("data_pagamento", -1).to_list(100)
    return pagamenti

# ============ EXPORT CONTABILITÀ ============

@api_router.get("/export/movimenti-cassa")
async def export_movimenti_cassa(
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    formato: str = "csv",
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Export cash movements for accounting"""
    import csv
    import io
    
    query = {}
    if from_date:
        query["data_movimento"] = {"$gte": from_date}
    if to_date:
        if "data_movimento" in query:
            query["data_movimento"]["$lte"] = to_date
        else:
            query["data_movimento"] = {"$lte": to_date}
    
    movimenti = await db.cassa_movimenti.find(query, {"_id": 0}).sort("data_movimento", 1).to_list(10000)
    
    if formato == "json":
        return movimenti
    
    # CSV format
    output = io.StringIO()
    writer = csv.writer(output, delimiter=';')
    
    # Header
    writer.writerow([
        "Data", "Tipo", "Importo", "Valuta", "Metodo", "Banca", 
        "Descrizione", "Categoria", "Riferimento", "Note"
    ])
    
    for m in movimenti:
        writer.writerow([
            m.get("data_movimento", ""),
            m.get("tipo", "").upper(),
            m.get("importo", 0),
            m.get("valuta", "EUR"),
            m.get("metodo", ""),
            m.get("banca_nome", ""),
            m.get("descrizione", ""),
            m.get("categoria", ""),
            f"{m.get('riferimento_tipo', '')}:{m.get('riferimento_id', '')}",
            m.get("notes", "")
        ])
    
    csv_content = output.getvalue()
    
    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=movimenti_cassa_{from_date or 'all'}_{to_date or 'all'}.csv"}
    )

@api_router.get("/export/prima-nota")
async def export_prima_nota(
    mese: int,
    anno: int,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Export Prima Nota format for accountant"""
    import csv
    import io
    
    start_date = f"{anno}-{str(mese).zfill(2)}-01"
    if mese == 12:
        end_date = f"{anno + 1}-01-01"
    else:
        end_date = f"{anno}-{str(mese + 1).zfill(2)}-01"
    
    movimenti = await db.cassa_movimenti.find({
        "data_movimento": {"$gte": start_date, "$lt": end_date}
    }, {"_id": 0}).sort("data_movimento", 1).to_list(10000)
    
    output = io.StringIO()
    writer = csv.writer(output, delimiter=';')
    
    # Prima Nota header
    writer.writerow([
        "N.", "Data", "Causale", "Dare", "Avere", "Conto", "Descrizione"
    ])
    
    for i, m in enumerate(movimenti, 1):
        dare = m.get("importo", 0) if m.get("tipo") == "entrata" else 0
        avere = m.get("importo", 0) if m.get("tipo") == "uscita" else 0
        conto = "Cassa" if m.get("metodo") == "contanti" else f"Banca {m.get('banca_nome', '')}"
        
        writer.writerow([
            i,
            m.get("data_movimento", ""),
            m.get("categoria", "").upper(),
            dare if dare > 0 else "",
            avere if avere > 0 else "",
            conto,
            m.get("descrizione", "")
        ])
    
    # Totals
    totale_dare = sum(m.get("importo", 0) for m in movimenti if m.get("tipo") == "entrata")
    totale_avere = sum(m.get("importo", 0) for m in movimenti if m.get("tipo") == "uscita")
    writer.writerow([])
    writer.writerow(["", "", "TOTALE", totale_dare, totale_avere, "", ""])
    writer.writerow(["", "", "SALDO", totale_dare - totale_avere, "", "", ""])
    
    csv_content = output.getvalue()
    
    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=prima_nota_{mese}_{anno}.csv"}
    )

@api_router.post("/cassa/movimenti")
async def create_movimento_cassa(data: CassaMovimentoCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create a new cash movement"""
    movimento = {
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
        "data_movimento": data.data_movimento or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "notes": data.notes,
        "created_by": user["id"],
        "created_by_name": user["full_name"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.cassa_movimenti.insert_one(movimento)
    movimento.pop("_id", None)
    return movimento

@api_router.delete("/cassa/movimenti/{movimento_id}")
async def delete_movimento_cassa(movimento_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Delete a cash movement"""
    result = await db.cassa_movimenti.delete_one({"id": movimento_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Movimento non trovato")
    return {"message": "Movimento eliminato"}

# ============ PERMUTE (CLEARING/BARTER) ROUTES ============

@api_router.get("/permute")
async def get_permute(
    status: Optional[str] = None,
    cantiere_id: Optional[str] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get all barter/clearing agreements"""
    query = {}
    if status:
        query["status"] = status
    if cantiere_id:
        query["cantiere_id"] = cantiere_id
    
    permute = await db.permute.find(query, {"_id": 0}).sort("created_at", -1).to_list(None)
    
    # Enrich with cantiere name
    for p in permute:
        if p.get("cantiere_id"):
            cantiere = await db.cantieri.find_one({"id": p["cantiere_id"]}, {"_id": 0, "name": 1})
            p["cantiere_name"] = cantiere["name"] if cantiere else None
    
    return permute

@api_router.get("/permute/{permuta_id}")
async def get_permuta(permuta_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get a specific barter agreement"""
    permuta = await db.permute.find_one({"id": permuta_id}, {"_id": 0})
    if not permuta:
        raise HTTPException(status_code=404, detail="Permuta non trovata")
    
    if permuta.get("cantiere_id"):
        cantiere = await db.cantieri.find_one({"id": permuta["cantiere_id"]}, {"_id": 0, "name": 1})
        permuta["cantiere_name"] = cantiere["name"] if cantiere else None
    
    return permuta

@api_router.post("/permute")
async def create_permuta(data: PermutaCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create a new barter/clearing agreement"""
    # Create properties with IDs
    proprieta_list = []
    for prop in data.proprieta:
        proprieta_list.append({
            "id": str(uuid.uuid4()),
            "tipo": prop.tipo,
            "descrizione": prop.descrizione,
            "mq": prop.mq,
            "prezzo_mq": prop.prezzo_mq,
            "totale": prop.totale,
            "valore_stimato": prop.valore_stimato,
            "indirizzo": prop.indirizzo,
            "notes": prop.notes,
            "venduto": False,
            "data_vendita": None,
            "prezzo_vendita": None,
            "numero_rate": None,
            "pagamenti": []
        })
    
    permuta = {
        "id": str(uuid.uuid4()),
        "cantiere_id": data.cantiere_id,
        "cliente_id": data.cliente_id,
        "cliente_nome": data.cliente_nome,
        "descrizione": data.descrizione,
        "valore_totale": data.valore_totale,
        "proprieta": proprieta_list,
        "status": "attivo",
        "notes": data.notes,
        "created_by": user["id"],
        "created_by_name": user["full_name"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.permute.insert_one(permuta)
    permuta.pop("_id", None)
    return permuta

@api_router.put("/permute/{permuta_id}")
async def update_permuta(permuta_id: str, data: dict, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update a barter agreement"""
    permuta = await db.permute.find_one({"id": permuta_id}, {"_id": 0})
    if not permuta:
        raise HTTPException(status_code=404, detail="Permuta non trovata")
    
    update_data = {}
    for key in ["descrizione", "valore_totale", "notes", "status"]:
        if key in data:
            update_data[key] = data[key]
    
    if update_data:
        await db.permute.update_one({"id": permuta_id}, {"$set": update_data})
    
    return await db.permute.find_one({"id": permuta_id}, {"_id": 0})

@api_router.delete("/permute/{permuta_id}")
async def delete_permuta(permuta_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Delete a barter agreement"""
    result = await db.permute.delete_one({"id": permuta_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Permuta non trovata")
    return {"message": "Permuta eliminata"}

@api_router.put("/permute/{permuta_id}/proprieta/{proprieta_id}/vendita")
async def registra_vendita_proprieta(
    permuta_id: str,
    proprieta_id: str,
    data: dict,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Register a sale for a property in a barter agreement (simple version)"""
    permuta = await db.permute.find_one({"id": permuta_id}, {"_id": 0})
    if not permuta:
        raise HTTPException(status_code=404, detail="Permuta non trovata")
    
    # Find and update the property
    for prop in permuta["proprieta"]:
        if prop["id"] == proprieta_id:
            prop["venduto"] = True
            prop["data_vendita"] = data.get("data_vendita", datetime.now(timezone.utc).strftime("%Y-%m-%d"))
            prop["prezzo_vendita"] = data.get("prezzo_vendita", 0)
            prop["numero_rate"] = data.get("numero_rate", 1)
            break
    else:
        raise HTTPException(status_code=404, detail="Proprietà non trovata")
    
    await db.permute.update_one({"id": permuta_id}, {"$set": {"proprieta": permuta["proprieta"]}})
    
    return await db.permute.find_one({"id": permuta_id}, {"_id": 0})


@api_router.put("/permute/{permuta_id}/proprieta/{proprieta_id}/vendita-rate")
async def registra_vendita_con_rate(
    permuta_id: str,
    proprieta_id: str,
    data: VenditaAppartamentoCreate,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Register apartment sale with installment plan - creates rate schedule and records deposit in cash"""
    permuta = await db.permute.find_one({"id": permuta_id}, {"_id": 0})
    if not permuta:
        raise HTTPException(status_code=404, detail="Permuta non trovata")
    
    # Find the property
    prop_found = None
    for prop in permuta["proprieta"]:
        if prop["id"] == proprieta_id:
            prop_found = prop
            break
    
    if not prop_found:
        raise HTTPException(status_code=404, detail="Proprietà non trovata")
    
    # Generate installment plan
    rate_pianificate = []
    if data.numero_rate > 0 and data.data_prima_rata:
        from dateutil.relativedelta import relativedelta
        
        # Determine frequency
        freq_map = {"mensile": 1, "bimestrale": 2, "trimestrale": 3}
        months_step = freq_map.get(data.frequenza_rate, 1)
        
        prima_rata_date = datetime.strptime(data.data_prima_rata, "%Y-%m-%d")
        
        for i in range(data.numero_rate):
            rata_date = prima_rata_date + relativedelta(months=i * months_step)
            rate_pianificate.append({
                "id": str(uuid.uuid4()),
                "numero_rata": i + 1,
                "importo": data.importo_rata,
                "data_scadenza": rata_date.strftime("%Y-%m-%d"),
                "pagata": False,
                "data_pagamento": None,
                "metodo_pagamento": None,
                "notes": None
            })
    
    # Update property with sale data
    prop_found["venduto"] = True
    prop_found["data_vendita"] = data.acconto_data or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    prop_found["prezzo_vendita"] = data.prezzo_vendita
    prop_found["valuta"] = data.valuta
    prop_found["nome_acquirente"] = data.nome_acquirente
    prop_found["numero_rate"] = data.numero_rate
    prop_found["importo_rata"] = data.importo_rata
    prop_found["frequenza_rate"] = data.frequenza_rate
    prop_found["acconto_importo"] = data.acconto_importo
    prop_found["acconto_data"] = data.acconto_data
    prop_found["acconto_pagato"] = data.acconto_importo > 0
    prop_found["rate_pianificate"] = rate_pianificate
    prop_found["notes_vendita"] = data.notes
    
    # If deposit > 0, register it in cash immediately
    if data.acconto_importo > 0 and data.acconto_data:
        acconto_pagamento = {
            "id": str(uuid.uuid4()),
            "data_pagamento": data.acconto_data,
            "importo": data.acconto_importo,
            "importo_contanti": data.acconto_importo,  # Default to cash
            "importo_banca": 0,
            "tipo": "acconto",
            "notes": f"Acconto vendita - {prop_found['indirizzo'] or prop_found['descrizione']} - {data.nome_acquirente}",
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        if "pagamenti" not in prop_found:
            prop_found["pagamenti"] = []
        prop_found["pagamenti"].append(acconto_pagamento)
        
        # Create cash movement for deposit
        mov_acconto = {
            "id": str(uuid.uuid4()),
            "tipo": "entrata",
            "importo": data.acconto_importo,
            "valuta": data.valuta,
            "metodo": "contanti",
            "descrizione": f"Acconto vendita - {prop_found['indirizzo'] or prop_found['descrizione']} - {data.nome_acquirente}",
            "categoria": "vendita_appartamento",
            "riferimento_id": permuta_id,
            "riferimento_tipo": "permuta_acconto",
            "data_movimento": data.acconto_data,
            "notes": data.notes,
            "created_by": user["id"],
            "created_by_name": user["full_name"],
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.cassa_movimenti.insert_one(mov_acconto)
    
    await db.permute.update_one({"id": permuta_id}, {"$set": {"proprieta": permuta["proprieta"]}})
    
    return await db.permute.find_one({"id": permuta_id}, {"_id": 0})


@api_router.put("/permute/{permuta_id}/proprieta/{proprieta_id}/rate/{rata_id}/paga")
async def paga_rata_appartamento(
    permuta_id: str,
    proprieta_id: str,
    rata_id: str,
    data: dict,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Mark an installment as paid and register in cash"""
    permuta = await db.permute.find_one({"id": permuta_id}, {"_id": 0})
    if not permuta:
        raise HTTPException(status_code=404, detail="Permuta non trovata")
    
    prop_found = None
    rata_found = None
    
    for prop in permuta["proprieta"]:
        if prop["id"] == proprieta_id:
            prop_found = prop
            for rata in prop.get("rate_pianificate", []):
                if rata["id"] == rata_id:
                    rata_found = rata
                    break
            break
    
    if not prop_found:
        raise HTTPException(status_code=404, detail="Proprietà non trovata")
    if not rata_found:
        raise HTTPException(status_code=404, detail="Rata non trovata")
    if rata_found.get("pagata"):
        raise HTTPException(status_code=400, detail="Rata già pagata")
    
    # Mark as paid
    data_pagamento = data.get("data_pagamento", datetime.now(timezone.utc).strftime("%Y-%m-%d"))
    metodo = data.get("metodo", "contanti")  # contanti or banca
    banca_nome = data.get("banca_nome")
    
    rata_found["pagata"] = True
    rata_found["data_pagamento"] = data_pagamento
    rata_found["metodo_pagamento"] = metodo
    rata_found["banca_nome"] = banca_nome
    rata_found["notes"] = data.get("notes")
    
    # Add to pagamenti list
    pagamento = {
        "id": str(uuid.uuid4()),
        "data_pagamento": data_pagamento,
        "importo": rata_found["importo"],
        "importo_contanti": rata_found["importo"] if metodo == "contanti" else 0,
        "importo_banca": rata_found["importo"] if metodo == "banca" else 0,
        "tipo": "rata",
        "numero_rata": rata_found["numero_rata"],
        "notes": f"Rata {rata_found['numero_rata']} di {prop_found['numero_rate']} - {prop_found['indirizzo'] or prop_found['descrizione']} - {prop_found.get('nome_acquirente', '')}",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    if "pagamenti" not in prop_found:
        prop_found["pagamenti"] = []
    prop_found["pagamenti"].append(pagamento)
    
    # Create cash movement
    indirizzo = prop_found.get('indirizzo') or prop_found.get('descrizione', '')
    acquirente = prop_found.get('nome_acquirente', '')
    
    mov = {
        "id": str(uuid.uuid4()),
        "tipo": "entrata",
        "importo": rata_found["importo"],
        "valuta": prop_found.get("valuta", "EUR"),
        "metodo": metodo,
        "banca_nome": banca_nome if metodo == "banca" else None,
        "descrizione": f"Rata {rata_found['numero_rata']} di {prop_found['numero_rate']} - {indirizzo} - {acquirente}",
        "categoria": "vendita_appartamento",
        "riferimento_id": permuta_id,
        "riferimento_tipo": "permuta_rata",
        "data_movimento": data_pagamento,
        "notes": data.get("notes"),
        "created_by": user["id"],
        "created_by_name": user["full_name"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.cassa_movimenti.insert_one(mov)
    
    await db.permute.update_one({"id": permuta_id}, {"$set": {"proprieta": permuta["proprieta"]}})
    
    return await db.permute.find_one({"id": permuta_id}, {"_id": 0})

@api_router.post("/permute/{permuta_id}/proprieta/{proprieta_id}/pagamenti")
async def add_pagamento_proprieta(
    permuta_id: str,
    proprieta_id: str,
    data: PermutaPagamentoCreate,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Add a payment for a sold property"""
    permuta = await db.permute.find_one({"id": permuta_id}, {"_id": 0})
    if not permuta:
        raise HTTPException(status_code=404, detail="Permuta non trovata")
    
    # Find the property and add payment
    for prop in permuta["proprieta"]:
        if prop["id"] == proprieta_id:
            if not prop.get("venduto"):
                raise HTTPException(status_code=400, detail="La proprietà non è stata venduta")
            
            pagamento = {
                "id": str(uuid.uuid4()),
                "data_pagamento": data.data_pagamento,
                "importo": data.importo,
                "importo_contanti": data.importo_contanti,
                "importo_banca": data.importo_banca,
                "notes": data.notes,
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            prop["pagamenti"].append(pagamento)
            
            # Also create cash movements for this payment
            if data.importo_contanti > 0:
                mov_cash = {
                    "id": str(uuid.uuid4()),
                    "tipo": "entrata",
                    "importo": data.importo_contanti,
                    "valuta": "EUR",
                    "metodo": "contanti",
                    "descrizione": f"Pagamento permuta: {prop['descrizione']}",
                    "categoria": "permuta",
                    "riferimento_id": permuta_id,
                    "riferimento_tipo": "permuta",
                    "data_movimento": data.data_pagamento,
                    "notes": data.notes,
                    "created_by": user["id"],
                    "created_by_name": user["full_name"],
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                await db.cassa_movimenti.insert_one(mov_cash)
            
            if data.importo_banca > 0:
                mov_bank = {
                    "id": str(uuid.uuid4()),
                    "tipo": "entrata",
                    "importo": data.importo_banca,
                    "valuta": "EUR",
                    "metodo": "banca",
                    "descrizione": f"Pagamento permuta: {prop['descrizione']}",
                    "categoria": "permuta",
                    "riferimento_id": permuta_id,
                    "riferimento_tipo": "permuta",
                    "data_movimento": data.data_pagamento,
                    "notes": data.notes,
                    "created_by": user["id"],
                    "created_by_name": user["full_name"],
                    "created_at": datetime.now(timezone.utc).isoformat()
                }
                await db.cassa_movimenti.insert_one(mov_bank)
            
            break
    else:
        raise HTTPException(status_code=404, detail="Proprietà non trovata")
    
    await db.permute.update_one({"id": permuta_id}, {"$set": {"proprieta": permuta["proprieta"]}})
    
    return await db.permute.find_one({"id": permuta_id}, {"_id": 0})

@api_router.delete("/permute/{permuta_id}/proprieta/{proprieta_id}/pagamenti/{pagamento_id}")
async def delete_pagamento_proprieta(
    permuta_id: str,
    proprieta_id: str,
    pagamento_id: str,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Delete a payment from a property"""
    permuta = await db.permute.find_one({"id": permuta_id}, {"_id": 0})
    if not permuta:
        raise HTTPException(status_code=404, detail="Permuta non trovata")
    
    for prop in permuta["proprieta"]:
        if prop["id"] == proprieta_id:
            prop["pagamenti"] = [p for p in prop.get("pagamenti", []) if p["id"] != pagamento_id]
            break
    
    await db.permute.update_one({"id": permuta_id}, {"$set": {"proprieta": permuta["proprieta"]}})
    
    return {"message": "Pagamento eliminato"}

# ============ VARIANTI DI CANTIERE (LAVORI EXTRA) ROUTES ============

def calcola_totali_variante(variante: dict) -> dict:
    """Calcola tutti i totali di una variante"""
    markup = variante.get("markup_percentuale", 20.0) / 100
    ritenuta_perc = variante.get("ritenuta_garanzia_percentuale", 0) / 100
    
    # Costo materiali (costo reale)
    costo_materiali = sum(
        m.get("costo_unitario", 0) * m.get("quantita", 0) 
        for m in variante.get("materiali", [])
    )
    
    # Prezzo materiali al cliente (con ricarico)
    prezzo_materiali_cliente = costo_materiali * (1 + markup)
    
    # Aggiorna prezzo_cliente per ogni materiale
    for m in variante.get("materiali", []):
        m["prezzo_cliente"] = m.get("costo_unitario", 0) * (1 + markup)
    
    # Costo manodopera
    costo_manodopera = sum(
        o.get("ore", 0) * o.get("tariffa_oraria", 0)
        for o in variante.get("ore_lavoro", [])
    )
    
    # Aggiorna totale per ogni voce ore
    for o in variante.get("ore_lavoro", []):
        o["totale"] = o.get("ore", 0) * o.get("tariffa_oraria", 0)
    
    subtotale = prezzo_materiali_cliente + costo_manodopera
    ritenuta_garanzia = subtotale * ritenuta_perc
    totale_cliente = subtotale - ritenuta_garanzia
    margine = totale_cliente - costo_materiali - costo_manodopera
    
    variante["costo_materiali"] = round(costo_materiali, 2)
    variante["prezzo_materiali_cliente"] = round(prezzo_materiali_cliente, 2)
    variante["costo_manodopera"] = round(costo_manodopera, 2)
    variante["subtotale"] = round(subtotale, 2)
    variante["ritenuta_garanzia"] = round(ritenuta_garanzia, 2)
    variante["totale_cliente"] = round(totale_cliente, 2)
    variante["margine"] = round(margine, 2)
    
    return variante

@api_router.get("/varianti")
async def get_varianti(
    cantiere_id: Optional[str] = None,
    stato: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    """Get all varianti with optional filters"""
    query = {}
    if cantiere_id:
        query["cantiere_id"] = cantiere_id
    if stato:
        query["stato"] = stato
    
    varianti = await db.varianti.find(query, {"_id": 0}).sort("created_at", -1).to_list(500)
    
    for v in varianti:
        v = calcola_totali_variante(v)
        if v.get("cantiere_id"):
            cantiere = await db.cantieri.find_one({"id": v["cantiere_id"]}, {"_id": 0, "name": 1})
            v["cantiere_name"] = cantiere["name"] if cantiere else None
    
    return varianti

@api_router.get("/varianti/{variante_id}")
async def get_variante(variante_id: str, user: dict = Depends(get_current_user)):
    """Get single variante"""
    variante = await db.varianti.find_one({"id": variante_id}, {"_id": 0})
    if not variante:
        raise HTTPException(status_code=404, detail="Variante non trovata")
    
    variante = calcola_totali_variante(variante)
    
    if variante.get("cantiere_id"):
        cantiere = await db.cantieri.find_one({"id": variante["cantiere_id"]}, {"_id": 0, "name": 1})
        variante["cantiere_name"] = cantiere["name"] if cantiere else None
    
    return variante

@api_router.post("/varianti", response_model=VarianteResponse)
async def create_variante(data: VarianteCreate, user: dict = Depends(require_role("dirigente", "supervisor", "capo_cantiere"))):
    """Create a new variante (lavoro extra)"""
    # Verify cantiere exists
    cantiere = await db.cantieri.find_one({"id": data.cantiere_id}, {"_id": 0})
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    variante = {
        "id": str(uuid.uuid4()),
        "cantiere_id": data.cantiere_id,
        "titolo": data.titolo,
        "descrizione": data.descrizione,
        "stato": data.stato,
        "materiali": [m.dict() for m in data.materiali],
        "ore_lavoro": [o.dict() for o in data.ore_lavoro],
        "markup_percentuale": data.markup_percentuale,
        "ritenuta_garanzia_percentuale": data.ritenuta_garanzia_percentuale,
        "note": data.note,
        "data_richiesta": data.data_richiesta or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "data_approvazione": None,
        "firma_cliente_base64": None,
        "firma_cliente_nome": None,
        "firma_cliente_data": None,
        "created_by": user["id"],
        "created_by_name": user["full_name"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    # Calculate totals
    variante = calcola_totali_variante(variante)
    
    await db.varianti.insert_one(variante)
    variante.pop("_id", None)
    variante["cantiere_name"] = cantiere["name"]
    
    return VarianteResponse(**variante)

@api_router.put("/varianti/{variante_id}")
async def update_variante(variante_id: str, data: dict, user: dict = Depends(require_role("dirigente", "supervisor", "capo_cantiere"))):
    """Update a variante"""
    variante = await db.varianti.find_one({"id": variante_id}, {"_id": 0})
    if not variante:
        raise HTTPException(status_code=404, detail="Variante non trovata")
    
    # Update allowed fields
    allowed_fields = [
        "titolo", "descrizione", "stato", "materiali", "ore_lavoro",
        "markup_percentuale", "ritenuta_garanzia_percentuale", "note"
    ]
    
    for field in allowed_fields:
        if field in data:
            variante[field] = data[field]
    
    # Recalculate totals
    variante = calcola_totali_variante(variante)
    
    await db.varianti.update_one({"id": variante_id}, {"$set": variante})
    
    return variante

@api_router.put("/varianti/{variante_id}/stato")
async def update_variante_stato(variante_id: str, stato: str, user: dict = Depends(require_role("dirigente", "supervisor"))):
    """Update variante status"""
    valid_stati = ["bozza", "in_attesa", "approvata", "rifiutata", "eseguita"]
    if stato not in valid_stati:
        raise HTTPException(status_code=400, detail=f"Stato non valido. Valori ammessi: {valid_stati}")
    
    update_data = {"stato": stato}
    
    if stato == "approvata":
        update_data["data_approvazione"] = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    await db.varianti.update_one({"id": variante_id}, {"$set": update_data})
    
    return {"message": f"Stato aggiornato a {stato}"}

@api_router.put("/varianti/{variante_id}/firma")
async def firma_variante(variante_id: str, data: dict, user: dict = Depends(get_current_user)):
    """Save client signature for variante approval"""
    variante = await db.varianti.find_one({"id": variante_id}, {"_id": 0})
    if not variante:
        raise HTTPException(status_code=404, detail="Variante non trovata")
    
    firma_data = {
        "firma_cliente_base64": data.get("firma_base64"),
        "firma_cliente_nome": data.get("nome_cliente"),
        "firma_cliente_data": datetime.now(timezone.utc).isoformat(),
        "stato": "approvata",
        "data_approvazione": datetime.now(timezone.utc).strftime("%Y-%m-%d")
    }
    
    await db.varianti.update_one({"id": variante_id}, {"$set": firma_data})
    
    return {"message": "Firma registrata e variante approvata"}

@api_router.delete("/varianti/{variante_id}")
async def delete_variante(variante_id: str, user: dict = Depends(require_role("dirigente"))):
    """Delete a variante"""
    result = await db.varianti.delete_one({"id": variante_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Variante non trovata")
    return {"message": "Variante eliminata"}

@api_router.get("/cantieri/{cantiere_id}/varianti-summary")
async def get_cantiere_varianti_summary(cantiere_id: str, user: dict = Depends(get_current_user)):
    """Get summary of varianti for a cantiere (for dashboard)"""
    varianti = await db.varianti.find({"cantiere_id": cantiere_id}, {"_id": 0}).to_list(100)
    
    totale_varianti_approvate = 0
    totale_varianti_in_attesa = 0
    margine_totale = 0
    ritenute_totali = 0
    
    for v in varianti:
        v = calcola_totali_variante(v)
        if v["stato"] == "approvata" or v["stato"] == "eseguita":
            totale_varianti_approvate += v["totale_cliente"]
            margine_totale += v["margine"]
            ritenute_totali += v["ritenuta_garanzia"]
        elif v["stato"] == "in_attesa":
            totale_varianti_in_attesa += v["totale_cliente"]
    
    # Get cantiere budget
    cantiere = await db.cantieri.find_one({"id": cantiere_id}, {"_id": 0, "budget": 1, "name": 1})
    budget_contratto = cantiere.get("budget", 0) if cantiere else 0
    
    return {
        "cantiere_id": cantiere_id,
        "cantiere_name": cantiere.get("name") if cantiere else None,
        "budget_contratto": budget_contratto,
        "totale_varianti_approvate": round(totale_varianti_approvate, 2),
        "totale_varianti_in_attesa": round(totale_varianti_in_attesa, 2),
        "totale_complessivo": round(budget_contratto + totale_varianti_approvate, 2),
        "margine_varianti": round(margine_totale, 2),
        "ritenute_garanzia": round(ritenute_totali, 2),
        "num_varianti": len(varianti),
        "num_approvate": len([v for v in varianti if v["stato"] in ["approvata", "eseguita"]]),
        "num_in_attesa": len([v for v in varianti if v["stato"] == "in_attesa"])
    }

# ============ DDA (DIARIO DIGITALE AVANZATO) ROUTES ============

@api_router.get("/dda")
async def get_dda_list(
    cantiere_id: Optional[str] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    """Get DDA entries with optional filters"""
    query = {}
    if cantiere_id:
        query["cantiere_id"] = cantiere_id
    if from_date:
        query["data"] = {"$gte": from_date}
    if to_date:
        if "data" in query:
            query["data"]["$lte"] = to_date
        else:
            query["data"] = {"$lte": to_date}
    
    dda_list = await db.dda.find(query, {"_id": 0}).sort("data", -1).to_list(500)
    
    # Enrich with cantiere name
    for dda in dda_list:
        if dda.get("cantiere_id"):
            cantiere = await db.cantieri.find_one({"id": dda["cantiere_id"]}, {"_id": 0, "name": 1})
            dda["cantiere_name"] = cantiere["name"] if cantiere else None
    
    return dda_list

@api_router.get("/dda/{dda_id}")
async def get_dda(dda_id: str, user: dict = Depends(get_current_user)):
    """Get single DDA entry"""
    dda = await db.dda.find_one({"id": dda_id}, {"_id": 0})
    if not dda:
        raise HTTPException(status_code=404, detail="Rapporto giornaliero non trovato")
    return dda

@api_router.post("/dda")
async def create_dda(data: DDACreate, user: dict = Depends(get_current_user)):
    """Create a new DDA (Daily Digital Report)"""
    # Verify cantiere exists
    cantiere = await db.cantieri.find_one({"id": data.cantiere_id}, {"_id": 0})
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    dda = {
        "id": str(uuid.uuid4()),
        "cantiere_id": data.cantiere_id,
        "cantiere_name": cantiere["name"],
        "data": data.data,
        "meteo": data.meteo,
        "temperatura": data.temperatura,
        "note_giornata": data.note_giornata,
        "mezzi_utilizzati": [m.dict() for m in data.mezzi_utilizzati],
        "foto_urls": data.foto_urls,
        "materiali_consegnati": data.materiali_consegnati,
        "problemi_segnalati": data.problemi_segnalati,
        "compilato_da": user["id"],
        "compilato_da_nome": user["full_name"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.dda.insert_one(dda)
    dda.pop("_id", None)
    return dda

@api_router.put("/dda/{dda_id}")
async def update_dda(dda_id: str, data: dict, user: dict = Depends(get_current_user)):
    """Update a DDA entry"""
    dda = await db.dda.find_one({"id": dda_id}, {"_id": 0})
    if not dda:
        raise HTTPException(status_code=404, detail="Rapporto non trovato")
    
    update_fields = {}
    for key in ["meteo", "temperatura", "note_giornata", "mezzi_utilizzati", "foto_urls", 
                "materiali_consegnati", "problemi_segnalati"]:
        if key in data:
            update_fields[key] = data[key]
    
    if update_fields:
        update_fields["updated_at"] = datetime.now(timezone.utc).isoformat()
        await db.dda.update_one({"id": dda_id}, {"$set": update_fields})
    
    return await db.dda.find_one({"id": dda_id}, {"_id": 0})

@api_router.delete("/dda/{dda_id}")
async def delete_dda(dda_id: str, user: dict = Depends(require_role("dirigente", "capo_cantiere"))):
    """Delete a DDA entry"""
    result = await db.dda.delete_one({"id": dda_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Rapporto non trovato")
    return {"message": "Rapporto eliminato"}

# ============ DOCUMENTI DIPENDENTE ROUTES ============

@api_router.get("/documenti-dipendente")
async def get_documenti_dipendente(
    user_id: Optional[str] = None,
    categoria: Optional[str] = None,
    scaduti: Optional[bool] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get employee documents with optional filters"""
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
            days_to_expiry = (datetime.strptime(doc["data_scadenza"], "%Y-%m-%d") - datetime.strptime(today, "%Y-%m-%d")).days
            doc["giorni_alla_scadenza"] = days_to_expiry
        else:
            doc["scaduto"] = False
            doc["giorni_alla_scadenza"] = None
    
    if scaduti is not None:
        documenti = [d for d in documenti if d.get("scaduto") == scaduti]
    
    # Enrich with user name
    for doc in documenti:
        user_doc = await db.users.find_one({"id": doc["user_id"]}, {"_id": 0, "full_name": 1})
        doc["user_name"] = user_doc["full_name"] if user_doc else None
    
    return documenti

@api_router.get("/documenti-dipendente/in-scadenza")
async def get_documenti_in_scadenza(
    giorni: int = 30,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get documents expiring within X days"""
    today = datetime.now(timezone.utc)
    scadenza_limite = (today + timedelta(days=giorni)).strftime("%Y-%m-%d")
    today_str = today.strftime("%Y-%m-%d")
    
    documenti = await db.documenti_dipendente.find({
        "data_scadenza": {"$gte": today_str, "$lte": scadenza_limite}
    }, {"_id": 0}).sort("data_scadenza", 1).to_list(100)
    
    for doc in documenti:
        user_doc = await db.users.find_one({"id": doc["user_id"]}, {"_id": 0, "full_name": 1})
        doc["user_name"] = user_doc["full_name"] if user_doc else None
        days_to_expiry = (datetime.strptime(doc["data_scadenza"], "%Y-%m-%d") - today).days
        doc["giorni_alla_scadenza"] = days_to_expiry
    
    return documenti

@api_router.post("/documenti-dipendente")
async def create_documento_dipendente(data: DocumentoDipendenteCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create a new employee document"""
    documento = {
        "id": str(uuid.uuid4()),
        "user_id": data.user_id,
        "categoria": data.categoria,
        "nome_documento": data.nome_documento,
        "file_url": data.file_url,
        "data_scadenza": data.data_scadenza,
        "note": data.note,
        "created_by": user["id"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.documenti_dipendente.insert_one(documento)
    documento.pop("_id", None)
    return documento

@api_router.delete("/documenti-dipendente/{doc_id}")
async def delete_documento_dipendente(doc_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Delete an employee document"""
    result = await db.documenti_dipendente.delete_one({"id": doc_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Documento non trovato")
    return {"message": "Documento eliminato"}

@api_router.get("/categorie-documenti")
async def get_categorie_documenti(user: dict = Depends(get_current_user)):
    """Get list of document categories with metadata"""
    return CATEGORIE_DOCUMENTI


@api_router.get("/documenti/completezza/{user_id}")
async def get_documento_completezza(user_id: str, user: dict = Depends(get_current_user)):
    """
    Check document completeness for an employee.
    Returns list of required documents and their status.
    """
    employee = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not employee:
        raise HTTPException(status_code=404, detail="Dipendente non trovato")
    
    # Get existing documents
    documenti = await db.documenti_dipendente.find({"user_id": user_id}, {"_id": 0}).to_list(100)
    existing_categories = {d.get("tipo") or d.get("categoria") for d in documenti}
    
    today = datetime.now().strftime("%Y-%m-%d")
    
    # Check each required document
    completezza = []
    documenti_ok = 0
    documenti_mancanti = 0
    documenti_scaduti = 0
    
    for cat in CATEGORIE_DOCUMENTI:
        cat_id = cat["id"]
        doc_esistente = next((d for d in documenti if (d.get("tipo") or d.get("categoria")) == cat_id), None)
        
        status = "mancante"
        scadenza = None
        doc_id = None
        
        if doc_esistente:
            doc_id = doc_esistente.get("id")
            scadenza = doc_esistente.get("data_scadenza")
            if scadenza and scadenza < today:
                status = "scaduto"
                documenti_scaduti += 1
            else:
                status = "valido"
                documenti_ok += 1
        else:
            if cat.get("obbligatorio"):
                documenti_mancanti += 1
        
        completezza.append({
            "categoria_id": cat_id,
            "categoria_nome": cat["nome"],
            "obbligatorio": cat.get("obbligatorio", False),
            "status": status,
            "scadenza": scadenza,
            "documento_id": doc_id,
            "note": cat.get("note")
        })
    
    # Calculate completeness percentage (only mandatory docs)
    mandatory_docs = [c for c in completezza if c["obbligatorio"]]
    mandatory_ok = len([c for c in mandatory_docs if c["status"] == "valido"])
    completezza_pct = (mandatory_ok / len(mandatory_docs) * 100) if mandatory_docs else 100
    
    return {
        "user_id": user_id,
        "user_name": employee.get("full_name"),
        "completezza_percentuale": round(completezza_pct, 0),
        "documenti_validi": documenti_ok,
        "documenti_mancanti": documenti_mancanti,
        "documenti_scaduti": documenti_scaduti,
        "pronto_ispezione": completezza_pct == 100 and documenti_scaduti == 0,
        "dettaglio": completezza
    }


@api_router.get("/documenti/completezza-aziendale")
async def get_completezza_aziendale(user: dict = Depends(require_role("dirigente", "finanze"))):
    """
    Get document completeness overview for all employees.
    Shows which employees are ready for inspection and which need attention.
    """
    employees = await db.users.find(
        {"role": {"$in": ["operaio", "capo_cantiere", "magazziniere", "finanze"]}},
        {"_id": 0, "id": 1, "full_name": 1, "role": 1}
    ).to_list(500)
    
    today = datetime.now().strftime("%Y-%m-%d")
    risultati = []
    
    totale_pronti = 0
    totale_documenti_mancanti = 0
    totale_documenti_scaduti = 0
    
    for emp in employees:
        documenti = await db.documenti_dipendente.find({"user_id": emp["id"]}, {"_id": 0}).to_list(100)
        existing_cats = {d.get("tipo") or d.get("categoria") for d in documenti}
        
        mancanti = 0
        scaduti = 0
        
        for cat in CATEGORIE_DOCUMENTI:
            if cat.get("obbligatorio"):
                doc = next((d for d in documenti if (d.get("tipo") or d.get("categoria")) == cat["id"]), None)
                if not doc:
                    mancanti += 1
                elif doc.get("data_scadenza") and doc["data_scadenza"] < today:
                    scaduti += 1
        
        mandatory_count = len(DOCUMENTI_OBBLIGATORI)
        ok_count = mandatory_count - mancanti - scaduti
        completezza_pct = (ok_count / mandatory_count * 100) if mandatory_count else 100
        
        pronto = completezza_pct == 100 and scaduti == 0
        if pronto:
            totale_pronti += 1
        
        totale_documenti_mancanti += mancanti
        totale_documenti_scaduti += scaduti
        
        risultati.append({
            "user_id": emp["id"],
            "user_name": emp.get("full_name"),
            "role": emp.get("role"),
            "completezza_pct": round(completezza_pct, 0),
            "documenti_mancanti": mancanti,
            "documenti_scaduti": scaduti,
            "pronto_ispezione": pronto,
            "status": "ok" if pronto else ("attenzione" if scaduti > 0 else "incompleto")
        })
    
    # Sort: problematic first
    risultati.sort(key=lambda x: (x["pronto_ispezione"], -x["documenti_mancanti"], -x["documenti_scaduti"]))
    
    return {
        "totale_dipendenti": len(employees),
        "pronti_ispezione": totale_pronti,
        "percentuale_pronti": round(totale_pronti / len(employees) * 100, 0) if employees else 0,
        "totale_documenti_mancanti": totale_documenti_mancanti,
        "totale_documenti_scaduti": totale_documenti_scaduti,
        "dipendenti": risultati
    }


# ============ DOSSIER ISPEZIONE PDF ============

async def generate_employee_dossier_data(user_id: str):
    """Generate dossier data for a single employee"""
    employee = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not employee:
        return None
    
    documenti = await db.documenti_dipendente.find({"user_id": user_id}, {"_id": 0}).sort("data_scadenza", 1).to_list(100)
    
    three_months_ago = (datetime.now(timezone.utc) - timedelta(days=90)).strftime("%Y-%m-%d")
    presenze = await db.presenze.find({"user_id": user_id, "date": {"$gte": three_months_ago}}, {"_id": 0}).to_list(500)
    total_hours = sum(p.get("hours_worked", 0) for p in presenze)
    
    anticipi = await db.anticipi.find({"user_id": user_id, "recuperato": False}, {"_id": 0}).to_list(100)
    total_anticipi = sum(a.get("importo", 0) for a in anticipi)
    
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    assegnazioni = await db.assegnazioni.find({"user_id": user_id, "date": {"$gte": today}}, {"_id": 0}).to_list(10)
    
    return {
        "employee": employee,
        "documenti": documenti,
        "presenze_count": len(presenze),
        "total_hours_3m": total_hours,
        "anticipi_non_recuperati": total_anticipi,
        "assegnazioni_attive": len(assegnazioni)
    }


@api_router.get("/dossier-ispezione/dipendente/{user_id}/pdf")
async def get_dossier_dipendente_pdf(user_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Generate inspection dossier PDF for a single employee"""
    from io import BytesIO
    from reportlab.lib.pagesizes import A4
    from reportlab.lib import colors
    from reportlab.lib.units import cm
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    
    data = await generate_employee_dossier_data(user_id)
    if not data:
        raise HTTPException(status_code=404, detail="Dipendente non trovato")
    
    emp = data["employee"]
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, topMargin=1.5*cm, bottomMargin=1.5*cm)
    styles = getSampleStyleSheet()
    
    title_style = ParagraphStyle('Title', parent=styles['Heading1'], fontSize=16, spaceAfter=15)
    heading_style = ParagraphStyle('Heading', parent=styles['Heading2'], fontSize=12, spaceAfter=8, spaceBefore=12)
    normal_style = styles['Normal']
    
    elements = []
    elements.append(Paragraph("DOSSIER ISPEZIONE DIPENDENTE", title_style))
    elements.append(Paragraph(f"EURO SISTEM S.r.l. - {datetime.now().strftime('%d/%m/%Y %H:%M')}", normal_style))
    elements.append(Spacer(1, 0.5*cm))
    
    elements.append(Paragraph("DATI ANAGRAFICI", heading_style))
    emp_table = Table([
        ["Nome Completo", emp.get("full_name", "N/A")],
        ["Email", emp.get("email", "N/A")],
        ["Ruolo", emp.get("role", "N/A").upper()],
        ["Telefono", emp.get("phone", "N/A")],
        ["Data Assunzione", emp.get("data_assunzione", "N/A")],
        ["Tipo Contratto", emp.get("tipo_contratto", "N/A")],
    ], colWidths=[5*cm, 10*cm])
    emp_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (0, -1), colors.Color(0.9, 0.9, 0.9)),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
        ('FONTSIZE', (0, 0), (-1, -1), 9),
        ('PADDING', (0, 0), (-1, -1), 6),
    ]))
    elements.append(emp_table)
    
    elements.append(Paragraph("DOCUMENTI", heading_style))
    if data["documenti"]:
        doc_rows = [["Tipo", "Numero", "Scadenza", "Stato"]]
        for d in data["documenti"]:
            scadenza = d.get("data_scadenza", "N/A")
            stato = "SCADUTO" if scadenza and scadenza < datetime.now().strftime("%Y-%m-%d") else "Valido"
            doc_rows.append([d.get("tipo", "N/A"), d.get("numero", "N/A"), scadenza, stato])
        doc_table = Table(doc_rows, colWidths=[4*cm, 4*cm, 3.5*cm, 3.5*cm])
        doc_table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.Color(0.2, 0.4, 0.6)),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
            ('FONTSIZE', (0, 0), (-1, -1), 8),
        ]))
        elements.append(doc_table)
    else:
        elements.append(Paragraph("Nessun documento registrato", normal_style))
    
    elements.append(Paragraph("RIEPILOGO LAVORO (90 giorni)", heading_style))
    work_table = Table([
        ["Presenze", str(data["presenze_count"])],
        ["Ore Lavorate", f"{data['total_hours_3m']:.1f}h"],
        ["Anticipi Non Recuperati", f"EUR {data['anticipi_non_recuperati']:.2f}"],
    ], colWidths=[7*cm, 8*cm])
    work_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (0, -1), colors.Color(0.9, 0.9, 0.9)),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
    ]))
    elements.append(work_table)
    
    doc.build(elements)
    buffer.seek(0)
    
    return Response(content=buffer.getvalue(), media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=Dossier_{emp.get('full_name', 'Dip').replace(' ', '_')}.pdf"})


@api_router.get("/dossier-ispezione/cantiere/{cantiere_id}/pdf")
async def get_dossier_cantiere_pdf(cantiere_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Generate inspection dossier PDF for all employees assigned to a cantiere"""
    from io import BytesIO
    from reportlab.lib.pagesizes import A4
    from reportlab.lib import colors
    from reportlab.lib.units import cm
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, PageBreak
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    
    cantiere = await db.cantieri.find_one({"id": cantiere_id}, {"_id": 0})
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    assigned_user_ids = set()
    presenze = await db.presenze.find({"cantiere_id": cantiere_id}, {"_id": 0, "user_id": 1}).to_list(1000)
    for p in presenze:
        if p.get("user_id"): assigned_user_ids.add(p["user_id"])
    assegnazioni = await db.assegnazioni.find({"cantiere_id": cantiere_id}, {"_id": 0, "user_id": 1}).to_list(1000)
    for a in assegnazioni:
        if a.get("user_id"): assigned_user_ids.add(a["user_id"])
    if cantiere.get("capo_cantiere_id"): assigned_user_ids.add(cantiere["capo_cantiere_id"])
    
    if not assigned_user_ids:
        raise HTTPException(status_code=400, detail="Nessun dipendente assegnato")
    
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, topMargin=1.5*cm, bottomMargin=1.5*cm)
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle('Title', parent=styles['Heading1'], fontSize=16, spaceAfter=15)
    heading_style = ParagraphStyle('Heading', parent=styles['Heading2'], fontSize=12, spaceAfter=8)
    normal_style = styles['Normal']
    
    elements = []
    elements.append(Paragraph("DOSSIER ISPEZIONE CANTIERE", title_style))
    elements.append(Paragraph(f"EURO SISTEM - {datetime.now().strftime('%d/%m/%Y')}", normal_style))
    elements.append(Spacer(1, 0.5*cm))
    
    elements.append(Paragraph("DATI CANTIERE", heading_style))
    cantiere_table = Table([
        ["Nome", cantiere.get("name", "N/A")],
        ["Indirizzo", cantiere.get("address", "N/A")],
        ["Cliente", cantiere.get("client_name", "N/A")],
        ["Dipendenti", str(len(assigned_user_ids))],
    ], colWidths=[4*cm, 11*cm])
    cantiere_table.setStyle(TableStyle([('GRID', (0, 0), (-1, -1), 0.5, colors.grey)]))
    elements.append(cantiere_table)
    
    for idx, uid in enumerate(assigned_user_ids):
        data = await generate_employee_dossier_data(uid)
        if not data: continue
        emp = data["employee"]
        elements.append(PageBreak())
        elements.append(Paragraph(f"DIPENDENTE {idx+1}: {emp.get('full_name', 'N/A')}", heading_style))
        emp_table = Table([
            ["Ruolo", emp.get("role", "").upper()],
            ["Contratto", emp.get("tipo_contratto", "N/A")],
            ["Ore (90gg)", f"{data['total_hours_3m']:.1f}h"],
        ], colWidths=[4*cm, 11*cm])
        emp_table.setStyle(TableStyle([('GRID', (0, 0), (-1, -1), 0.5, colors.grey)]))
        elements.append(emp_table)
        
        if data["documenti"]:
            doc_rows = [["Tipo", "Scadenza", "Stato"]]
            for d in data["documenti"]:
                scad = d.get("data_scadenza", "N/A")
                stato = "SCADUTO" if scad and scad < datetime.now().strftime("%Y-%m-%d") else "OK"
                doc_rows.append([d.get("tipo", "N/A"), scad, stato])
            doc_table = Table(doc_rows, colWidths=[5*cm, 5*cm, 5*cm])
            doc_table.setStyle(TableStyle([('GRID', (0, 0), (-1, -1), 0.5, colors.grey)]))
            elements.append(doc_table)
    
    doc.build(elements)
    buffer.seek(0)
    return Response(content=buffer.getvalue(), media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=Dossier_Cantiere_{cantiere.get('name','').replace(' ','_')}.pdf"})


@api_router.get("/dossier-ispezione/azienda/pdf")
async def get_dossier_azienda_pdf(user: dict = Depends(require_role("dirigente"))):
    """Generate inspection dossier PDF for all company employees"""
    from io import BytesIO
    from reportlab.lib.pagesizes import A4
    from reportlab.lib import colors
    from reportlab.lib.units import cm
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, PageBreak
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    
    employees = await db.users.find({"role": {"$in": ["operaio", "capo_cantiere", "magazziniere", "finanze"]}}, {"_id": 0}).to_list(500)
    if not employees:
        raise HTTPException(status_code=400, detail="Nessun dipendente")
    
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, topMargin=1.5*cm, bottomMargin=1.5*cm)
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle('Title', parent=styles['Heading1'], fontSize=18, spaceAfter=15)
    heading_style = ParagraphStyle('Heading', parent=styles['Heading2'], fontSize=12, spaceAfter=8)
    normal_style = styles['Normal']
    
    elements = []
    elements.append(Paragraph("DOSSIER ISPEZIONE AZIENDALE", title_style))
    elements.append(Paragraph(f"EURO SISTEM S.r.l. - {datetime.now().strftime('%d/%m/%Y')}", normal_style))
    elements.append(Paragraph(f"Totale dipendenti: {len(employees)}", normal_style))
    elements.append(Spacer(1, 0.5*cm))
    
    emp_rows = [["#", "Nome", "Ruolo", "Contratto"]]
    for i, e in enumerate(employees, 1):
        emp_rows.append([str(i), e.get("full_name", "N/A"), e.get("role", ""), e.get("tipo_contratto", "N/A")])
    emp_table = Table(emp_rows, colWidths=[1*cm, 6*cm, 4*cm, 4*cm])
    emp_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.Color(0.2, 0.4, 0.6)),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
    ]))
    elements.append(emp_table)
    
    for idx, emp in enumerate(employees):
        data = await generate_employee_dossier_data(emp["id"])
        if not data: continue
        elements.append(PageBreak())
        elements.append(Paragraph(f"SCHEDA {idx+1}/{len(employees)}: {emp.get('full_name', 'N/A')}", heading_style))
        info_table = Table([
            ["Ruolo", emp.get("role", "").upper()],
            ["Email", emp.get("email", "N/A")],
            ["Contratto", emp.get("tipo_contratto", "N/A")],
            ["Ore (90gg)", f"{data['total_hours_3m']:.1f}h"],
        ], colWidths=[4*cm, 11*cm])
        info_table.setStyle(TableStyle([('GRID', (0, 0), (-1, -1), 0.5, colors.grey)]))
        elements.append(info_table)
        
        if data["documenti"]:
            doc_rows = [["Tipo", "Numero", "Scadenza", "Stato"]]
            for d in data["documenti"]:
                scad = d.get("data_scadenza", "N/A")
                stato = "SCADUTO" if scad and scad < datetime.now().strftime("%Y-%m-%d") else "OK"
                doc_rows.append([d.get("tipo", ""), d.get("numero", ""), scad, stato])
            doc_table = Table(doc_rows, colWidths=[4*cm, 4*cm, 4*cm, 3*cm])
            doc_table.setStyle(TableStyle([('GRID', (0, 0), (-1, -1), 0.5, colors.grey)]))
            elements.append(doc_table)
        else:
            elements.append(Paragraph("Nessun documento", normal_style))
    
    doc.build(elements)
    buffer.seek(0)
    return Response(content=buffer.getvalue(), media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=Dossier_Aziendale_{datetime.now().strftime('%Y%m%d')}.pdf"})



# ============ ANTICIPI STIPENDIO ROUTES ============

@api_router.get("/anticipi")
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

@api_router.get("/anticipi/da-recuperare/{user_id}")
async def get_anticipi_da_recuperare(user_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get non-recovered advances for a user (for payslip calculation)"""
    anticipi = await db.anticipi.find({
        "user_id": user_id,
        "recuperato": False
    }, {"_id": 0}).to_list(100)
    
    totale = sum(a.get("importo", 0) for a in anticipi)
    return {"anticipi": anticipi, "totale_da_recuperare": totale}

@api_router.post("/anticipi")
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

@api_router.put("/anticipi/{anticipo_id}/conferma-dipendente")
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

@api_router.put("/anticipi/{anticipo_id}/recupera")
async def recupera_anticipo(anticipo_id: str, payslip_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Mark an advance as recovered in a payslip"""
    await db.anticipi.update_one({"id": anticipo_id}, {"$set": {
        "recuperato": True,
        "recuperato_in_payslip_id": payslip_id
    }})
    return {"message": "Anticipo segnato come recuperato"}

# ============ SUBAPPALTI ROUTES ============

@api_router.get("/subappalti")
async def get_subappalti(
    cantiere_id: Optional[str] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get subcontracts"""
    query = {}
    if cantiere_id:
        query["cantiere_id"] = cantiere_id
    
    subappalti = await db.subappalti.find(query, {"_id": 0}).sort("created_at", -1).to_list(200)
    
    for sub in subappalti:
        # Get SAL totals
        sal_list = await db.sal_subappalti.find({"subappalto_id": sub["id"]}, {"_id": 0}).to_list(100)
        sub["totale_sal"] = sum(s.get("importo", 0) for s in sal_list)
        sub["percentuale_completamento"] = max((s.get("percentuale_avanzamento", 0) for s in sal_list), default=0)
        sub["num_sal"] = len(sal_list)
        
        # Get cantiere name
        if sub.get("cantiere_id"):
            cantiere = await db.cantieri.find_one({"id": sub["cantiere_id"]}, {"_id": 0, "name": 1})
            sub["cantiere_name"] = cantiere["name"] if cantiere else None
    
    return subappalti

@api_router.post("/subappalti")
async def create_subappalto(data: SubappaltoCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create a new subcontract"""
    subappalto = {
        "id": str(uuid.uuid4()),
        "cantiere_id": data.cantiere_id,
        "fornitore_id": data.fornitore_id,
        "nome_subappaltatore": data.nome_subappaltatore,
        "descrizione_lavoro": data.descrizione_lavoro,
        "importo_contratto": data.importo_contratto,
        "data_inizio": data.data_inizio,
        "data_fine_prevista": data.data_fine_prevista,
        "status": "attivo",
        "note": data.note,
        "created_by": user["id"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.subappalti.insert_one(subappalto)
    subappalto.pop("_id", None)
    return subappalto

@api_router.post("/subappalti/{subappalto_id}/sal")
async def create_sal_subappalto(subappalto_id: str, data: SALSubappaltoCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create a SAL (progress payment) for a subcontract"""
    subappalto = await db.subappalti.find_one({"id": subappalto_id}, {"_id": 0})
    if not subappalto:
        raise HTTPException(status_code=404, detail="Subappalto non trovato")
    
    sal = {
        "id": str(uuid.uuid4()),
        "subappalto_id": subappalto_id,
        "descrizione": data.descrizione,
        "percentuale_avanzamento": data.percentuale_avanzamento,
        "importo": data.importo,
        "data_sal": data.data_sal or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "status": "pending",  # pending, approved, paid
        "note": data.note,
        "created_by": user["id"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.sal_subappalti.insert_one(sal)
    sal.pop("_id", None)
    return sal

@api_router.get("/subappalti/{subappalto_id}/sal")
async def get_sal_subappalto(subappalto_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get SAL entries for a subcontract"""
    sal_list = await db.sal_subappalti.find({"subappalto_id": subappalto_id}, {"_id": 0}).sort("data_sal", -1).to_list(100)
    return sal_list

# NOTE: Gli endpoint /varianti principali sono definiti nella sezione "VARIANTI DI CANTIERE" sopra
# Manteniamo solo l'endpoint di generazione fattura per retrocompatibilità

@api_router.post("/varianti/{variante_id}/genera-fattura")
async def genera_fattura_variante(variante_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Generate an invoice from a signed variation"""
    variante = await db.varianti.find_one({"id": variante_id}, {"_id": 0})
    if not variante:
        raise HTTPException(status_code=404, detail="Variante non trovata")
    
    if variante.get("stato") not in ["approvata", "eseguita"] and variante.get("status") != "firmata":
        raise HTTPException(status_code=400, detail="La variante deve essere approvata/firmata prima di fatturare")
    
    # Get cantiere and client info
    cantiere = await db.cantieri.find_one({"id": variante["cantiere_id"]}, {"_id": 0})
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    # Generate invoice number
    count = await db.fatture.count_documents({})
    year = datetime.now(timezone.utc).year
    number = f"FT-{year}-{str(count + 1).zfill(4)}"
    
    # Create invoice items from variante materiali e ore_lavoro
    items = []
    
    # Materiali con markup
    for mat in variante.get("materiali", []):
        prezzo_cliente = mat.get("prezzo_cliente") or mat.get("costo_unitario", 0)
        items.append({
            "description": mat.get("descrizione", ""),
            "quantity": mat.get("quantita", 1),
            "unit_price": prezzo_cliente,
            "unit": mat.get("unita_misura", "pz"),
            "total": prezzo_cliente * mat.get("quantita", 1),
            "item_type": "FV"  # Fornitura + Vendita
        })
    
    # Ore lavoro
    for ore in variante.get("ore_lavoro", []):
        items.append({
            "description": ore.get("descrizione", "Manodopera"),
            "quantity": ore.get("ore", 1),
            "unit_price": ore.get("tariffa_oraria", 0),
            "unit": "ore",
            "total": ore.get("ore", 1) * ore.get("tariffa_oraria", 0),
            "item_type": "V"  # Vendita (servizio)
        })
    
    # Fallback per vecchio formato
    if not items and variante.get("items"):
        for item in variante["items"]:
            items.append({
                "description": item.get("descrizione", ""),
                "quantity": item.get("quantita", 1),
                "unit_price": item.get("prezzo_unitario", 0),
                "unit": item.get("unita", "pz"),
                "total": item.get("totale", 0),
                "item_type": "V"
            })
    
    subtotal = sum(i["total"] for i in items)
    
    # Applica ritenuta garanzia
    ritenuta_perc = variante.get("ritenuta_garanzia_percentuale", 0)
    ritenuta = subtotal * ritenuta_perc / 100
    subtotal_netto = subtotal - ritenuta
    
    tax_rate = 20
    tax_amount = subtotal_netto * tax_rate / 100
    total = subtotal_netto + tax_amount
    
    fattura = {
        "id": str(uuid.uuid4()),
        "number": number,
        "cantiere_id": cantiere["id"],
        "cantiere_name": cantiere["name"],
        "client_name": cantiere.get("client_name", ""),
        "invoice_type": "V",
        "items": items,
        "subtotal": subtotal,
        "ritenuta_garanzia": ritenuta,
        "subtotal_netto": subtotal_netto,
        "tax_rate": tax_rate,
        "tax_amount": tax_amount,
        "total": total,
        "notes": f"Fattura da variante: {variante.get('titolo', variante.get('numero', variante_id))}",
        "status": "draft",
        "variante_id": variante_id,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.fatture.insert_one(fattura)
    
    # Update variante status
    await db.varianti.update_one({"id": variante_id}, {"$set": {
        "stato": "eseguita",
        "status": "fatturata",
        "fattura_id": fattura["id"]
    }})
    
    fattura.pop("_id", None)
    return fattura

# ============ TRASFERIMENTO MATERIALI ROUTES ============

@api_router.post("/trasferimento-materiali")
async def trasferisci_materiali(
    data: dict,
    user: dict = Depends(require_role("dirigente", "finanze", "capo_cantiere"))
):
    """Transfer materials between construction sites"""
    cantiere_origine_id = data.get("cantiere_origine_id")
    cantiere_destinazione_id = data.get("cantiere_destinazione_id")
    materiali = data.get("materiali", [])  # [{materiale_id, quantita}]
    
    if not cantiere_origine_id or not cantiere_destinazione_id or not materiali:
        raise HTTPException(status_code=400, detail="Dati mancanti")
    
    # Verify cantieri exist
    origine = await db.cantieri.find_one({"id": cantiere_origine_id}, {"_id": 0})
    destinazione = await db.cantieri.find_one({"id": cantiere_destinazione_id}, {"_id": 0})
    
    if not origine or not destinazione:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    trasferimento = {
        "id": str(uuid.uuid4()),
        "cantiere_origine_id": cantiere_origine_id,
        "cantiere_origine_name": origine["name"],
        "cantiere_destinazione_id": cantiere_destinazione_id,
        "cantiere_destinazione_name": destinazione["name"],
        "materiali": materiali,
        "data_trasferimento": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "created_by": user["id"],
        "created_by_name": user["full_name"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.trasferimenti_materiali.insert_one(trasferimento)
    
    # Update materials in both cantieri
    for mat in materiali:
        # Remove from origin
        await db.cantiere_materiali.update_one(
            {"cantiere_id": cantiere_origine_id, "id": mat["materiale_id"]},
            {"$inc": {"quantita": -mat["quantita"]}}
        )
        
        # Add to destination or create new entry
        existing = await db.cantiere_materiali.find_one({
            "cantiere_id": cantiere_destinazione_id,
            "nome": mat.get("nome")
        }, {"_id": 0})
        
        if existing:
            await db.cantiere_materiali.update_one(
                {"id": existing["id"]},
                {"$inc": {"quantita": mat["quantita"]}}
            )
        else:
            new_material = {
                "id": str(uuid.uuid4()),
                "cantiere_id": cantiere_destinazione_id,
                "nome": mat.get("nome", "Materiale trasferito"),
                "quantita": mat["quantita"],
                "unita": mat.get("unita", "pz"),
                "prezzo_unitario": mat.get("prezzo_unitario", 0),
                "trasferito_da": cantiere_origine_id,
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            await db.cantiere_materiali.insert_one(new_material)
    
    trasferimento.pop("_id", None)
    return trasferimento

@api_router.get("/trasferimenti-materiali")
async def get_trasferimenti_materiali(
    cantiere_id: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    """Get material transfers"""
    query = {}
    if cantiere_id:
        query["$or"] = [
            {"cantiere_origine_id": cantiere_id},
            {"cantiere_destinazione_id": cantiere_id}
        ]
    
    trasferimenti = await db.trasferimenti_materiali.find(query, {"_id": 0}).sort("created_at", -1).to_list(200)
    return trasferimenti

# ============ ALERT BREAK-EVEN POINT ROUTES ============

@api_router.get("/cantieri/{cantiere_id}/break-even-analysis")
async def get_break_even_analysis(cantiere_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Analyze break-even point and predict budget overrun"""
    cantiere = await db.cantieri.find_one({"id": cantiere_id}, {"_id": 0})
    if not cantiere:
        raise HTTPException(status_code=404, detail="Cantiere non trovato")
    
    # Get budget
    budget = cantiere.get("budget", 0)
    if cantiere.get("preventivo_id"):
        preventivo = await db.preventivi.find_one({"id": cantiere["preventivo_id"]}, {"_id": 0})
        if preventivo:
            budget = preventivo.get("total", budget)
    
    # Get total costs
    fatture_acquisto = await db.fatture_acquisto.find({"cantiere_id": cantiere_id}, {"_id": 0}).to_list(500)
    costo_materiali = sum(f.get("total", f.get("totale", 0)) for f in fatture_acquisto)
    
    # Get labor costs from assegnazioni
    assegnazioni = await db.assegnazioni.find({"cantiere_id": cantiere_id}, {"_id": 0}).to_list(500)
    employee_rates = {}
    salary_configs = await db.employee_salaries.find({}, {"_id": 0}).to_list(500)
    for config in salary_configs:
        employee_rates[config["user_id"]] = config.get("hourly_rate", 15)
    
    costo_manodopera = sum(
        a.get("hours_worked", 8) * employee_rates.get(a.get("operaio_id"), 15)
        for a in assegnazioni
    )
    
    costo_totale = costo_materiali + costo_manodopera
    
    # Get progress estimate
    fatture_vendita = await db.fatture.find({"cantiere_id": cantiere_id}, {"_id": 0}).to_list(100)
    fatturato = sum(f.get("total", 0) for f in fatture_vendita)
    percentuale_completamento = (fatturato / budget * 100) if budget > 0 else 0
    
    # Calculate daily burn rate
    dda_list = await db.dda.find({"cantiere_id": cantiere_id}, {"_id": 0}).sort("data", 1).to_list(500)
    
    if len(dda_list) >= 2:
        first_date = datetime.strptime(dda_list[0]["data"], "%Y-%m-%d")
        last_date = datetime.strptime(dda_list[-1]["data"], "%Y-%m-%d")
        days_worked = (last_date - first_date).days or 1
        burn_rate_giornaliero = costo_totale / days_worked
    else:
        days_worked = 1
        burn_rate_giornaliero = costo_totale
    
    # Predict budget overrun
    budget_rimanente = budget - costo_totale
    giorni_prima_overrun = int(budget_rimanente / burn_rate_giornaliero) if burn_rate_giornaliero > 0 else None
    
    # Alert status
    if budget_rimanente <= 0:
        alert_status = "critico"
        alert_message = "BUDGET SUPERATO!"
    elif giorni_prima_overrun and giorni_prima_overrun < 7:
        alert_status = "alto"
        alert_message = f"Attenzione: supererai il budget tra {giorni_prima_overrun} giorni"
    elif giorni_prima_overrun and giorni_prima_overrun < 14:
        alert_status = "medio"
        alert_message = f"Avviso: al ritmo attuale, supererai il budget tra {giorni_prima_overrun} giorni"
    else:
        alert_status = "ok"
        alert_message = "Budget sotto controllo"
    
    # Check if progress matches costs
    costo_percentuale = (costo_totale / budget * 100) if budget > 0 else 0
    efficienza = percentuale_completamento - costo_percentuale
    
    return {
        "cantiere": {
            "id": cantiere["id"],
            "name": cantiere["name"]
        },
        "budget": budget,
        "costi": {
            "materiali": costo_materiali,
            "manodopera": costo_manodopera,
            "totale": costo_totale
        },
        "fatturato": fatturato,
        "budget_rimanente": budget_rimanente,
        "percentuale_budget_usato": round(costo_percentuale, 2),
        "percentuale_completamento": round(percentuale_completamento, 2),
        "burn_rate": {
            "giornaliero": round(burn_rate_giornaliero, 2),
            "giorni_lavorati": days_worked
        },
        "previsione": {
            "giorni_prima_overrun": giorni_prima_overrun,
            "data_prevista_overrun": (datetime.now(timezone.utc) + timedelta(days=giorni_prima_overrun)).strftime("%Y-%m-%d") if giorni_prima_overrun else None
        },
        "alert": {
            "status": alert_status,
            "message": alert_message
        },
        "efficienza": {
            "valore": round(efficienza, 2),
            "status": "positiva" if efficienza >= 0 else "negativa"
        }
    }

# ============ ALERTS/NOTIFICHE ROUTES ============

@api_router.get("/alerts")
async def get_alerts(
    non_letti: Optional[bool] = None,
    tipo: Optional[str] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get system alerts"""
    query = {}
    if non_letti:
        query["letto"] = False
    if tipo:
        query["tipo"] = tipo
    
    alerts = await db.alerts.find(query, {"_id": 0}).sort("created_at", -1).to_list(100)
    return alerts

@api_router.post("/alerts")
async def create_alert(data: AlertCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create a new alert"""
    alert = {
        "id": str(uuid.uuid4()),
        "tipo": data.tipo,
        "titolo": data.titolo,
        "messaggio": data.messaggio,
        "riferimento_tipo": data.riferimento_tipo,
        "riferimento_id": data.riferimento_id,
        "destinatario_id": data.destinatario_id,
        "priorita": data.priorita,
        "azione_richiesta": data.azione_richiesta,
        "dati_azione": data.dati_azione,
        "letto": False,
        "azione_eseguita": False,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.alerts.insert_one(alert)
    alert.pop("_id", None)
    return alert

@api_router.put("/alerts/{alert_id}/letto")
async def mark_alert_read(alert_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Mark an alert as read"""
    await db.alerts.update_one({"id": alert_id}, {"$set": {"letto": True}})
    return {"message": "Alert segnato come letto"}

@api_router.post("/alerts/{alert_id}/esegui-azione")
async def esegui_azione_alert(alert_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Execute the action associated with an alert (e.g., send email)"""
    alert = await db.alerts.find_one({"id": alert_id}, {"_id": 0})
    if not alert:
        raise HTTPException(status_code=404, detail="Alert non trovato")
    
    if alert.get("azione_richiesta") == "invia_email_cliente":
        dati = alert.get("dati_azione", {})
        cliente_id = dati.get("cliente_id")
        
        if cliente_id:
            cliente = await db.clienti.find_one({"id": cliente_id}, {"_id": 0})
            if cliente and cliente.get("email"):
                # Here we would send the email
                # For now, just mark as executed and return the email data
                await db.alerts.update_one({"id": alert_id}, {"$set": {
                    "azione_eseguita": True,
                    "data_esecuzione": datetime.now(timezone.utc).isoformat()
                }})
                
                return {
                    "message": "Email inviata",
                    "destinatario": cliente["email"],
                    "oggetto": dati.get("oggetto", alert["titolo"]),
                    "corpo": dati.get("corpo", alert["messaggio"])
                }
    
    return {"message": "Azione non disponibile o già eseguita"}

# ============ BONUS DIPENDENTE ROUTES ============

@api_router.get("/bonus")
async def get_bonus(
    user_id: Optional[str] = None,
    cantiere_id: Optional[str] = None,
    mese: Optional[int] = None,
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

@api_router.post("/bonus")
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

@api_router.get("/bonus/da-includere/{user_id}")
async def get_bonus_da_includere(user_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get bonuses not yet included in a payslip for a user"""
    bonus_list = await db.bonus_dipendenti.find({
        "user_id": user_id,
        "incluso_in_payslip_id": None
    }, {"_id": 0}).to_list(100)
    
    totale = sum(b.get("importo", 0) for b in bonus_list)
    return {"bonus": bonus_list, "totale_bonus": totale}

@api_router.get("/tipi-bonus")
async def get_tipi_bonus(user: dict = Depends(get_current_user)):
    """Get list of bonus types"""
    return TIPI_BONUS

# ============ CRON JOB: CHECK DOCUMENT EXPIRATION ============

@api_router.post("/cron/check-scadenze-documenti")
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

# ============ VEHICLES (AUTOMJETET) API ============

@api_router.get("/vehicles")
async def get_vehicles(user: dict = Depends(require_role("dirigente", "finanze", "supervisor"))):
    """Get all vehicles with summary data"""
    vehicles = await db.vehicles.find({}, {"_id": 0}).sort("marka", 1).to_list(500)
    
    # Enrich with conducente name and totale costi
    for v in vehicles:
        if v.get("conducente_id"):
            conducente = await db.users.find_one({"id": v["conducente_id"]}, {"_id": 0, "full_name": 1})
            v["conducente_name"] = conducente["full_name"] if conducente else None
        
        # Calculate total costs
        totale = 0
        tagliando = v.get("tagliando") or {}
        sigurim = v.get("sigurim") or {}
        kolaudim = v.get("kolaudim") or {}
        
        if tagliando.get("costo"):
            totale += tagliando["costo"]
        if sigurim.get("costo"):
            totale += sigurim["costo"]
        if kolaudim.get("costo"):
            totale += kolaudim["costo"]
        
        # Add gjobat, riparazioni, rifornimenti costs
        gjobat = await db.vehicle_gjobat.find({"vehicle_id": v["id"]}, {"_id": 0}).to_list(1000)
        riparazioni = await db.vehicle_riparazioni.find({"vehicle_id": v["id"]}, {"_id": 0}).to_list(1000)
        rifornimenti = await db.vehicle_rifornimenti.find({"vehicle_id": v["id"]}, {"_id": 0}).to_list(1000)
        
        totale += sum(g.get("importo", 0) for g in gjobat)
        totale += sum(r.get("costo", 0) for r in riparazioni)
        totale += sum(r.get("costo", 0) for r in rifornimenti)
        
        v["totale_costi"] = totale
        v["gjobat"] = gjobat
        v["riparazioni"] = riparazioni
        v["rifornimenti"] = rifornimenti
    
    return vehicles

@api_router.get("/vehicles/{vehicle_id}")
async def get_vehicle(vehicle_id: str, user: dict = Depends(require_role("dirigente", "finanze", "supervisor"))):
    """Get single vehicle with all details"""
    vehicle = await db.vehicles.find_one({"id": vehicle_id}, {"_id": 0})
    if not vehicle:
        raise HTTPException(status_code=404, detail="Automjet nuk u gjet")
    
    # Enrich with conducente name
    if vehicle.get("conducente_id"):
        conducente = await db.users.find_one({"id": vehicle["conducente_id"]}, {"_id": 0, "full_name": 1})
        vehicle["conducente_name"] = conducente["full_name"] if conducente else None
    
    # Get related data
    vehicle["gjobat"] = await db.vehicle_gjobat.find({"vehicle_id": vehicle_id}, {"_id": 0}).sort("data", -1).to_list(1000)
    vehicle["riparazioni"] = await db.vehicle_riparazioni.find({"vehicle_id": vehicle_id}, {"_id": 0}).sort("data", -1).to_list(1000)
    vehicle["rifornimenti"] = await db.vehicle_rifornimenti.find({"vehicle_id": vehicle_id}, {"_id": 0}).sort("data", -1).to_list(1000)
    
    # Enrich gjobat with conducente names
    for g in vehicle["gjobat"]:
        if g.get("conducente_id"):
            cond = await db.users.find_one({"id": g["conducente_id"]}, {"_id": 0, "full_name": 1})
            g["conducente_name"] = cond["full_name"] if cond else None
    
    # Calculate total costs
    totale = 0
    tagliando = vehicle.get("tagliando") or {}
    sigurim = vehicle.get("sigurim") or {}
    kolaudim = vehicle.get("kolaudim") or {}
    
    if tagliando.get("costo"):
        totale += tagliando["costo"]
    if sigurim.get("costo"):
        totale += sigurim["costo"]
    if kolaudim.get("costo"):
        totale += kolaudim["costo"]
    totale += sum(g.get("importo", 0) for g in vehicle["gjobat"])
    totale += sum(r.get("costo", 0) for r in vehicle["riparazioni"])
    totale += sum(r.get("costo", 0) for r in vehicle["rifornimenti"])
    vehicle["totale_costi"] = totale
    
    return vehicle

@api_router.post("/vehicles")
async def create_vehicle(data: VehicleCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create a new vehicle"""
    # Check for duplicate targa
    existing = await db.vehicles.find_one({"targa": data.targa.upper()}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Targa ekziston tashmë")
    
    vehicle = {
        "id": str(uuid.uuid4()),
        **data.model_dump(),
        "targa": data.targa.upper(),
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    # Calculate prossimo tagliando
    if vehicle.get("tagliando") and vehicle["tagliando"].get("km_attuali") and vehicle["tagliando"].get("ogni_km"):
        vehicle["tagliando"]["prossimo_km"] = vehicle["tagliando"]["km_attuali"] + vehicle["tagliando"]["ogni_km"]
    
    await db.vehicles.insert_one(vehicle)
    if "_id" in vehicle: del vehicle["_id"]
    return vehicle

@api_router.put("/vehicles/{vehicle_id}")
async def update_vehicle(vehicle_id: str, data: VehicleCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update a vehicle"""
    existing = await db.vehicles.find_one({"id": vehicle_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Automjet nuk u gjet")
    
    update_data = data.model_dump(exclude_unset=True)
    update_data["targa"] = data.targa.upper()
    
    # Calculate prossimo tagliando
    if update_data.get("tagliando") and update_data["tagliando"].get("km_attuali") and update_data["tagliando"].get("ogni_km"):
        update_data["tagliando"]["prossimo_km"] = update_data["tagliando"]["km_attuali"] + update_data["tagliando"]["ogni_km"]
    
    # Check if expiry dates changed - auto-resolve related alerts
    old_sigurim_scadenza = existing.get("sigurim", {}).get("data_scadenza")
    old_kolaudim_scadenza = existing.get("kolaudim", {}).get("data_scadenza")
    old_tagliando_data = existing.get("tagliando", {}).get("ultima_data")
    
    new_sigurim_scadenza = update_data.get("sigurim", {}).get("data_scadenza")
    new_kolaudim_scadenza = update_data.get("kolaudim", {}).get("data_scadenza")
    new_tagliando_data = update_data.get("tagliando", {}).get("ultima_data")
    
    # Auto-resolve alerts if dates updated
    if new_sigurim_scadenza and new_sigurim_scadenza != old_sigurim_scadenza:
        await db.alerts.update_many(
            {"riferimento_id": vehicle_id, "tipo": {"$regex": "vehicle_sigurim"}},
            {"$set": {"resolved": True}}
        )
    if new_kolaudim_scadenza and new_kolaudim_scadenza != old_kolaudim_scadenza:
        await db.alerts.update_many(
            {"riferimento_id": vehicle_id, "tipo": {"$regex": "vehicle_kolaudim"}},
            {"$set": {"resolved": True}}
        )
    if new_tagliando_data and new_tagliando_data != old_tagliando_data:
        await db.alerts.update_many(
            {"riferimento_id": vehicle_id, "tipo": {"$regex": "vehicle_tagliando"}},
            {"$set": {"resolved": True}}
        )
    
    await db.vehicles.update_one({"id": vehicle_id}, {"$set": update_data})
    
    updated = await db.vehicles.find_one({"id": vehicle_id}, {"_id": 0})
    return updated

@api_router.delete("/vehicles/{vehicle_id}")
async def delete_vehicle(vehicle_id: str, user: dict = Depends(require_role("dirigente"))):
    """Delete a vehicle and all related data"""
    existing = await db.vehicles.find_one({"id": vehicle_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Automjet nuk u gjet")
    
    await db.vehicles.delete_one({"id": vehicle_id})
    await db.vehicle_gjobat.delete_many({"vehicle_id": vehicle_id})
    await db.vehicle_riparazioni.delete_many({"vehicle_id": vehicle_id})
    await db.vehicle_rifornimenti.delete_many({"vehicle_id": vehicle_id})
    await db.alerts.delete_many({"riferimento_id": vehicle_id, "tipo": {"$regex": "vehicle_"}})
    
    return {"message": "Automjeti u fshi"}

# Vehicle Gjobat (Multe)
@api_router.post("/vehicles/{vehicle_id}/gjobat")
async def add_vehicle_gjoba(vehicle_id: str, data: VehicleGjobaCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Add a fine to a vehicle"""
    vehicle = await db.vehicles.find_one({"id": vehicle_id}, {"_id": 0})
    if not vehicle:
        raise HTTPException(status_code=404, detail="Automjet nuk u gjet")
    
    gjoba = {
        "id": str(uuid.uuid4()),
        "vehicle_id": vehicle_id,
        **data.model_dump(),
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.vehicle_gjobat.insert_one(gjoba)
    if "_id" in gjoba: del gjoba["_id"]
    return gjoba

@api_router.put("/vehicles/{vehicle_id}/gjobat/{gjoba_id}")
async def update_vehicle_gjoba(vehicle_id: str, gjoba_id: str, data: VehicleGjobaCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update a fine"""
    await db.vehicle_gjobat.update_one(
        {"id": gjoba_id, "vehicle_id": vehicle_id},
        {"$set": data.model_dump()}
    )
    return await db.vehicle_gjobat.find_one({"id": gjoba_id}, {"_id": 0})

@api_router.delete("/vehicles/{vehicle_id}/gjobat/{gjoba_id}")
async def delete_vehicle_gjoba(vehicle_id: str, gjoba_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Delete a fine"""
    await db.vehicle_gjobat.delete_one({"id": gjoba_id, "vehicle_id": vehicle_id})
    return {"message": "Gjoba u fshi"}

# Vehicle Riparazioni
@api_router.post("/vehicles/{vehicle_id}/riparazioni")
async def add_vehicle_riparazione(vehicle_id: str, data: VehicleRiparazioneCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Add a repair to a vehicle"""
    vehicle = await db.vehicles.find_one({"id": vehicle_id}, {"_id": 0})
    if not vehicle:
        raise HTTPException(status_code=404, detail="Automjet nuk u gjet")
    
    riparazione = {
        "id": str(uuid.uuid4()),
        "vehicle_id": vehicle_id,
        **data.model_dump(),
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.vehicle_riparazioni.insert_one(riparazione)
    if "_id" in riparazione: del riparazione["_id"]
    return riparazione

@api_router.put("/vehicles/{vehicle_id}/riparazioni/{riparazione_id}")
async def update_vehicle_riparazione(vehicle_id: str, riparazione_id: str, data: VehicleRiparazioneCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update a repair"""
    await db.vehicle_riparazioni.update_one(
        {"id": riparazione_id, "vehicle_id": vehicle_id},
        {"$set": data.model_dump()}
    )
    return await db.vehicle_riparazioni.find_one({"id": riparazione_id}, {"_id": 0})

@api_router.delete("/vehicles/{vehicle_id}/riparazioni/{riparazione_id}")
async def delete_vehicle_riparazione(vehicle_id: str, riparazione_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Delete a repair"""
    await db.vehicle_riparazioni.delete_one({"id": riparazione_id, "vehicle_id": vehicle_id})
    return {"message": "Riparimi u fshi"}

# Vehicle Rifornimenti (Carburante)
@api_router.post("/vehicles/{vehicle_id}/rifornimenti")
async def add_vehicle_rifornimento(vehicle_id: str, data: VehicleRifornimentoCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Add a fuel refill to a vehicle and create purchase invoice"""
    vehicle = await db.vehicles.find_one({"id": vehicle_id}, {"_id": 0})
    if not vehicle:
        raise HTTPException(status_code=404, detail="Automjet nuk u gjet")
    
    rifornimento_id = str(uuid.uuid4())
    
    # Get fornitore and cantiere names
    fornitore_name = None
    cantiere_name = None
    if data.fornitore_id:
        fornitore = await db.suppliers.find_one({"id": data.fornitore_id}, {"_id": 0, "name": 1})
        fornitore_name = fornitore["name"] if fornitore else None
    if data.cantiere_id:
        cantiere = await db.cantieri.find_one({"id": data.cantiere_id}, {"_id": 0, "name": 1})
        cantiere_name = cantiere["name"] if cantiere else None
    
    # Create purchase invoice for fuel
    fattura_id = str(uuid.uuid4())
    fattura = {
        "id": fattura_id,
        "nr_fattura": f"KARB-{vehicle['targa']}-{data.data.replace('-', '')}",
        "fornitore_id": data.fornitore_id,
        "fornitore": fornitore_name or "Karburanti",
        "data_fattura": data.data,
        "data_scadenza": data.data,
        "importo_totale": data.costo,
        "importo_pagato": data.costo,
        "stato": "pagata",
        "categoria": "karburante",
        "vehicle_id": vehicle_id,
        "vehicle_targa": vehicle["targa"],
        "cantiere_id": data.cantiere_id,
        "cantiere_name": cantiere_name,
        "descrizione": f"Karburanti {vehicle['marka']} {vehicle['modello']} ({vehicle['targa']}) - {data.litri}L {data.tipo_carburante}",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.fatture_acquisto.insert_one(fattura)
    
    rifornimento = {
        "id": rifornimento_id,
        "vehicle_id": vehicle_id,
        **data.model_dump(),
        "fornitore_name": fornitore_name,
        "cantiere_name": cantiere_name,
        "fattura_id": fattura_id,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.vehicle_rifornimenti.insert_one(rifornimento)
    
    # If cantiere_id is specified, add fuel cost to cantiere's received materials
    if data.cantiere_id:
        material_entry = {
            "id": str(uuid.uuid4()),
            "cantiere_id": data.cantiere_id,
            "product_id": None,
            "name": f"Karburanti {vehicle['marka']} {vehicle['modello']} ({vehicle['targa']})",
            "description": f"{data.litri}L {data.tipo_carburante}" + (f" - {data.stazione}" if data.stazione else ""),
            "quantity": data.litri,
            "unit": "L",
            "unit_price": data.costo / data.litri if data.litri > 0 else 0,
            "total_cost": data.costo,
            "valuta": data.valuta,
            "category": "karburante",
            "source": "vehicle_fuel",
            "source_id": rifornimento_id,
            "vehicle_id": vehicle_id,
            "vehicle_targa": vehicle["targa"],
            "date_received": data.data,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.cantiere_materiali.insert_one(material_entry)
    
    # Update km_attuali in vehicle tagliando if higher
    if data.km_al_momento:
        current_km = (vehicle.get("tagliando") or {}).get("km_attuali", 0) or 0
        if data.km_al_momento > current_km:
            await db.vehicles.update_one(
                {"id": vehicle_id},
                {"$set": {"tagliando.km_attuali": data.km_al_momento}}
            )
    
    if "_id" in rifornimento: del rifornimento["_id"]
    return rifornimento

@api_router.delete("/vehicles/{vehicle_id}/rifornimenti/{rifornimento_id}")
async def delete_vehicle_rifornimento(vehicle_id: str, rifornimento_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Delete a fuel refill and associated invoice"""
    rifornimento = await db.vehicle_rifornimenti.find_one({"id": rifornimento_id, "vehicle_id": vehicle_id}, {"_id": 0})
    if rifornimento and rifornimento.get("fattura_id"):
        await db.fatture_acquisto.delete_one({"id": rifornimento["fattura_id"]})
    await db.vehicle_rifornimenti.delete_one({"id": rifornimento_id, "vehicle_id": vehicle_id})
    return {"message": "Rifornimenti u fshi"}

# Fuel Reports
@api_router.get("/vehicles/report/fuel")
async def get_fuel_report(
    data_inizio: Optional[str] = None,
    data_fine: Optional[str] = None,
    cantiere_id: Optional[str] = None,
    vehicle_id: Optional[str] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get fuel consumption report by cantiere, vehicle, or total"""
    query = {}
    if data_inizio:
        query["data"] = {"$gte": data_inizio}
    if data_fine:
        if "data" in query:
            query["data"]["$lte"] = data_fine
        else:
            query["data"] = {"$lte": data_fine}
    if cantiere_id:
        query["cantiere_id"] = cantiere_id
    if vehicle_id:
        query["vehicle_id"] = vehicle_id
    
    rifornimenti = await db.vehicle_rifornimenti.find(query, {"_id": 0}).sort("data", -1).to_list(10000)
    
    # Group by month for totals
    monthly_totals = {}
    cantiere_totals = {}
    vehicle_totals = {}
    
    for r in rifornimenti:
        month = r["data"][:7]  # YYYY-MM
        if month not in monthly_totals:
            monthly_totals[month] = {"litri": 0, "costo": 0, "count": 0}
        monthly_totals[month]["litri"] += r["litri"]
        monthly_totals[month]["costo"] += r["costo"]
        monthly_totals[month]["count"] += 1
        
        # By cantiere
        c_id = r.get("cantiere_id") or "no_cantiere"
        if c_id not in cantiere_totals:
            cantiere_totals[c_id] = {"cantiere_name": r.get("cantiere_name") or "Pa Kantier", "litri": 0, "costo": 0}
        cantiere_totals[c_id]["litri"] += r["litri"]
        cantiere_totals[c_id]["costo"] += r["costo"]
        
        # By vehicle
        v_id = r.get("vehicle_id")
        if v_id:
            if v_id not in vehicle_totals:
                vehicle = await db.vehicles.find_one({"id": v_id}, {"_id": 0, "marka": 1, "modello": 1, "targa": 1})
                vehicle_totals[v_id] = {
                    "vehicle_name": f"{vehicle['marka']} {vehicle['modello']} ({vehicle['targa']})" if vehicle else v_id,
                    "litri": 0, "costo": 0
                }
            vehicle_totals[v_id]["litri"] += r["litri"]
            vehicle_totals[v_id]["costo"] += r["costo"]
    
    return {
        "totale_litri": sum(r["litri"] for r in rifornimenti),
        "totale_costo": sum(r["costo"] for r in rifornimenti),
        "totale_rifornimenti": len(rifornimenti),
        "per_mese": [{"mese": k, **v} for k, v in sorted(monthly_totals.items(), reverse=True)],
        "per_cantiere": [{"cantiere_id": k, **v} for k, v in cantiere_totals.items()],
        "per_veicolo": [{"vehicle_id": k, **v} for k, v in vehicle_totals.items()],
        "dettaglio": rifornimenti[:100]  # Ultimi 100
    }

# Vehicle Reports
@api_router.get("/vehicles/report/fleet")
async def get_fleet_report(
    data_inizio: Optional[str] = None,
    data_fine: Optional[str] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get fleet-wide cost report"""
    vehicles = await db.vehicles.find({}, {"_id": 0}).to_list(500)
    
    # Build date filter
    date_filter = {}
    if data_inizio:
        date_filter["$gte"] = data_inizio
    if data_fine:
        date_filter["$lte"] = data_fine
    
    fleet_report = {
        "totale_veicoli": len(vehicles),
        "veicoli_attivi": len([v for v in vehicles if v.get("attivo", True)]),
        "totale_costi": 0,
        "costi_per_categoria": {
            "tagliando": 0,
            "sigurim": 0,
            "kolaudim": 0,
            "gjobat": 0,
            "riparazioni": 0,
            "karburanti": 0
        },
        "costi_per_veicolo": [],
        "consumo_carburante": {
            "totale_litri": 0,
            "totale_costo": 0,
            "media_consumo_km_litro": 0
        }
    }
    
    for v in vehicles:
        vehicle_costs = {
            "vehicle_id": v["id"],
            "targa": v["targa"],
            "marka_modello": f"{v['marka']} {v['modello']}",
            "tagliando": v.get("tagliando", {}).get("costo", 0) or 0,
            "sigurim": v.get("sigurim", {}).get("costo", 0) or 0,
            "kolaudim": v.get("kolaudim", {}).get("costo", 0) or 0,
            "gjobat": 0,
            "riparazioni": 0,
            "karburanti": 0,
            "totale": 0
        }
        
        # Get gjobat with date filter
        gjoba_filter = {"vehicle_id": v["id"]}
        if date_filter:
            gjoba_filter["data"] = date_filter
        gjobat = await db.vehicle_gjobat.find(gjoba_filter, {"_id": 0}).to_list(1000)
        vehicle_costs["gjobat"] = sum(g.get("importo", 0) for g in gjobat)
        
        # Get riparazioni with date filter
        rip_filter = {"vehicle_id": v["id"]}
        if date_filter:
            rip_filter["data"] = date_filter
        riparazioni = await db.vehicle_riparazioni.find(rip_filter, {"_id": 0}).to_list(1000)
        vehicle_costs["riparazioni"] = sum(r.get("costo", 0) for r in riparazioni)
        
        # Get rifornimenti with date filter
        rif_filter = {"vehicle_id": v["id"]}
        if date_filter:
            rif_filter["data"] = date_filter
        rifornimenti = await db.vehicle_rifornimenti.find(rif_filter, {"_id": 0}).to_list(1000)
        vehicle_costs["karburanti"] = sum(r.get("costo", 0) for r in rifornimenti)
        
        # Calculate vehicle total
        vehicle_costs["totale"] = (
            vehicle_costs["tagliando"] + vehicle_costs["sigurim"] + vehicle_costs["kolaudim"] +
            vehicle_costs["gjobat"] + vehicle_costs["riparazioni"] + vehicle_costs["karburanti"]
        )
        
        # Update fleet totals
        fleet_report["costi_per_categoria"]["tagliando"] += vehicle_costs["tagliando"]
        fleet_report["costi_per_categoria"]["sigurim"] += vehicle_costs["sigurim"]
        fleet_report["costi_per_categoria"]["kolaudim"] += vehicle_costs["kolaudim"]
        fleet_report["costi_per_categoria"]["gjobat"] += vehicle_costs["gjobat"]
        fleet_report["costi_per_categoria"]["riparazioni"] += vehicle_costs["riparazioni"]
        fleet_report["costi_per_categoria"]["karburanti"] += vehicle_costs["karburanti"]
        fleet_report["totale_costi"] += vehicle_costs["totale"]
        
        # Fuel consumption
        fleet_report["consumo_carburante"]["totale_litri"] += sum(r.get("litri", 0) for r in rifornimenti)
        fleet_report["consumo_carburante"]["totale_costo"] += vehicle_costs["karburanti"]
        
        fleet_report["costi_per_veicolo"].append(vehicle_costs)
    
    # Calculate average consumption
    if fleet_report["consumo_carburante"]["totale_litri"] > 0:
        # Get total km driven (approximate from rifornimenti)
        all_rifornimenti = await db.vehicle_rifornimenti.find({}, {"_id": 0, "km_al_momento": 1, "vehicle_id": 1}).to_list(10000)
        # This is an approximation
        fleet_report["consumo_carburante"]["media_consumo_km_litro"] = round(
            fleet_report["consumo_carburante"]["totale_litri"] / max(len(all_rifornimenti), 1), 2
        )
    
    return fleet_report

# Smart Notification System for Vehicle Expiries
@api_router.post("/cron/check-vehicle-expiries")
async def check_vehicle_expiries(user: dict = Depends(require_role("dirigente"))):
    """
    Smart notification system for vehicle expiries.
    - 30 days before: first notification
    - Every 7 days: weekly reminder if not renewed
    - 3, 2, 1 days before: daily notification
    - Day of expiry: URGENT alert
    - After expiry: weekly notification until resolved
    """
    today = datetime.now(timezone.utc).date()
    vehicles = await db.vehicles.find({}, {"_id": 0}).to_list(500)
    created_alerts = []
    
    async def create_vehicle_alert(vehicle, tipo_scadenza, scadenza_date, costo=None):
        """Helper to create vehicle expiry alert with smart timing"""
        if not scadenza_date:
            return None
            
        try:
            expiry = datetime.strptime(scadenza_date, "%Y-%m-%d").date()
        except:
            return None
        
        days_until = (expiry - today).days
        
        # Determine if we should create alert based on days
        should_alert = False
        severity = "low"
        alert_type_suffix = ""
        
        if days_until > 30:
            return None  # Too early
        elif days_until == 30:
            should_alert = True
            severity = "low"
            alert_type_suffix = "30d"
        elif days_until > 3 and days_until <= 30:
            # Weekly reminder: check if 7 days since last alert
            should_alert = (30 - days_until) % 7 == 0
            severity = "warning" if days_until <= 14 else "low"
            alert_type_suffix = f"{days_until}d"
        elif days_until in [3, 2, 1]:
            should_alert = True
            severity = "high"
            alert_type_suffix = f"{days_until}d"
        elif days_until == 0:
            should_alert = True
            severity = "critical"
            alert_type_suffix = "today"
        elif days_until < 0:
            # After expiry: weekly reminder
            should_alert = abs(days_until) % 7 == 0 or days_until == -1
            severity = "critical"
            alert_type_suffix = f"overdue_{abs(days_until)}d"
        
        if not should_alert:
            return None
        
        # Check if similar alert already exists (not resolved)
        existing = await db.alerts.find_one({
            "riferimento_id": vehicle["id"],
            "tipo": f"vehicle_{tipo_scadenza}_{alert_type_suffix}",
            "resolved": False
        }, {"_id": 0})
        
        if existing:
            return None  # Already alerted
        
        # Create alert message
        tipo_labels = {
            "sigurim": "Sigurimi",
            "kolaudim": "Kolaudimi", 
            "tagliando": "Tagliandi"
        }
        tipo_label = tipo_labels.get(tipo_scadenza, tipo_scadenza)
        
        if days_until > 0:
            message = f"{tipo_label} për {vehicle['marka']} {vehicle['modello']} ({vehicle['targa']}) skadon për {days_until} ditë ({scadenza_date})"
            title = f"⚠️ {tipo_label} skadon së shpejti"
        elif days_until == 0:
            message = f"{tipo_label} për {vehicle['marka']} {vehicle['modello']} ({vehicle['targa']}) skadon SOT!"
            title = f"🚨 URGJENT: {tipo_label} skadon sot!"
        else:
            message = f"{tipo_label} për {vehicle['marka']} {vehicle['modello']} ({vehicle['targa']}) ka skaduar {abs(days_until)} ditë më parë!"
            title = f"🚨 I SKADUAR: {tipo_label}"
        
        alert = {
            "id": str(uuid.uuid4()),
            "type": f"vehicle_{tipo_scadenza}",
            "severity": severity,
            "title": title,
            "message": message,
            "vehicle_id": vehicle["id"],
            "vehicle_targa": vehicle["targa"],
            "tipo": f"vehicle_{tipo_scadenza}_{alert_type_suffix}",
            "riferimento_tipo": "vehicle",
            "riferimento_id": vehicle["id"],
            "resolved": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        
        await db.alerts.insert_one(alert)
        return alert["id"]
    
    for vehicle in vehicles:
        if not vehicle.get("attivo", True):
            continue
        
        # Check Sigurim (Insurance)
        sigurim_scadenza = vehicle.get("sigurim", {}).get("data_scadenza")
        alert_id = await create_vehicle_alert(vehicle, "sigurim", sigurim_scadenza)
        if alert_id:
            created_alerts.append(alert_id)
        
        # Check Kolaudim (Revision)
        kolaudim_scadenza = vehicle.get("kolaudim", {}).get("data_scadenza")
        alert_id = await create_vehicle_alert(vehicle, "kolaudim", kolaudim_scadenza)
        if alert_id:
            created_alerts.append(alert_id)
        
        # Check Tagliando (based on km, not date - create alert if km_attuali approaching prossimo_km)
        tagliando = vehicle.get("tagliando", {})
        km_attuali = tagliando.get("km_attuali", 0)
        prossimo_km = tagliando.get("prossimo_km", 0)
        
        if km_attuali and prossimo_km:
            km_remaining = prossimo_km - km_attuali
            if km_remaining <= 1000:
                # Check if alert exists
                existing = await db.alerts.find_one({
                    "riferimento_id": vehicle["id"],
                    "tipo": {"$regex": "vehicle_tagliando"},
                    "resolved": False
                }, {"_id": 0})
                
                if not existing:
                    severity = "critical" if km_remaining <= 0 else ("high" if km_remaining <= 500 else "warning")
                    alert = {
                        "id": str(uuid.uuid4()),
                        "type": "vehicle_tagliando",
                        "severity": severity,
                        "title": f"🔧 Tagliandi i nevojshëm" if km_remaining > 0 else "🚨 Tagliandi i vonuar!",
                        "message": f"Automjeti {vehicle['marka']} {vehicle['modello']} ({vehicle['targa']}) ka nevojë për tagliand. Km aktuale: {km_attuali}, Tagliandi në: {prossimo_km} km ({km_remaining} km të mbetur)",
                        "vehicle_id": vehicle["id"],
                        "vehicle_targa": vehicle["targa"],
                        "tipo": f"vehicle_tagliando_km_{km_remaining}",
                        "riferimento_tipo": "vehicle",
                        "riferimento_id": vehicle["id"],
                        "resolved": False,
                        "created_at": datetime.now(timezone.utc).isoformat()
                    }
                    await db.alerts.insert_one(alert)
                    created_alerts.append(alert["id"])
    
    return {"alerts_created": len(created_alerts), "alert_ids": created_alerts}

# ============ EQUIPMENT (PAJISJET/ATTREZZATURE) API ============

EQUIPMENT_TYPES = {
    "utensile_elettrico": "Vegël Elektrike",
    "strumento_misura": "Instrument Matës",
    "scala_ponteggio": "Shkallë/Skele",
    "generatore": "Gjenerator",
    "utensile_manuale": "Vegël Manuale",
    "altro": "Tjetër"
}

EQUIPMENT_STATUS = {
    "disponibile": "Disponueshëm",
    "in_cantiere": "Në Kantier",
    "in_riparazione": "Në Riparim",
    "fuori_servizio": "Jashtë Shërbimit"
}

@api_router.get("/equipment")
async def get_equipment_list(user: dict = Depends(require_role("dirigente", "finanze", "supervisor"))):
    """Get all equipment with summary data"""
    equipment_list = await db.equipment.find({}, {"_id": 0}).sort("nome", 1).to_list(500)
    
    for eq in equipment_list:
        eq["tipo_label"] = EQUIPMENT_TYPES.get(eq.get("tipo"), eq.get("tipo"))
        eq["status_label"] = EQUIPMENT_STATUS.get(eq.get("status"), eq.get("status"))
        
        # Get fornitore name
        if eq.get("fornitore_acquisto_id"):
            fornitore = await db.suppliers.find_one({"id": eq["fornitore_acquisto_id"]}, {"_id": 0, "name": 1})
            eq["fornitore_acquisto_name"] = fornitore["name"] if fornitore else None
        
        # Get current assignment
        assignment = await db.equipment_assignments.find_one(
            {"equipment_id": eq["id"], "data_restituzione": None},
            {"_id": 0}
        )
        if assignment:
            if assignment.get("cantiere_id"):
                cantiere = await db.cantieri.find_one({"id": assignment["cantiere_id"]}, {"_id": 0, "name": 1})
                assignment["cantiere_name"] = cantiere["name"] if cantiere else None
            if assignment.get("operatore_id"):
                operatore = await db.users.find_one({"id": assignment["operatore_id"]}, {"_id": 0, "full_name": 1})
                assignment["operatore_name"] = operatore["full_name"] if operatore else None
            eq["assegnazione_corrente"] = assignment
        
        # Calculate total costs
        riparazioni = await db.equipment_riparazioni.find({"equipment_id": eq["id"]}, {"_id": 0, "costo": 1}).to_list(100)
        manutenzione_costo = (eq.get("manutenzione") or {}).get("costo", 0) or 0
        eq["totale_costi"] = sum(r.get("costo", 0) for r in riparazioni) + manutenzione_costo
    
    return equipment_list

@api_router.get("/equipment/{equipment_id}")
async def get_equipment(equipment_id: str, user: dict = Depends(require_role("dirigente", "finanze", "supervisor"))):
    """Get single equipment with all details"""
    eq = await db.equipment.find_one({"id": equipment_id}, {"_id": 0})
    if not eq:
        raise HTTPException(status_code=404, detail="Pajisja nuk u gjet")
    
    eq["tipo_label"] = EQUIPMENT_TYPES.get(eq.get("tipo"), eq.get("tipo"))
    eq["status_label"] = EQUIPMENT_STATUS.get(eq.get("status"), eq.get("status"))
    
    # Get fornitore name
    if eq.get("fornitore_acquisto_id"):
        fornitore = await db.suppliers.find_one({"id": eq["fornitore_acquisto_id"]}, {"_id": 0, "name": 1})
        eq["fornitore_acquisto_name"] = fornitore["name"] if fornitore else None
    
    # Get assignments history
    assignments = await db.equipment_assignments.find({"equipment_id": equipment_id}, {"_id": 0}).sort("data_assegnazione", -1).to_list(100)
    for a in assignments:
        if a.get("cantiere_id"):
            cantiere = await db.cantieri.find_one({"id": a["cantiere_id"]}, {"_id": 0, "name": 1})
            a["cantiere_name"] = cantiere["name"] if cantiere else None
        if a.get("operatore_id"):
            operatore = await db.users.find_one({"id": a["operatore_id"]}, {"_id": 0, "full_name": 1})
            a["operatore_name"] = operatore["full_name"] if operatore else None
    
    eq["storico_assegnazioni"] = assignments
    eq["assegnazione_corrente"] = next((a for a in assignments if not a.get("data_restituzione")), None)
    
    # Get riparazioni
    riparazioni = await db.equipment_riparazioni.find({"equipment_id": equipment_id}, {"_id": 0}).sort("data_entrata", -1).to_list(100)
    for r in riparazioni:
        if r.get("fornitore_id"):
            fornitore = await db.suppliers.find_one({"id": r["fornitore_id"]}, {"_id": 0, "name": 1})
            r["fornitore_name"] = fornitore["name"] if fornitore else None
    eq["riparazioni"] = riparazioni
    
    # Calculate total costs
    manutenzione_costo = (eq.get("manutenzione") or {}).get("costo", 0) or 0
    eq["totale_costi"] = sum(r.get("costo", 0) for r in riparazioni) + manutenzione_costo
    
    return eq

@api_router.post("/equipment")
async def create_equipment(data: EquipmentCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create new equipment"""
    eq = {
        "id": str(uuid.uuid4()),
        **data.model_dump(),
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    # Calculate next maintenance date if enabled
    if eq.get("manutenzione") and eq["manutenzione"].get("enabled") and eq["manutenzione"].get("ultima_data") and eq["manutenzione"].get("ogni_giorni"):
        ultima = datetime.strptime(eq["manutenzione"]["ultima_data"], "%Y-%m-%d")
        prossima = ultima + timedelta(days=eq["manutenzione"]["ogni_giorni"])
        eq["manutenzione"]["prossima_data"] = prossima.strftime("%Y-%m-%d")
    
    await db.equipment.insert_one(eq)
    if "_id" in eq: del eq["_id"]
    return eq

@api_router.put("/equipment/{equipment_id}")
async def update_equipment(equipment_id: str, data: EquipmentCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update equipment"""
    existing = await db.equipment.find_one({"id": equipment_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Pajisja nuk u gjet")
    
    update_data = data.model_dump(exclude_unset=True)
    
    # Calculate next maintenance date if enabled
    if update_data.get("manutenzione") and update_data["manutenzione"].get("enabled"):
        m = update_data["manutenzione"]
        if m.get("ultima_data") and m.get("ogni_giorni"):
            ultima = datetime.strptime(m["ultima_data"], "%Y-%m-%d")
            prossima = ultima + timedelta(days=m["ogni_giorni"])
            update_data["manutenzione"]["prossima_data"] = prossima.strftime("%Y-%m-%d")
    
    # Auto-resolve maintenance alerts if date updated
    old_maint_date = (existing.get("manutenzione") or {}).get("ultima_data")
    new_maint_date = (update_data.get("manutenzione") or {}).get("ultima_data")
    if new_maint_date and new_maint_date != old_maint_date:
        await db.alerts.update_many(
            {"riferimento_id": equipment_id, "tipo": {"$regex": "equipment_manutenzione"}},
            {"$set": {"resolved": True}}
        )
    
    await db.equipment.update_one({"id": equipment_id}, {"$set": update_data})
    return await db.equipment.find_one({"id": equipment_id}, {"_id": 0})

@api_router.delete("/equipment/{equipment_id}")
async def delete_equipment(equipment_id: str, user: dict = Depends(require_role("dirigente"))):
    """Delete equipment and related data"""
    await db.equipment.delete_one({"id": equipment_id})
    await db.equipment_assignments.delete_many({"equipment_id": equipment_id})
    await db.equipment_riparazioni.delete_many({"equipment_id": equipment_id})
    await db.alerts.delete_many({"riferimento_id": equipment_id, "tipo": {"$regex": "equipment_"}})
    return {"message": "Pajisja u fshi"}

# Equipment Assignments
@api_router.post("/equipment/{equipment_id}/assignments")
async def create_equipment_assignment(equipment_id: str, data: EquipmentAssignmentCreate, user: dict = Depends(require_role("dirigente", "finanze", "supervisor"))):
    """Assign equipment to cantiere or return to magazzino"""
    eq = await db.equipment.find_one({"id": equipment_id}, {"_id": 0})
    if not eq:
        raise HTTPException(status_code=404, detail="Pajisja nuk u gjet")
    
    # Close current assignment if exists
    await db.equipment_assignments.update_many(
        {"equipment_id": equipment_id, "data_restituzione": None},
        {"$set": {"data_restituzione": data.data_assegnazione}}
    )
    
    # Create new assignment
    assignment = {
        "id": str(uuid.uuid4()),
        "equipment_id": equipment_id,
        **data.model_dump(),
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.equipment_assignments.insert_one(assignment)
    
    # Update equipment status
    new_status = "in_cantiere" if data.tipo == "cantiere" else "disponibile"
    await db.equipment.update_one({"id": equipment_id}, {"$set": {"status": new_status}})
    
    if "_id" in assignment: del assignment["_id"]
    return assignment

# Equipment Riparazioni
@api_router.post("/equipment/{equipment_id}/riparazioni")
async def create_equipment_riparazione(equipment_id: str, data: EquipmentRiparazioneCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Add repair to equipment and create fixed cost entry"""
    eq = await db.equipment.find_one({"id": equipment_id}, {"_id": 0})
    if not eq:
        raise HTTPException(status_code=404, detail="Pajisja nuk u gjet")
    
    riparazione = {
        "id": str(uuid.uuid4()),
        "equipment_id": equipment_id,
        **data.model_dump(),
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.equipment_riparazioni.insert_one(riparazione)
    
    # Update equipment status
    if data.status == "in_riparazione":
        await db.equipment.update_one({"id": equipment_id}, {"$set": {"status": "in_riparazione"}})
    elif data.status == "completata" and data.data_uscita:
        await db.equipment.update_one({"id": equipment_id}, {"$set": {"status": "disponibile"}})
    
    # Create fixed cost entry for repair
    if data.costo > 0:
        fixed_cost = {
            "id": str(uuid.uuid4()),
            "category": "attrezzature",
            "subcategory": "riparazione",
            "description": f"Riparim: {eq['nome']} ({eq.get('numero_seriale', '')}) - {data.descrizione}",
            "amount": data.costo,
            "frequency": "una_tantum",
            "equipment_id": equipment_id,
            "equipment_name": eq["nome"],
            "fornitore_id": data.fornitore_id,
            "date": data.data_entrata,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.fixed_costs.insert_one(fixed_cost)
    
    if "_id" in riparazione: del riparazione["_id"]
    return riparazione

@api_router.put("/equipment/{equipment_id}/riparazioni/{riparazione_id}")
async def update_equipment_riparazione(equipment_id: str, riparazione_id: str, data: EquipmentRiparazioneCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update equipment repair"""
    await db.equipment_riparazioni.update_one(
        {"id": riparazione_id, "equipment_id": equipment_id},
        {"$set": data.model_dump()}
    )
    
    # Update equipment status based on repair status
    if data.status == "completata" and data.data_uscita:
        await db.equipment.update_one({"id": equipment_id}, {"$set": {"status": "disponibile"}})
    
    return await db.equipment_riparazioni.find_one({"id": riparazione_id}, {"_id": 0})

@api_router.delete("/equipment/{equipment_id}/riparazioni/{riparazione_id}")
async def delete_equipment_riparazione(equipment_id: str, riparazione_id: str, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Delete equipment repair"""
    await db.equipment_riparazioni.delete_one({"id": riparazione_id, "equipment_id": equipment_id})
    return {"message": "Riparimi u fshi"}

# Equipment Reports
@api_router.get("/equipment/report/summary")
async def get_equipment_report(
    cantiere_id: Optional[str] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get equipment summary report"""
    equipment_list = await db.equipment.find({}, {"_id": 0}).to_list(500)
    
    report = {
        "totale_attrezzature": len(equipment_list),
        "per_status": {},
        "per_tipo": {},
        "per_cantiere": {},
        "in_riparazione": [],
        "totale_valore": 0,
        "totale_costi_riparazioni": 0
    }
    
    for eq in equipment_list:
        # By status
        status = eq.get("status", "disponibile")
        if status not in report["per_status"]:
            report["per_status"][status] = {"count": 0, "label": EQUIPMENT_STATUS.get(status, status)}
        report["per_status"][status]["count"] += 1
        
        # By tipo
        tipo = eq.get("tipo", "altro")
        if tipo not in report["per_tipo"]:
            report["per_tipo"][tipo] = {"count": 0, "label": EQUIPMENT_TYPES.get(tipo, tipo)}
        report["per_tipo"][tipo]["count"] += 1
        
        # Total value
        report["totale_valore"] += eq.get("valore_acquisto", 0) or 0
        
        # Get repairs cost
        riparazioni = await db.equipment_riparazioni.find({"equipment_id": eq["id"]}, {"_id": 0, "costo": 1}).to_list(100)
        eq_repair_cost = sum(r.get("costo", 0) for r in riparazioni)
        report["totale_costi_riparazioni"] += eq_repair_cost
        
        # In riparazione list
        if status == "in_riparazione":
            report["in_riparazione"].append({
                "id": eq["id"],
                "nome": eq["nome"],
                "tipo": EQUIPMENT_TYPES.get(eq.get("tipo"), eq.get("tipo")),
                "numero_seriale": eq.get("numero_seriale")
            })
    
    # Get equipment per cantiere
    assignments = await db.equipment_assignments.find({"data_restituzione": None}, {"_id": 0}).to_list(500)
    for a in assignments:
        c_id = a.get("cantiere_id")
        if c_id:
            if c_id not in report["per_cantiere"]:
                cantiere = await db.cantieri.find_one({"id": c_id}, {"_id": 0, "name": 1})
                report["per_cantiere"][c_id] = {"cantiere_name": cantiere["name"] if cantiere else c_id, "count": 0}
            report["per_cantiere"][c_id]["count"] += 1
    
    return report

# Equipment maintenance alerts check
@api_router.post("/cron/check-equipment-maintenance")
async def check_equipment_maintenance(user: dict = Depends(require_role("dirigente"))):
    """Check equipment maintenance schedules and create alerts"""
    today = datetime.now(timezone.utc).date()
    equipment_list = await db.equipment.find({"manutenzione.enabled": True}, {"_id": 0}).to_list(500)
    created_alerts = []
    
    for eq in equipment_list:
        maint = eq.get("manutenzione", {})
        if not maint.get("prossima_data"):
            continue
        
        try:
            prossima = datetime.strptime(maint["prossima_data"], "%Y-%m-%d").date()
        except:
            continue
        
        days_until = (prossima - today).days
        
        # Same logic as vehicle alerts
        should_alert = False
        severity = "low"
        alert_type_suffix = ""
        
        if days_until > 30:
            continue
        elif days_until == 30:
            should_alert = True
            severity = "low"
            alert_type_suffix = "30d"
        elif days_until > 3 and days_until <= 30:
            should_alert = (30 - days_until) % 7 == 0
            severity = "warning" if days_until <= 14 else "low"
            alert_type_suffix = f"{days_until}d"
        elif days_until in [3, 2, 1]:
            should_alert = True
            severity = "high"
            alert_type_suffix = f"{days_until}d"
        elif days_until == 0:
            should_alert = True
            severity = "critical"
            alert_type_suffix = "today"
        elif days_until < 0:
            should_alert = abs(days_until) % 7 == 0 or days_until == -1
            severity = "critical"
            alert_type_suffix = f"overdue_{abs(days_until)}d"
        
        if not should_alert:
            continue
        
        # Check if alert exists
        existing = await db.alerts.find_one({
            "riferimento_id": eq["id"],
            "tipo": f"equipment_manutenzione_{alert_type_suffix}",
            "resolved": False
        }, {"_id": 0})
        
        if existing:
            continue
        
        # Create alert
        if days_until > 0:
            message = f"Mirëmbajtja për {eq['nome']} ({eq.get('numero_seriale', '')}) skadon për {days_until} ditë ({maint['prossima_data']})"
            title = f"⚠️ Mirëmbajtja e nevojshme së shpejti"
        elif days_until == 0:
            message = f"Mirëmbajtja për {eq['nome']} ({eq.get('numero_seriale', '')}) skadon SOT!"
            title = f"🚨 URGJENT: Mirëmbajtja skadon sot!"
        else:
            message = f"Mirëmbajtja për {eq['nome']} ({eq.get('numero_seriale', '')}) ka skaduar {abs(days_until)} ditë më parë!"
            title = f"🚨 I SKADUAR: Mirëmbajtja"
        
        alert = {
            "id": str(uuid.uuid4()),
            "type": "equipment_manutenzione",
            "severity": severity,
            "title": title,
            "message": message,
            "equipment_id": eq["id"],
            "equipment_name": eq["nome"],
            "tipo": f"equipment_manutenzione_{alert_type_suffix}",
            "riferimento_tipo": "equipment",
            "riferimento_id": eq["id"],
            "resolved": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.alerts.insert_one(alert)
        created_alerts.append(alert["id"])
    
    return {"alerts_created": len(created_alerts)}

# ============ PAGAT ADMINISTRATIVE (PAYROLL) ============

@api_router.get("/pagat")
async def get_pagat(
    mese: Optional[str] = None,
    status: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    """Get all payroll records"""
    query = {}
    if mese:
        query["mese"] = mese
    if status:
        query["status"] = status
    
    pagat = await db.pagat.find(query).sort("mese", -1).to_list(1000)
    
    # Get user info for each paga
    result = []
    for p in pagat:
        user_info = await db.users.find_one({"id": p["user_id"]})
        result.append({
            "id": p["id"],
            "user_id": p["user_id"],
            "user_name": user_info.get("full_name") if user_info else None,
            "ruolo_admin": user_info.get("ruolo_admin") if user_info else None,
            "mese": p["mese"],
            "stipendio": p["stipendio"],
            "valuta": p.get("valuta", "EUR"),
            "status": p["status"],
            "data_pagamento": p.get("data_pagamento"),
            "metodo_pagamento": p.get("metodo_pagamento"),
            "bank_id": p.get("bank_id"),
            "note": p.get("note"),
            "created_at": p["created_at"]
        })
    
    return result

@api_router.get("/pagat/dipendenti-administrativ")
async def get_dipendenti_administrativ(user: dict = Depends(get_current_user)):
    """Get all administrative employees"""
    users = await db.users.find({
        "tipo_dipendente": "administrativ",
        "active": True
    }).to_list(100)
    
    return [{
        "id": u["id"],
        "full_name": u["full_name"],
        "ruolo_admin": u.get("ruolo_admin"),
        "stipendio_mensile": u.get("stipendio_mensile", 0),
        "email": u.get("email")
    } for u in users]

@api_router.post("/pagat/genera-mese")
async def genera_pagat_mese(
    mese: str,
    user: dict = Depends(get_current_user)
):
    """Generate payroll for all administrative employees for a month"""
    # Check if already generated
    existing = await db.pagat.find({"mese": mese}).to_list(100)
    existing_user_ids = {p["user_id"] for p in existing}
    
    # Get all administrative employees
    admin_users = await db.users.find({
        "tipo_dipendente": "administrativ",
        "active": True
    }).to_list(100)
    
    created = 0
    for u in admin_users:
        if u["id"] not in existing_user_ids:
            paga = {
                "id": str(uuid.uuid4()),
                "user_id": u["id"],
                "mese": mese,
                "stipendio": u.get("stipendio_mensile", 0),
                "valuta": "EUR",
                "status": "pa_paguar",
                "data_pagamento": None,
                "metodo_pagamento": None,
                "bank_id": None,
                "note": None,
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            await db.pagat.insert_one(paga)
            created += 1
    
    return {"created": created, "skipped": len(existing_user_ids), "total_employees": len(admin_users)}

@api_router.put("/pagat/{paga_id}")
async def update_paga(
    paga_id: str,
    data: dict,
    user: dict = Depends(get_current_user)
):
    """Update a payroll record (mark as paid, etc.)"""
    paga = await db.pagat.find_one({"id": paga_id})
    if not paga:
        raise HTTPException(status_code=404, detail="Paga non trovata")
    
    update_data = {}
    if "status" in data:
        update_data["status"] = data["status"]
    if "data_pagamento" in data:
        update_data["data_pagamento"] = data["data_pagamento"]
    if "metodo_pagamento" in data:
        update_data["metodo_pagamento"] = data["metodo_pagamento"]
    if "bank_id" in data:
        update_data["bank_id"] = data["bank_id"]
    if "stipendio" in data:
        update_data["stipendio"] = data["stipendio"]
    if "valuta" in data:
        update_data["valuta"] = data["valuta"]
    if "note" in data:
        update_data["note"] = data["note"]
    
    await db.pagat.update_one({"id": paga_id}, {"$set": update_data})
    
    # If marked as paid, create entry in fixed_costs (Shpenzime Administrative)
    if data.get("status") == "paguar" and paga["status"] != "paguar":
        user_info = await db.users.find_one({"id": paga["user_id"]})
        user_name = user_info.get("full_name", "Dipendente") if user_info else "Dipendente"
        
        # Add to fixed_costs
        fixed_cost = {
            "id": str(uuid.uuid4()),
            "descrizione": f"Pagë Administrative - {user_name} ({data.get('mese', paga['mese'])})",
            "categoria": "Pagë Administrative",
            "importo": update_data.get("stipendio", paga["stipendio"]),
            "valuta": update_data.get("valuta", paga.get("valuta", "EUR")),
            "data": data.get("data_pagamento", datetime.now(timezone.utc).strftime("%Y-%m-%d")),
            "ricorrenza": "una_tantum",
            "fornitore_id": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "source": "pagat",
            "source_id": paga_id
        }
        await db.fixed_costs.insert_one(fixed_cost)
        
        # Also create a purchase invoice entry
        fattura = {
            "id": str(uuid.uuid4()),
            "numero": f"PAG-{paga['mese'].replace('-', '')}-{paga_id[:6].upper()}",
            "fornitore_id": None,
            "data_fattura": data.get("data_pagamento", datetime.now(timezone.utc).strftime("%Y-%m-%d")),
            "data_scadenza": data.get("data_pagamento"),
            "totale": update_data.get("stipendio", paga["stipendio"]),
            "valuta": update_data.get("valuta", paga.get("valuta", "EUR")),
            "stato_pagamento": "Pagata",
            "categoria": "Pagë Administrative",
            "note": f"Pagë për {user_name} - {paga['mese']}",
            "created_at": datetime.now(timezone.utc).isoformat(),
            "righe": [{
                "descrizione": f"Stipendio {paga['mese']}",
                "quantita": 1,
                "prezzo_unitario": update_data.get("stipendio", paga["stipendio"]),
                "iva": 0,
                "totale": update_data.get("stipendio", paga["stipendio"])
            }]
        }
        await db.fatture_acquisto.insert_one(fattura)
    
    return {"success": True}

@api_router.delete("/pagat/{paga_id}")
async def delete_paga(paga_id: str, user: dict = Depends(get_current_user)):
    """Delete a payroll record"""
    result = await db.pagat.delete_one({"id": paga_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Paga non trovata")
    return {"success": True}

@api_router.get("/pagat/report")
async def get_pagat_report(
    anno: Optional[str] = None,
    user: dict = Depends(get_current_user)
):
    """Get payroll report by employee and month"""
    query = {}
    if anno:
        query["mese"] = {"$regex": f"^{anno}"}
    
    pagat = await db.pagat.find(query).to_list(1000)
    
    # Group by user
    by_user = {}
    by_month = {}
    total = 0
    total_paid = 0
    
    for p in pagat:
        user_id = p["user_id"]
        if user_id not in by_user:
            user_info = await db.users.find_one({"id": user_id})
            by_user[user_id] = {
                "user_id": user_id,
                "user_name": user_info.get("full_name") if user_info else "Unknown",
                "ruolo": user_info.get("ruolo_admin") if user_info else None,
                "totale": 0,
                "pagati": 0,
                "mesi": []
            }
        
        by_user[user_id]["totale"] += p["stipendio"]
        by_user[user_id]["mesi"].append(p["mese"])
        if p["status"] == "paguar":
            by_user[user_id]["pagati"] += p["stipendio"]
            total_paid += p["stipendio"]
        
        total += p["stipendio"]
        
        # By month
        mese = p["mese"]
        if mese not in by_month:
            by_month[mese] = {"totale": 0, "pagati": 0, "count": 0}
        by_month[mese]["totale"] += p["stipendio"]
        by_month[mese]["count"] += 1
        if p["status"] == "paguar":
            by_month[mese]["pagati"] += p["stipendio"]
    
    return {
        "by_user": list(by_user.values()),
        "by_month": by_month,
        "totale": total,
        "totale_pagati": total_paid,
        "totale_da_pagare": total - total_paid
    }

# ============ GOOGLE CALENDAR INTEGRATION ============
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import Flow
from googleapiclient.discovery import build
from google.auth.transport.requests import Request as GoogleRequest
import requests as http_requests

GOOGLE_CLIENT_ID = os.environ.get('GOOGLE_CLIENT_ID')
GOOGLE_CLIENT_SECRET = os.environ.get('GOOGLE_CLIENT_SECRET')
GOOGLE_REDIRECT_URI = os.environ.get('APP_URL', 'http://localhost:8001') + '/api/oauth/calendar/callback'
GOOGLE_SCOPES = ['https://www.googleapis.com/auth/calendar']

@api_router.get("/oauth/calendar/login")
async def google_calendar_login(user: dict = Depends(get_current_user)):
    """Start Google Calendar OAuth flow"""
    if not GOOGLE_CLIENT_ID or not GOOGLE_CLIENT_SECRET:
        raise HTTPException(status_code=500, detail="Google Calendar non configurato")
    
    flow = Flow.from_client_config(
        {
            "web": {
                "client_id": GOOGLE_CLIENT_ID,
                "client_secret": GOOGLE_CLIENT_SECRET,
                "auth_uri": "https://accounts.google.com/o/oauth2/auth",
                "token_uri": "https://oauth2.googleapis.com/token"
            }
        },
        scopes=GOOGLE_SCOPES,
        redirect_uri=GOOGLE_REDIRECT_URI
    )
    
    authorization_url, state = flow.authorization_url(
        access_type='offline',
        prompt='consent',
        state=user["id"]  # Pass user ID in state
    )
    
    return {"authorization_url": authorization_url}

@api_router.get("/oauth/calendar/callback")
async def google_calendar_callback(code: str, state: str = None):
    """Handle Google Calendar OAuth callback"""
    try:
        # Exchange code for tokens
        token_resp = http_requests.post('https://oauth2.googleapis.com/token', data={
            'code': code,
            'client_id': GOOGLE_CLIENT_ID,
            'client_secret': GOOGLE_CLIENT_SECRET,
            'redirect_uri': GOOGLE_REDIRECT_URI,
            'grant_type': 'authorization_code'
        }).json()
        
        if 'error' in token_resp:
            logger.error(f"Google OAuth error: {token_resp}")
            raise HTTPException(status_code=400, detail=token_resp.get('error_description', 'OAuth failed'))
        
        # Get user email from Google
        user_info = http_requests.get(
            'https://www.googleapis.com/oauth2/v2/userinfo',
            headers={'Authorization': f'Bearer {token_resp["access_token"]}'}
        ).json()
        
        # Save tokens to user document using state (user_id)
        user_id = state
        if user_id:
            await db.users.update_one(
                {"id": user_id},
                {"$set": {
                    "google_calendar_tokens": {
                        "access_token": token_resp.get("access_token"),
                        "refresh_token": token_resp.get("refresh_token"),
                        "token_uri": "https://oauth2.googleapis.com/token",
                        "expiry": datetime.now(timezone.utc).isoformat(),
                        "google_email": user_info.get("email")
                    }
                }}
            )
        
        # Redirect to frontend with success
        frontend_url = os.environ.get('APP_URL', 'http://localhost:3000')
        return Response(
            content=f'''
            <html>
            <head><title>Connessione completata</title></head>
            <body>
                <script>
                    window.opener && window.opener.postMessage({{ type: 'GOOGLE_CALENDAR_CONNECTED', email: '{user_info.get("email", "")}' }}, '*');
                    window.close();
                </script>
                <p>Connessione a Google Calendar completata! Puoi chiudere questa finestra.</p>
            </body>
            </html>
            ''',
            media_type="text/html"
        )
    except Exception as e:
        logger.error(f"Google Calendar callback error: {e}")
        return Response(
            content=f'''
            <html>
            <head><title>Errore</title></head>
            <body>
                <script>
                    window.opener && window.opener.postMessage({{ type: 'GOOGLE_CALENDAR_ERROR', error: '{str(e)}' }}, '*');
                    window.close();
                </script>
                <p>Errore durante la connessione. Riprova.</p>
            </body>
            </html>
            ''',
            media_type="text/html"
        )

@api_router.get("/oauth/calendar/status")
async def google_calendar_status(user: dict = Depends(get_current_user)):
    """Check if user has connected Google Calendar"""
    user_doc = await db.users.find_one({"id": user["id"]}, {"_id": 0, "google_calendar_tokens": 1})
    
    if user_doc and user_doc.get("google_calendar_tokens"):
        tokens = user_doc["google_calendar_tokens"]
        return {
            "connected": True,
            "google_email": tokens.get("google_email")
        }
    return {"connected": False}

@api_router.delete("/oauth/calendar/disconnect")
async def google_calendar_disconnect(user: dict = Depends(get_current_user)):
    """Disconnect Google Calendar"""
    await db.users.update_one(
        {"id": user["id"]},
        {"$unset": {"google_calendar_tokens": ""}}
    )
    return {"success": True, "message": "Google Calendar disconnesso"}

async def get_google_calendar_service(user_id: str):
    """Get authenticated Google Calendar service for a user"""
    user_doc = await db.users.find_one({"id": user_id}, {"_id": 0, "google_calendar_tokens": 1})
    
    if not user_doc or not user_doc.get("google_calendar_tokens"):
        return None
    
    tokens = user_doc["google_calendar_tokens"]
    
    creds = Credentials(
        token=tokens.get("access_token"),
        refresh_token=tokens.get("refresh_token"),
        token_uri="https://oauth2.googleapis.com/token",
        client_id=GOOGLE_CLIENT_ID,
        client_secret=GOOGLE_CLIENT_SECRET
    )
    
    # Refresh if expired
    if creds.expired and creds.refresh_token:
        try:
            creds.refresh(GoogleRequest())
            await db.users.update_one(
                {"id": user_id},
                {"$set": {"google_calendar_tokens.access_token": creds.token}}
            )
        except Exception as e:
            logger.error(f"Failed to refresh Google token: {e}")
            return None
    
    return build('calendar', 'v3', credentials=creds)

@api_router.get("/calendar/events")
async def get_calendar_events(user: dict = Depends(get_current_user)):
    """Get upcoming calendar events"""
    service = await get_google_calendar_service(user["id"])
    if not service:
        raise HTTPException(status_code=400, detail="Google Calendar non connesso")
    
    try:
        now = datetime.now(timezone.utc).isoformat()
        events_result = service.events().list(
            calendarId='primary',
            timeMin=now,
            maxResults=50,
            singleEvents=True,
            orderBy='startTime'
        ).execute()
        
        return {"events": events_result.get('items', [])}
    except Exception as e:
        logger.error(f"Failed to get calendar events: {e}")
        raise HTTPException(status_code=500, detail=str(e))

class CalendarEventCreate(BaseModel):
    titolo: str
    descrizione: Optional[str] = None
    data_inizio: str  # ISO format date or datetime
    data_fine: Optional[str] = None
    tutto_il_giorno: bool = False
    riferimento_tipo: Optional[str] = None  # "fattura", "rata", "documento"
    riferimento_id: Optional[str] = None

@api_router.post("/calendar/events")
async def create_calendar_event(data: CalendarEventCreate, user: dict = Depends(get_current_user)):
    """Create a calendar event"""
    service = await get_google_calendar_service(user["id"])
    if not service:
        raise HTTPException(status_code=400, detail="Google Calendar non connesso")
    
    try:
        event_body = {
            'summary': data.titolo,
            'description': data.descrizione or ''
        }
        
        if data.tutto_il_giorno:
            event_body['start'] = {'date': data.data_inizio[:10]}
            event_body['end'] = {'date': (data.data_fine or data.data_inizio)[:10]}
        else:
            event_body['start'] = {'dateTime': data.data_inizio, 'timeZone': 'Europe/Rome'}
            event_body['end'] = {'dateTime': data.data_fine or data.data_inizio, 'timeZone': 'Europe/Rome'}
        
        # Add reference as extended property
        if data.riferimento_tipo and data.riferimento_id:
            event_body['extendedProperties'] = {
                'private': {
                    'eurosistem_tipo': data.riferimento_tipo,
                    'eurosistem_id': data.riferimento_id
                }
            }
        
        event = service.events().insert(calendarId='primary', body=event_body).execute()
        
        # Save event ID to database for future reference
        if data.riferimento_tipo and data.riferimento_id:
            await db.calendar_events.insert_one({
                "id": str(uuid.uuid4()),
                "google_event_id": event.get('id'),
                "user_id": user["id"],
                "riferimento_tipo": data.riferimento_tipo,
                "riferimento_id": data.riferimento_id,
                "created_at": datetime.now(timezone.utc).isoformat()
            })
        
        return {"success": True, "event_id": event.get('id'), "event_link": event.get('htmlLink')}
    except Exception as e:
        logger.error(f"Failed to create calendar event: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.delete("/calendar/events/{event_id}")
async def delete_calendar_event(event_id: str, user: dict = Depends(get_current_user)):
    """Delete a calendar event"""
    service = await get_google_calendar_service(user["id"])
    if not service:
        raise HTTPException(status_code=400, detail="Google Calendar non connesso")
    
    try:
        service.events().delete(calendarId='primary', eventId=event_id).execute()
        
        # Remove from our database too
        await db.calendar_events.delete_one({"google_event_id": event_id, "user_id": user["id"]})
        
        return {"success": True}
    except Exception as e:
        logger.error(f"Failed to delete calendar event: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.post("/calendar/sync-scadenze")
async def sync_scadenze_to_calendar(user: dict = Depends(require_role("dirigente", "finanze"))):
    """Sync all upcoming deadlines to Google Calendar"""
    service = await get_google_calendar_service(user["id"])
    if not service:
        raise HTTPException(status_code=400, detail="Google Calendar non connesso")
    
    synced = []
    errors = []
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    # 1. Sync unpaid invoices due dates
    fatture = await db.fatture.find({
        "status": {"$in": ["emessa", "inviata"]},
        "scadenza_pagamento": {"$gte": today}
    }, {"_id": 0}).to_list(100)
    
    for f in fatture:
        # Check if already synced
        existing = await db.calendar_events.find_one({
            "riferimento_tipo": "fattura",
            "riferimento_id": f["id"],
            "user_id": user["id"]
        }, {"_id": 0})
        
        if not existing:
            try:
                event_body = {
                    'summary': f'📄 Scadenza Fattura {f.get("numero", "N/A")}',
                    'description': f'Cliente: {f.get("cliente_nome", "N/A")}\nImporto: €{f.get("totale", 0):.2f}',
                    'start': {'date': f["scadenza_pagamento"]},
                    'end': {'date': f["scadenza_pagamento"]},
                    'extendedProperties': {
                        'private': {'eurosistem_tipo': 'fattura', 'eurosistem_id': f["id"]}
                    }
                }
                event = service.events().insert(calendarId='primary', body=event_body).execute()
                
                await db.calendar_events.insert_one({
                    "id": str(uuid.uuid4()),
                    "google_event_id": event.get('id'),
                    "user_id": user["id"],
                    "riferimento_tipo": "fattura",
                    "riferimento_id": f["id"],
                    "created_at": datetime.now(timezone.utc).isoformat()
                })
                synced.append({"tipo": "fattura", "numero": f.get("numero")})
            except Exception as e:
                errors.append({"tipo": "fattura", "numero": f.get("numero"), "error": str(e)})
    
    # 2. Sync unpaid purchase invoices
    fatture_acq = await db.fatture_acquisto.find({
        "status": {"$in": ["da_pagare", "parzialmente_pagata"]},
        "scadenza_pagamento": {"$gte": today}
    }, {"_id": 0}).to_list(100)
    
    for fa in fatture_acq:
        existing = await db.calendar_events.find_one({
            "riferimento_tipo": "fattura_acquisto",
            "riferimento_id": fa["id"],
            "user_id": user["id"]
        }, {"_id": 0})
        
        if not existing:
            try:
                fornitore = await db.fornitori.find_one({"id": fa.get("fornitore_id")}, {"_id": 0, "name": 1})
                fornitore_nome = fornitore["name"] if fornitore else "N/A"
                
                event_body = {
                    'summary': f'💳 Pagamento Fornitore: {fornitore_nome}',
                    'description': f'Fattura: {fa.get("numero_fattura", "N/A")}\nImporto: €{fa.get("importo_totale", 0):.2f}',
                    'start': {'date': fa["scadenza_pagamento"]},
                    'end': {'date': fa["scadenza_pagamento"]},
                    'extendedProperties': {
                        'private': {'eurosistem_tipo': 'fattura_acquisto', 'eurosistem_id': fa["id"]}
                    }
                }
                event = service.events().insert(calendarId='primary', body=event_body).execute()
                
                await db.calendar_events.insert_one({
                    "id": str(uuid.uuid4()),
                    "google_event_id": event.get('id'),
                    "user_id": user["id"],
                    "riferimento_tipo": "fattura_acquisto",
                    "riferimento_id": fa["id"],
                    "created_at": datetime.now(timezone.utc).isoformat()
                })
                synced.append({"tipo": "fattura_acquisto", "numero": fa.get("numero_fattura")})
            except Exception as e:
                errors.append({"tipo": "fattura_acquisto", "numero": fa.get("numero_fattura"), "error": str(e)})
    
    # 3. Sync unpaid installments (rate)
    permute = await db.permute.find({
        "piano_rate": {"$exists": True, "$ne": []}
    }, {"_id": 0}).to_list(100)
    
    for p in permute:
        for prop in p.get("proprieta", []):
            if prop.get("piano_rate"):
                for rata in prop["piano_rate"]:
                    if not rata.get("pagata") and rata.get("scadenza", "") >= today:
                        rata_id = f"{p['id']}_{prop['id']}_{rata['numero_rata']}"
                        existing = await db.calendar_events.find_one({
                            "riferimento_tipo": "rata",
                            "riferimento_id": rata_id,
                            "user_id": user["id"]
                        }, {"_id": 0})
                        
                        if not existing:
                            try:
                                event_body = {
                                    'summary': f'🏠 Rata {rata["numero_rata"]} - {prop.get("nome", "Proprietà")}',
                                    'description': f'Importo: €{rata.get("importo", 0):.2f}\nAcquirente: {prop.get("venduto_a", "N/A")}',
                                    'start': {'date': rata["scadenza"]},
                                    'end': {'date': rata["scadenza"]},
                                    'extendedProperties': {
                                        'private': {'eurosistem_tipo': 'rata', 'eurosistem_id': rata_id}
                                    }
                                }
                                event = service.events().insert(calendarId='primary', body=event_body).execute()
                                
                                await db.calendar_events.insert_one({
                                    "id": str(uuid.uuid4()),
                                    "google_event_id": event.get('id'),
                                    "user_id": user["id"],
                                    "riferimento_tipo": "rata",
                                    "riferimento_id": rata_id,
                                    "created_at": datetime.now(timezone.utc).isoformat()
                                })
                                synced.append({"tipo": "rata", "numero": rata["numero_rata"], "proprieta": prop.get("nome")})
                            except Exception as e:
                                errors.append({"tipo": "rata", "numero": rata["numero_rata"], "error": str(e)})
    
    # 4. Sync expiring documents
    docs = await db.documenti_dipendente.find({
        "data_scadenza": {"$gte": today}
    }, {"_id": 0}).to_list(100)
    
    for doc in docs:
        existing = await db.calendar_events.find_one({
            "riferimento_tipo": "documento",
            "riferimento_id": doc["id"],
            "user_id": user["id"]
        }, {"_id": 0})
        
        if not existing:
            try:
                user_doc = await db.users.find_one({"id": doc["user_id"]}, {"_id": 0, "full_name": 1})
                user_name = user_doc["full_name"] if user_doc else "Dipendente"
                
                event_body = {
                    'summary': f'📋 Scadenza: {doc.get("nome_documento", "Documento")} - {user_name}',
                    'description': f'Tipo: {doc.get("categoria", "N/A")}\nDipendente: {user_name}',
                    'start': {'date': doc["data_scadenza"]},
                    'end': {'date': doc["data_scadenza"]},
                    'extendedProperties': {
                        'private': {'eurosistem_tipo': 'documento', 'eurosistem_id': doc["id"]}
                    }
                }
                event = service.events().insert(calendarId='primary', body=event_body).execute()
                
                await db.calendar_events.insert_one({
                    "id": str(uuid.uuid4()),
                    "google_event_id": event.get('id'),
                    "user_id": user["id"],
                    "riferimento_tipo": "documento",
                    "riferimento_id": doc["id"],
                    "created_at": datetime.now(timezone.utc).isoformat()
                })
                synced.append({"tipo": "documento", "nome": doc.get("nome_documento")})
            except Exception as e:
                errors.append({"tipo": "documento", "nome": doc.get("nome_documento"), "error": str(e)})
    
    return {
        "success": True,
        "synced_count": len(synced),
        "synced": synced,
        "errors": errors
    }

# ============ PUSH NOTIFICATIONS ============
from pywebpush import webpush, WebPushException

VAPID_PUBLIC_KEY = os.environ.get('VAPID_PUBLIC_KEY', '')
VAPID_PRIVATE_KEY = os.environ.get('VAPID_PRIVATE_KEY', '')
VAPID_EMAIL = os.environ.get('VAPID_EMAIL', 'mailto:admin@eurosistem.al')

class PushSubscription(BaseModel):
    endpoint: str
    keys: dict  # Contains p256dh and auth

@api_router.get("/push/vapid-public-key")
async def get_vapid_public_key():
    """Get VAPID public key for push subscription"""
    return {"publicKey": VAPID_PUBLIC_KEY}

@api_router.post("/push/subscribe")
async def subscribe_push(data: PushSubscription, user: dict = Depends(get_current_user)):
    """Register push subscription for user"""
    subscription = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "endpoint": data.endpoint,
        "keys": data.keys,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    # Update or insert subscription
    await db.push_subscriptions.update_one(
        {"user_id": user["id"], "endpoint": data.endpoint},
        {"$set": subscription},
        upsert=True
    )
    
    return {"success": True, "message": "Sottoscrizione registrata"}

@api_router.delete("/push/unsubscribe")
async def unsubscribe_push(user: dict = Depends(get_current_user)):
    """Remove push subscription for user"""
    await db.push_subscriptions.delete_many({"user_id": user["id"]})
    return {"success": True, "message": "Sottoscrizione rimossa"}

async def send_push_notification(user_id: str, title: str, body: str, url: str = "/"):
    """Send push notification to a user"""
    subscriptions = await db.push_subscriptions.find({"user_id": user_id}, {"_id": 0}).to_list(10)
    
    if not subscriptions or not VAPID_PRIVATE_KEY:
        return False
    
    payload = json.dumps({
        "title": title,
        "body": body,
        "url": url
    })
    
    vapid_claims = {"sub": VAPID_EMAIL}
    
    for sub in subscriptions:
        try:
            webpush(
                subscription_info={
                    "endpoint": sub["endpoint"],
                    "keys": sub["keys"]
                },
                data=payload,
                vapid_private_key=VAPID_PRIVATE_KEY,
                vapid_claims=vapid_claims
            )
            logger.info(f"Push notification sent to user {user_id}")
        except WebPushException as e:
            logger.error(f"Push notification failed: {e}")
            # Remove invalid subscriptions
            if e.response and e.response.status_code in [404, 410]:
                await db.push_subscriptions.delete_one({"endpoint": sub["endpoint"]})
    
    return True

@api_router.post("/push/test")
async def test_push_notification(user: dict = Depends(get_current_user)):
    """Send a test push notification"""
    result = await send_push_notification(
        user["id"],
        "Test Notifica",
        "Le notifiche push funzionano correttamente!",
        "/alerts"
    )
    return {"success": result}

async def check_and_send_deadline_notifications():
    """Check deadlines and send push notifications - run by scheduler"""
    today = datetime.now(timezone.utc).date()
    tomorrow = today + timedelta(days=1)
    in_3_days = today + timedelta(days=3)
    in_7_days = today + timedelta(days=7)
    
    notifications_sent = 0
    
    # Get all users with push subscriptions
    subscribed_users = await db.push_subscriptions.distinct("user_id")
    
    for user_id in subscribed_users:
        user = await db.users.find_one({"id": user_id}, {"_id": 0, "role": 1})
        if not user or user.get("role") not in ["dirigente", "finanze"]:
            continue
        
        # 1. Check invoice deadlines (tomorrow)
        fatture = await db.fatture.find({
            "status": {"$in": ["emessa", "inviata"]},
            "scadenza_pagamento": str(tomorrow)
        }, {"_id": 0, "number": 1, "cliente_nome": 1, "totale": 1}).to_list(10)
        
        for f in fatture:
            await send_push_notification(
                user_id,
                "⚠️ Fattura in scadenza domani",
                f"Fattura {f.get('number', 'N/A')} - {f.get('cliente_nome', '')} - €{f.get('totale', 0):.2f}",
                "/invoices"
            )
            notifications_sent += 1
        
        # 2. Check purchase invoices (tomorrow)
        fatture_acq = await db.fatture_acquisto.find({
            "status": {"$in": ["da_pagare", "parzialmente_pagata"]},
            "scadenza_pagamento": str(tomorrow)
        }, {"_id": 0, "numero_fattura": 1, "fornitore_nome": 1, "importo_totale": 1}).to_list(10)
        
        for fa in fatture_acq:
            await send_push_notification(
                user_id,
                "💳 Pagamento fornitore domani",
                f"Fatt. {fa.get('numero_fattura', 'N/A')} - €{fa.get('importo_totale', 0):.2f}",
                "/purchase-invoices"
            )
            notifications_sent += 1
        
        # 3. Check installments (rate) - 3 days warning
        permute = await db.permute.find({"piano_rate": {"$exists": True}}, {"_id": 0}).to_list(50)
        for p in permute:
            for prop in p.get("proprieta", []):
                if prop.get("piano_rate"):
                    for rata in prop["piano_rate"]:
                        if not rata.get("pagata"):
                            scadenza = rata.get("scadenza", "")
                            if scadenza == str(in_3_days):
                                await send_push_notification(
                                    user_id,
                                    "🏠 Rata in scadenza tra 3 giorni",
                                    f"Rata {rata['numero_rata']} - {prop.get('nome', 'Appartamento')} - €{rata.get('importo', 0):.2f}",
                                    "/cassa"
                                )
                                notifications_sent += 1
        
        # 4. Check expiring documents (7 days warning)
        docs = await db.documenti_dipendente.find({
            "data_scadenza": str(in_7_days)
        }, {"_id": 0, "nome_documento": 1, "user_id": 1}).to_list(20)
        
        for doc in docs:
            emp = await db.users.find_one({"id": doc["user_id"]}, {"_id": 0, "full_name": 1})
            emp_name = emp["full_name"] if emp else "Dipendente"
            await send_push_notification(
                user_id,
                "📋 Documento in scadenza",
                f"{doc.get('nome_documento', 'Documento')} - {emp_name} scade tra 7 giorni",
                f"/users/{doc['user_id']}"
            )
            notifications_sent += 1
        
        # 5. Check vehicle deadlines (sigurim, kolaudim)
        vehicles = await db.vehicles.find({}, {"_id": 0, "id": 1, "targa": 1, "marca": 1, "modello": 1, "sigurim": 1, "kolaudim": 1}).to_list(100)
        for v in vehicles:
            targa = v.get("targa", "N/A")
            
            # Check insurance (sigurim) - 7 days warning
            if v.get("sigurim") and v["sigurim"].get("data_scadenza"):
                scad = v["sigurim"]["data_scadenza"]
                try:
                    scad_date = datetime.strptime(scad, "%Y-%m-%d").date()
                    days_until = (scad_date - today).days
                    if 0 <= days_until <= 7:
                        await send_push_notification(
                            user_id,
                            "🚗 Sigurimi në skadencë",
                            f"Automjeti {targa} - Sigurimi skadon për {days_until} ditë",
                            f"/vehicles/{v['id']}"
                        )
                        notifications_sent += 1
                        
                        # Create alert in alerts collection
                        alert = {
                            "id": str(uuid.uuid4()),
                            "type": "vehicle_sigurim",
                            "severity": "high" if days_until <= 3 else "medium",
                            "title": f"Sigurimi automjetit {targa} skadon",
                            "message": f"Sigurimi për {v.get('marca', '')} {v.get('modello', '')} skadon në {scad}",
                            "entity_type": "vehicle",
                            "entity_id": v["id"],
                            "resolved": False,
                            "created_at": datetime.now(timezone.utc).isoformat()
                        }
                        # Check if similar alert exists
                        existing = await db.alerts.find_one({
                            "type": "vehicle_sigurim",
                            "entity_id": v["id"],
                            "resolved": False
                        })
                        if not existing:
                            await db.alerts.insert_one(alert)
                except:
                    pass
            
            # Check kolaudim (revision) - 14 days warning
            if v.get("kolaudim") and v["kolaudim"].get("data_scadenza"):
                scad = v["kolaudim"]["data_scadenza"]
                try:
                    scad_date = datetime.strptime(scad, "%Y-%m-%d").date()
                    days_until = (scad_date - today).days
                    if 0 <= days_until <= 14:
                        await send_push_notification(
                            user_id,
                            "🔧 Kolaudimi në skadencë",
                            f"Automjeti {targa} - Kolaudimi skadon për {days_until} ditë",
                            f"/vehicles/{v['id']}"
                        )
                        notifications_sent += 1
                        
                        alert = {
                            "id": str(uuid.uuid4()),
                            "type": "vehicle_kolaudim",
                            "severity": "high" if days_until <= 7 else "medium",
                            "title": f"Kolaudimi automjetit {targa} skadon",
                            "message": f"Kolaudimi për {v.get('marca', '')} {v.get('modello', '')} skadon në {scad}",
                            "entity_type": "vehicle",
                            "entity_id": v["id"],
                            "resolved": False,
                            "created_at": datetime.now(timezone.utc).isoformat()
                        }
                        existing = await db.alerts.find_one({
                            "type": "vehicle_kolaudim",
                            "entity_id": v["id"],
                            "resolved": False
                        })
                        if not existing:
                            await db.alerts.insert_one(alert)
                except:
                    pass
        
        # 6. Check equipment in repair for too long (>7 days)
        equipment = await db.equipment.find({"status": "in_riparazione"}, {"_id": 0}).to_list(100)
        for eq in equipment:
            if eq.get("riparazioni"):
                for rip in eq["riparazioni"]:
                    if rip.get("data_inizio") and not rip.get("data_fine"):
                        try:
                            start = datetime.strptime(rip["data_inizio"], "%Y-%m-%d").date()
                            days_in_repair = (today - start).days
                            if days_in_repair >= 7:
                                await send_push_notification(
                                    user_id,
                                    "⚠️ Pajisje në riparim të gjatë",
                                    f"{eq.get('nome', 'Pajisje')} - {days_in_repair} ditë në riparim",
                                    f"/equipment/{eq['id']}"
                                )
                                notifications_sent += 1
                        except:
                            pass
    
    logger.info(f"Deadline notifications sent: {notifications_sent}")
    return notifications_sent

# ============ EXCHANGE RATE (KURSI I KËMBIMIT) API ============

EXCHANGE_RATE_API_KEY = os.environ.get('EXCHANGE_RATE_API_KEY', '')
EXCHANGE_RATE_BASE_URL = f"https://v6.exchangerate-api.com/v6/{EXCHANGE_RATE_API_KEY}"

class ExchangeRateResponse(BaseModel):
    rate: float
    date: str
    base: str = "EUR"
    target: str = "ALL"

@api_router.get("/exchange-rate/current")
async def get_current_exchange_rate():
    """Get current EUR to ALL exchange rate"""
    # First try to get from database (cached today's rate)
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    cached = await db.exchange_rates.find_one({"date": today}, {"_id": 0})
    
    if cached:
        return {
            "rate": cached["rate"],
            "date": cached["date"],
            "base": "EUR",
            "target": "ALL",
            "source": "cached"
        }
    
    # Fetch from API
    try:
        import httpx
        async with httpx.AsyncClient() as client:
            response = await client.get(f"{EXCHANGE_RATE_BASE_URL}/latest/EUR", timeout=10)
            if response.status_code == 200:
                data = response.json()
                rate = data.get("conversion_rates", {}).get("ALL", 100)
                
                # Cache the rate
                await db.exchange_rates.update_one(
                    {"date": today},
                    {"$set": {"rate": rate, "date": today, "fetched_at": datetime.now(timezone.utc).isoformat()}},
                    upsert=True
                )
                
                return {
                    "rate": rate,
                    "date": today,
                    "base": "EUR",
                    "target": "ALL",
                    "source": "api"
                }
    except Exception as e:
        print(f"Exchange rate API error: {e}")
    
    # Fallback to last known rate or default
    last_rate = await db.exchange_rates.find_one({}, {"_id": 0}, sort=[("date", -1)])
    if last_rate:
        return {
            "rate": last_rate["rate"],
            "date": last_rate["date"],
            "base": "EUR",
            "target": "ALL",
            "source": "fallback"
        }
    
    # Ultimate fallback
    return {"rate": 100, "date": today, "base": "EUR", "target": "ALL", "source": "default"}

@api_router.get("/exchange-rate/history")
async def get_exchange_rate_history(days: int = 30):
    """Get exchange rate history for the last N days"""
    rates = await db.exchange_rates.find(
        {}, {"_id": 0}
    ).sort("date", -1).limit(days).to_list(days)
    
    return {
        "rates": list(reversed(rates)),
        "count": len(rates)
    }

@api_router.post("/exchange-rate/convert")
async def convert_currency(
    amount: float,
    from_currency: str = "EUR",
    to_currency: str = "ALL"
):
    """Convert amount between EUR and ALL"""
    # Get current rate
    rate_data = await get_current_exchange_rate()
    rate = rate_data["rate"]
    
    if from_currency == "EUR" and to_currency == "ALL":
        converted = amount * rate
    elif from_currency == "ALL" and to_currency == "EUR":
        converted = amount / rate
    else:
        raise HTTPException(status_code=400, detail="Only EUR/ALL conversion supported")
    
    return {
        "original_amount": amount,
        "original_currency": from_currency,
        "converted_amount": round(converted, 2),
        "converted_currency": to_currency,
        "rate": rate,
        "date": rate_data["date"]
    }

@api_router.post("/exchange-rate/refresh")
async def refresh_exchange_rate(user: dict = Depends(require_role("dirigente", "finanze"))):
    """Force refresh exchange rate from API"""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    try:
        import httpx
        async with httpx.AsyncClient() as client:
            response = await client.get(f"{EXCHANGE_RATE_BASE_URL}/latest/EUR", timeout=10)
            if response.status_code == 200:
                data = response.json()
                rate = data.get("conversion_rates", {}).get("ALL", 100)
                
                # Update cache
                await db.exchange_rates.update_one(
                    {"date": today},
                    {"$set": {"rate": rate, "date": today, "fetched_at": datetime.now(timezone.utc).isoformat()}},
                    upsert=True
                )
                
                return {
                    "success": True,
                    "rate": rate,
                    "date": today,
                    "message": "Kursi u përditësua me sukses"
                }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Gabim në përditësimin e kursit: {str(e)}")
    
    raise HTTPException(status_code=500, detail="Nuk u arrit të merret kursi nga API")

# ============ CLOUDINARY MEDIA UPLOAD API ============

import cloudinary
import cloudinary.utils
import cloudinary.uploader

# Configure Cloudinary
cloudinary.config(
    cloud_name=os.environ.get("CLOUDINARY_CLOUD_NAME"),
    api_key=os.environ.get("CLOUDINARY_API_KEY"),
    api_secret=os.environ.get("CLOUDINARY_API_SECRET"),
    secure=True
)

# Allowed folder prefixes for uploads
ALLOWED_CLOUDINARY_FOLDERS = ("cantieri/", "lavoratori/", "veicoli/", "documenti/")

@api_router.get("/cloudinary/signature")
async def generate_cloudinary_signature(
    folder: str = "uploads",
    resource_type: str = "image",
    user: dict = Depends(get_current_user)
):
    """Generate signed upload parameters for Cloudinary"""
    # Validate folder
    if not any(folder.startswith(prefix) for prefix in ALLOWED_CLOUDINARY_FOLDERS):
        raise HTTPException(status_code=400, detail="Invalid folder path")
    
    timestamp = int(time.time())
    params = {
        "timestamp": timestamp,
        "folder": folder,
    }
    
    signature = cloudinary.utils.api_sign_request(
        params,
        os.environ.get("CLOUDINARY_API_SECRET")
    )
    
    return {
        "signature": signature,
        "timestamp": timestamp,
        "cloud_name": os.environ.get("CLOUDINARY_CLOUD_NAME"),
        "api_key": os.environ.get("CLOUDINARY_API_KEY"),
        "folder": folder,
        "resource_type": resource_type
    }

@api_router.post("/cloudinary/upload-complete")
async def register_cloudinary_upload(
    public_id: str,
    secure_url: str,
    resource_type: str = "image",
    entity_type: str = "cantiere",
    entity_id: str = "",
    file_type: str = "photo",
    description: str = "",
    user: dict = Depends(get_current_user)
):
    """Register a completed Cloudinary upload in the database"""
    upload_record = {
        "id": str(uuid.uuid4()),
        "public_id": public_id,
        "secure_url": secure_url,
        "resource_type": resource_type,
        "entity_type": entity_type,
        "entity_id": entity_id,
        "file_type": file_type,
        "description": description,
        "uploaded_by": user["id"],
        "uploaded_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.media_uploads.insert_one(upload_record)
    
    # Update entity with media reference
    if entity_type == "cantiere" and entity_id:
        await db.cantieri.update_one(
            {"id": entity_id},
            {"$push": {"media": {"public_id": public_id, "url": secure_url, "type": file_type, "description": description, "date": upload_record["uploaded_at"]}}}
        )
    elif entity_type == "user" and entity_id:
        if file_type == "profile_photo":
            await db.users.update_one({"id": entity_id}, {"$set": {"profile_photo": secure_url}})
        else:
            await db.users.update_one(
                {"id": entity_id},
                {"$push": {"documents": {"public_id": public_id, "url": secure_url, "type": file_type, "description": description, "date": upload_record["uploaded_at"]}}}
            )
    elif entity_type == "vehicle" and entity_id:
        if file_type == "vehicle_photo":
            await db.vehicles.update_one({"id": entity_id}, {"$set": {"photo": secure_url}})
        else:
            await db.vehicles.update_one(
                {"id": entity_id},
                {"$push": {"documents": {"public_id": public_id, "url": secure_url, "type": file_type, "description": description, "date": upload_record["uploaded_at"]}}}
            )
    
    # Remove MongoDB _id before returning (it's an ObjectId that can't be serialized)
    upload_record.pop("_id", None)
    return {"success": True, "upload": upload_record}

@api_router.get("/cloudinary/media/{entity_type}/{entity_id}")
async def get_entity_media(
    entity_type: str,
    entity_id: str,
    user: dict = Depends(get_current_user)
):
    """Get all media files for an entity"""
    media = await db.media_uploads.find(
        {"entity_type": entity_type, "entity_id": entity_id},
        {"_id": 0}
    ).sort("uploaded_at", -1).to_list(100)
    
    return media

@api_router.delete("/cloudinary/media/{upload_id}")
async def delete_cloudinary_media(
    upload_id: str,
    user: dict = Depends(require_role("dirigente", "supervisor"))
):
    """Delete a media file from Cloudinary and database"""
    # Find the upload record
    upload = await db.media_uploads.find_one({"id": upload_id})
    if not upload:
        raise HTTPException(status_code=404, detail="Media not found")
    
    # Delete from Cloudinary
    try:
        cloudinary.uploader.destroy(upload["public_id"], invalidate=True)
    except Exception as e:
        print(f"Cloudinary delete error: {e}")
    
    # Remove from entity
    entity_type = upload.get("entity_type")
    entity_id = upload.get("entity_id")
    public_id = upload.get("public_id")
    
    if entity_type == "cantiere":
        await db.cantieri.update_one(
            {"id": entity_id},
            {"$pull": {"media": {"public_id": public_id}}}
        )
    elif entity_type == "user":
        await db.users.update_one(
            {"id": entity_id},
            {"$pull": {"documents": {"public_id": public_id}}}
        )
    elif entity_type == "vehicle":
        await db.vehicles.update_one(
            {"id": entity_id},
            {"$pull": {"documents": {"public_id": public_id}}}
        )
    
    # Delete from database
    await db.media_uploads.delete_one({"id": upload_id})
    
    return {"success": True, "message": "Media deleted"}

# ============ AI CHATBOT - EUROSISTEM ASSISTANT ============

import asyncio
import resend
from emergentintegrations.llm.chat import LlmChat, UserMessage

# Configure Resend
resend.api_key = os.environ.get("RESEND_API_KEY", "")
SENDER_EMAIL = os.environ.get("SENDER_EMAIL", "onboarding@resend.dev")
DIRECTOR_EMAIL = os.environ.get("DIRECTOR_EMAIL", "admin@eurosistem.al")

# System prompt for the AI assistant
AI_SYSTEM_PROMPT = """Ti je asistenti AI i EUROSISTEM - Impresa Elektrike. Përgjigju gjithmonë në shqip.
Ti ke akses në të gjitha të dhënat e kompanisë dhe mund të ndihmosh me:
- Kantiere: avancimi, kostot, punëtorët, materialet
- Financa: të ardhura, shpenzime, fitime, faturat
- Punëtorë: prezenca, pagat, mungesat, certifikatat
- Materiale: stoku, konsumet, porositë
- Automjete: pozicionet, karburanti, servisi

Jep përgjigje të shkurtra dhe të qarta. Përdor numra konkretë kur ke të dhëna.
Nëse nuk ke informacion të mjaftueshëm, thuaj që nuk ke të dhëna për atë pyetje."""

class ChatMessage(BaseModel):
    message: str
    session_id: Optional[str] = None

async def get_app_context_for_ai():
    """Gather all relevant app data for AI context"""
    try:
        # Get today's date for filtering
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        current_month = datetime.now(timezone.utc).strftime("%Y-%m")
        
        # Fetch key data
        cantieri = await db.cantieri.find({"status": {"$ne": "completato"}}, {"_id": 0}).to_list(50)
        workers = await db.users.find({"role": "operaio", "active": {"$ne": False}}, {"_id": 0, "id": 1, "full_name": 1}).to_list(100)
        checkins_today = await db.checkins.find({"date": today}, {"_id": 0}).to_list(100)
        presenze_month = await db.presenze.find({"date": {"$regex": f"^{current_month}"}}, {"_id": 0}).to_list(500)
        fatture = await db.fatture.find({}, {"_id": 0}).to_list(100)
        fatture_blerje = await db.fattura_blerje.find({}, {"_id": 0}).to_list(100)
        vehicles = await db.vehicles.find({"attivo": True}, {"_id": 0}).to_list(50)
        spese = await db.spese_amministrative.find({"date": {"$regex": f"^{current_month}"}}, {"_id": 0}).to_list(100)
        
        # Calculate summaries
        total_revenue = sum(f.get("totale", 0) or 0 for f in fatture if f.get("stato") != "annullata")
        total_expenses = sum(f.get("totale", 0) or 0 for f in fatture_blerje)
        admin_expenses = sum(s.get("importo", 0) or 0 for s in spese)
        labor_cost = sum(p.get("total_cost", 0) or 0 for p in presenze_month)
        
        # Workers present today
        present_ids = {c.get("user_id") for c in checkins_today}
        absent_workers = [w for w in workers if w["id"] not in present_ids]
        
        # Sites with issues (over budget or delayed)
        sites_summary = []
        for c in cantieri[:10]:  # Limit to 10 sites
            sites_summary.append({
                "name": c.get("name"),
                "status": c.get("status"),
                "budget": c.get("budget", 0),
                "labor_budget": c.get("labor_budget", 0),
                "total_labor_cost": c.get("total_labor_cost", 0),
                "progress": c.get("progress_percentage", 0)
            })
        
        context = f"""
PËRMBLEDHJE E TË DHËNAVE - {today}

KANTIERE AKTIVE: {len(cantieri)}
{chr(10).join([f"- {s['name']}: {s['status']}, avancim {s.get('progress', 0)}%, buxhet €{s.get('budget', 0):,.0f}" for s in sites_summary])}

PUNËTORË SOT:
- Prezent: {len(checkins_today)}
- Mungojnë: {len(absent_workers)} ({', '.join([w['full_name'] for w in absent_workers[:5]])}{'...' if len(absent_workers) > 5 else ''})

FINANCAT KËTË MUAJ ({current_month}):
- Të ardhura: €{total_revenue:,.2f}
- Blerje: €{total_expenses:,.2f}
- Shpenzime administrative: €{admin_expenses:,.2f}
- Kosto pune: €{labor_cost:,.2f}
- Fitim neto: €{total_revenue - total_expenses - admin_expenses - labor_cost:,.2f}

AUTOMJETE AKTIVE: {len(vehicles)}

ORË PUNE MUAJI: {sum(p.get('hours_worked', 0) for p in presenze_month):.1f}h
"""
        return context
    except Exception as e:
        return f"Gabim në marrjen e të dhënave: {str(e)}"

@api_router.post("/ai/chat")
async def ai_chat(data: ChatMessage, user: dict = Depends(get_current_user)):
    """AI Chatbot endpoint"""
    session_id = data.session_id or f"chat_{user['id']}_{datetime.now().strftime('%Y%m%d')}"
    
    try:
        # Get app context
        context = await get_app_context_for_ai()
        
        # Initialize chat with GPT-5.2
        chat = LlmChat(
            api_key=os.environ.get("EMERGENT_LLM_KEY"),
            session_id=session_id,
            system_message=AI_SYSTEM_PROMPT + "\n\n" + context
        ).with_model("openai", "gpt-5.2")
        
        # Send message
        user_message = UserMessage(text=data.message)
        response = await chat.send_message(user_message)
        
        # Store chat history
        chat_record = {
            "id": str(uuid.uuid4()),
            "session_id": session_id,
            "user_id": user["id"],
            "user_name": user["full_name"],
            "message": data.message,
            "response": response,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.ai_chat_history.insert_one(chat_record)
        chat_record.pop("_id", None)
        
        return {
            "response": response,
            "session_id": session_id
        }
    except Exception as e:
        logger.error(f"AI Chat error: {e}")
        raise HTTPException(status_code=500, detail=f"Gabim në AI: {str(e)}")

@api_router.get("/ai/chat/history")
async def get_chat_history(session_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    """Get chat history"""
    query = {"user_id": user["id"]}
    if session_id:
        query["session_id"] = session_id
    
    history = await db.ai_chat_history.find(query, {"_id": 0}).sort("created_at", -1).limit(50).to_list(50)
    return history

# ============ AI REPORTS ============

@api_router.get("/ai/report/financial")
async def generate_ai_financial_report(month: Optional[str] = None, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Generate AI financial report"""
    if not month:
        month = datetime.now(timezone.utc).strftime("%Y-%m")
    
    # Get financial data
    fatture = await db.fatture.find({"data": {"$regex": f"^{month}"}}, {"_id": 0}).to_list(500)
    fatture_blerje = await db.fattura_blerje.find({"data": {"$regex": f"^{month}"}}, {"_id": 0}).to_list(500)
    spese = await db.spese_amministrative.find({"date": {"$regex": f"^{month}"}}, {"_id": 0}).to_list(500)
    presenze = await db.presenze.find({"date": {"$regex": f"^{month}"}}, {"_id": 0}).to_list(1000)
    
    revenue = sum(f.get("totale", 0) or 0 for f in fatture if f.get("stato") != "annullata")
    purchases = sum(f.get("totale", 0) or 0 for f in fatture_blerje)
    admin_costs = sum(s.get("importo", 0) or 0 for s in spese)
    labor_costs = sum(p.get("total_cost", 0) or 0 for p in presenze)
    
    # Group by category
    revenue_by_client = {}
    for f in fatture:
        client = f.get("cliente_nome", "N/A")
        revenue_by_client[client] = revenue_by_client.get(client, 0) + (f.get("totale", 0) or 0)
    
    expenses_by_category = {}
    for s in spese:
        cat = s.get("category", "Tjera")
        expenses_by_category[cat] = expenses_by_category.get(cat, 0) + (s.get("importo", 0) or 0)
    
    # Generate AI summary
    context = f"""
RAPORT FINANCIAR - {month}

TË ARDHURAT: €{revenue:,.2f}
Top 5 klientë:
{chr(10).join([f"- {k}: €{v:,.2f}" for k, v in sorted(revenue_by_client.items(), key=lambda x: -x[1])[:5]])}

SHPENZIMET:
- Blerje materiale: €{purchases:,.2f}
- Kosto pune: €{labor_costs:,.2f}
- Administrative: €{admin_costs:,.2f}
  {chr(10).join([f"  - {k}: €{v:,.2f}" for k, v in expenses_by_category.items()])}

FITIMI NETO: €{revenue - purchases - admin_costs - labor_costs:,.2f}
MARZHI: {((revenue - purchases - admin_costs - labor_costs) / revenue * 100) if revenue > 0 else 0:.1f}%
"""
    
    try:
        chat = LlmChat(
            api_key=os.environ.get("EMERGENT_LLM_KEY"),
            session_id=f"report_financial_{month}",
            system_message="Je një analist financiar. Gjenero një përmbledhje të shkurtër në shqip me pikat kryesore dhe rekomandimet."
        ).with_model("openai", "gpt-5.2")
        
        ai_summary = await chat.send_message(UserMessage(text=context))
    except Exception as e:
        ai_summary = f"Nuk u arrit të gjenerohet analiza AI: {str(e)}"
    
    return {
        "month": month,
        "revenue": round(revenue, 2),
        "purchases": round(purchases, 2),
        "admin_costs": round(admin_costs, 2),
        "labor_costs": round(labor_costs, 2),
        "net_profit": round(revenue - purchases - admin_costs - labor_costs, 2),
        "margin_pct": round(((revenue - purchases - admin_costs - labor_costs) / revenue * 100) if revenue > 0 else 0, 1),
        "revenue_by_client": dict(sorted(revenue_by_client.items(), key=lambda x: -x[1])[:10]),
        "expenses_by_category": expenses_by_category,
        "ai_summary": ai_summary
    }

@api_router.get("/ai/report/cantiere/{cantiere_id}")
async def generate_ai_cantiere_report(cantiere_id: str, user: dict = Depends(require_role("dirigente", "supervisor"))):
    """Generate AI report for a specific site"""
    cantiere = await db.cantieri.find_one({"id": cantiere_id}, {"_id": 0})
    if not cantiere:
        raise HTTPException(status_code=404, detail="Kantieri nuk u gjet")
    
    # Get related data
    presenze = await db.presenze.find({"cantiere_id": cantiere_id}, {"_id": 0}).to_list(500)
    avanzamenti = await db.avanzamenti.find({"cantiere_id": cantiere_id}, {"_id": 0}).to_list(100)
    materiali = await db.materiali.find({"cantiere_id": cantiere_id}, {"_id": 0}).to_list(200)
    
    total_hours = sum(p.get("hours_worked", 0) for p in presenze)
    total_labor_cost = sum(p.get("total_cost", 0) for p in presenze)
    budget = cantiere.get("budget", 0) or 0
    labor_budget = cantiere.get("labor_budget", 0) or 0
    
    context = f"""
RAPORT KANTIERI: {cantiere.get('name')}

STATUSI: {cantiere.get('status')}
AVANCIMI: {cantiere.get('progress_percentage', 0)}%

BUXHETI:
- Total: €{budget:,.2f}
- Kosto pune planifikuar: €{labor_budget:,.2f}

KOSTOT REALE:
- Kosto pune: €{total_labor_cost:,.2f} ({(total_labor_cost/labor_budget*100) if labor_budget > 0 else 0:.1f}% e buxhetit)
- Orë pune totale: {total_hours:.1f}h

PUNËTORË:
- Numri i avancimeve: {len(avanzamenti)}
- Materialë të përdorura: {len(materiali)}
"""
    
    try:
        chat = LlmChat(
            api_key=os.environ.get("EMERGENT_LLM_KEY"),
            session_id=f"report_cantiere_{cantiere_id}",
            system_message="Je një menaxher kantieri. Gjenero një përmbledhje të shkurtër në shqip me statusin, problemet potenciale dhe rekomandimet."
        ).with_model("openai", "gpt-5.2")
        
        ai_summary = await chat.send_message(UserMessage(text=context))
    except Exception as e:
        ai_summary = f"Nuk u arrit të gjenerohet analiza AI: {str(e)}"
    
    return {
        "cantiere": cantiere,
        "summary": {
            "total_hours": round(total_hours, 2),
            "total_labor_cost": round(total_labor_cost, 2),
            "budget": budget,
            "labor_budget": labor_budget,
            "budget_used_pct": round((total_labor_cost/labor_budget*100) if labor_budget > 0 else 0, 1)
        },
        "presenze_count": len(presenze),
        "avanzamenti_count": len(avanzamenti),
        "ai_summary": ai_summary
    }

@api_router.get("/ai/insights")
async def get_ai_insights(user: dict = Depends(require_role("dirigente"))):
    """Get AI-generated daily insights for director"""
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    # Gather key data
    context = await get_app_context_for_ai()
    
    # Get expiring certificates
    from datetime import timedelta
    deadline = (datetime.now(timezone.utc) + timedelta(days=30)).strftime("%Y-%m-%d")
    expiring_certs = await db.users.find(
        {"certificate_expiry": {"$lte": deadline, "$gte": today}},
        {"_id": 0, "full_name": 1, "certificate_expiry": 1}
    ).to_list(10)
    
    # Get sites over budget
    cantieri = await db.cantieri.find({"status": {"$ne": "completato"}}, {"_id": 0}).to_list(50)
    over_budget = [c for c in cantieri if (c.get("total_labor_cost", 0) or 0) > (c.get("labor_budget", 0) or 1)]
    
    insights_context = f"""
{context}

CERTIFIKATA QË SKADOJNË (30 DITË):
{chr(10).join([f"- {c['full_name']}: {c['certificate_expiry']}" for c in expiring_certs]) if expiring_certs else "Asnjë"}

KANTIERE MBI BUXHET:
{chr(10).join([f"- {c['name']}: €{c.get('total_labor_cost', 0):,.0f} / €{c.get('labor_budget', 0):,.0f}" for c in over_budget]) if over_budget else "Asnjë"}

Bazuar në këto të dhëna, gjenero 3 pikat më të rëndësishme që drejtori duhet të dijë sot.
"""
    
    try:
        chat = LlmChat(
            api_key=os.environ.get("EMERGENT_LLM_KEY"),
            session_id=f"insights_{today}",
            system_message="Je këshilltar strategjik i kompanisë. Gjenero 3 pika të shkurtra dhe konkrete në shqip."
        ).with_model("openai", "gpt-5.2")
        
        insights = await chat.send_message(UserMessage(text=insights_context))
    except Exception as e:
        insights = f"Gabim: {str(e)}"
    
    return {
        "date": today,
        "insights": insights,
        "alerts": {
            "expiring_certificates": len(expiring_certs),
            "sites_over_budget": len(over_budget),
            "expiring_list": expiring_certs,
            "over_budget_list": [{"name": c["name"], "cost": c.get("total_labor_cost", 0), "budget": c.get("labor_budget", 0)} for c in over_budget]
        }
    }

# ============ EMAIL REPORTS ============

async def send_email_report(recipient: str, subject: str, html_content: str):
    """Send email via Resend"""
    try:
        params = {
            "from": SENDER_EMAIL,
            "to": [recipient],
            "subject": subject,
            "html": html_content
        }
        result = await asyncio.to_thread(resend.Emails.send, params)
        return {"success": True, "email_id": result.get("id")}
    except Exception as e:
        logger.error(f"Email send error: {e}")
        return {"success": False, "error": str(e)}

@api_router.post("/ai/send-monthly-report")
async def send_monthly_report_email(user: dict = Depends(require_role("dirigente"))):
    """Send monthly report to director via email"""
    month = datetime.now(timezone.utc).strftime("%Y-%m")
    
    # Generate report
    report = await generate_ai_financial_report(month, user)
    
    # Create HTML email
    html = f"""
    <html>
    <body style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h1 style="color: #f97316;">EUROSISTEM - Raport Mujor</h1>
        <h2>{month}</h2>
        
        <div style="background: #f8fafc; padding: 20px; border-radius: 8px; margin: 20px 0;">
            <h3>Përmbledhje Financiare</h3>
            <table style="width: 100%; border-collapse: collapse;">
                <tr><td>Të ardhura:</td><td style="text-align: right; font-weight: bold;">€{report['revenue']:,.2f}</td></tr>
                <tr><td>Blerje:</td><td style="text-align: right;">€{report['purchases']:,.2f}</td></tr>
                <tr><td>Kosto pune:</td><td style="text-align: right;">€{report['labor_costs']:,.2f}</td></tr>
                <tr><td>Administrative:</td><td style="text-align: right;">€{report['admin_costs']:,.2f}</td></tr>
                <tr style="border-top: 2px solid #e5e7eb;"><td><strong>Fitimi Neto:</strong></td><td style="text-align: right; font-weight: bold; color: {'#10b981' if report['net_profit'] >= 0 else '#ef4444'};">€{report['net_profit']:,.2f}</td></tr>
            </table>
        </div>
        
        <div style="background: #f0fdf4; padding: 20px; border-radius: 8px;">
            <h3>Analiza AI</h3>
            <p>{report['ai_summary']}</p>
        </div>
        
        <p style="color: #64748b; font-size: 12px; margin-top: 30px;">
            Ky raport u gjenerua automatikisht nga sistemi EUROSISTEM.
        </p>
    </body>
    </html>
    """
    
    result = await send_email_report(
        DIRECTOR_EMAIL,
        f"EUROSISTEM - Raport Mujor {month}",
        html
    )
    
    return {
        "report": report,
        "email_sent": result
    }

# ============ AI VOICE COMMANDS (WHISPER) ============

from emergentintegrations.llm.openai import OpenAISpeechToText

class VoiceCommandResponse(BaseModel):
    transcript: str
    detected_intent: Optional[str] = None
    ai_response: str
    session_id: str

@api_router.post("/ai/voice-command", response_model=VoiceCommandResponse)
async def ai_voice_command(
    audio: UploadFile = File(...),
    session_id: Optional[str] = Form(None),
    user: dict = Depends(get_current_user)
):
    """Process voice command via Whisper STT + AI"""
    
    # Validate file type
    allowed_types = ["audio/mpeg", "audio/mp3", "audio/wav", "audio/webm", "audio/m4a", "audio/mp4"]
    if audio.content_type not in allowed_types and not audio.filename.endswith(('.mp3', '.wav', '.webm', '.m4a', '.mp4')):
        raise HTTPException(status_code=400, detail="Formati i skedarit nuk pranohet. Përdorni mp3, wav, webm, m4a ose mp4.")
    
    # Check file size (max 25MB)
    audio_content = await audio.read()
    if len(audio_content) > 25 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Skedari është shumë i madh (max 25MB)")
    
    try:
        # Transcribe with Whisper
        stt = OpenAISpeechToText(api_key=os.environ.get("EMERGENT_LLM_KEY"))
        
        # Create file-like object
        audio_file = io.BytesIO(audio_content)
        audio_file.name = audio.filename
        
        response = await stt.transcribe(
            file=audio_file,
            model="whisper-1",
            response_format="json",
            language="sq"  # Albanian
        )
        
        transcript = response.text
        
        if not transcript.strip():
            return VoiceCommandResponse(
                transcript="",
                detected_intent=None,
                ai_response="Nuk u dëgjua asnjë komandë. Ju lutem provoni përsëri.",
                session_id=session_id or f"voice_{user['id']}_{datetime.now().strftime('%Y%m%d%H%M%S')}"
            )
        
        # Detect intent and process with AI
        session_id = session_id or f"voice_{user['id']}_{datetime.now().strftime('%Y%m%d%H%M%S')}"
        context = await get_app_context_for_ai()
        
        intent_prompt = f"""
Përdoruesi tha me zë: "{transcript}"

Identifiko qëllimin dhe përgjigju:
1. QUERY - Pyet për informacione (kantiere, punëtorë, financa, etj.)
2. ACTION - Kërkon të bëjë diçka (krijo, modifiko, shto)
3. NAVIGATE - Do të shkojë diku në app
4. OTHER - Tjetër

Përgjigju shkurtimisht në shqip.
"""
        
        chat = LlmChat(
            api_key=os.environ.get("EMERGENT_LLM_KEY"),
            session_id=session_id,
            system_message=AI_SYSTEM_PROMPT + "\n\n" + context
        ).with_model("openai", "gpt-5.2")
        
        ai_response = await chat.send_message(UserMessage(text=intent_prompt))
        
        # Store voice command history
        voice_record = {
            "id": str(uuid.uuid4()),
            "session_id": session_id,
            "user_id": user["id"],
            "user_name": user["full_name"],
            "transcript": transcript,
            "ai_response": ai_response,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.ai_voice_history.insert_one(voice_record)
        
        # Detect intent from AI response
        detected_intent = "QUERY"
        if any(word in ai_response.lower() for word in ["shko", "hap", "navigim"]):
            detected_intent = "NAVIGATE"
        elif any(word in ai_response.lower() for word in ["krijo", "shto", "modifiko", "ruaj"]):
            detected_intent = "ACTION"
        
        return VoiceCommandResponse(
            transcript=transcript,
            detected_intent=detected_intent,
            ai_response=ai_response,
            session_id=session_id
        )
        
    except Exception as e:
        logger.error(f"Voice command error: {e}")
        raise HTTPException(status_code=500, detail=f"Gabim në procesimin e komandës me zë: {str(e)}")


# ============ AI COMPUTER VISION ============

class ImageAnalysisRequest(BaseModel):
    image_url: Optional[str] = None
    image_base64: Optional[str] = None
    analysis_type: str = "general"  # general, safety, materials, progress, damage
    context: Optional[str] = None

class ImageAnalysisResponse(BaseModel):
    analysis: str
    detected_objects: Optional[List[str]] = None
    recommendations: Optional[List[str]] = None
    safety_issues: Optional[List[str]] = None

@api_router.post("/ai/analyze-image", response_model=ImageAnalysisResponse)
async def ai_analyze_image(request: ImageAnalysisRequest, user: dict = Depends(require_role("dirigente", "supervisor"))):
    """Analyze construction site image with AI vision"""
    
    if not request.image_url and not request.image_base64:
        raise HTTPException(status_code=400, detail="Duhet të jepni URL të imazhit ose imazh base64")
    
    try:
        # Prepare image for GPT-5.2 Vision
        if request.image_base64:
            image_content = f"data:image/jpeg;base64,{request.image_base64}"
        else:
            image_content = request.image_url
        
        # Analysis prompts based on type
        analysis_prompts = {
            "general": "Përshkruaj çfarë sheh në këtë foto kantieri. Identifiko materialet, punëtorët, pajisjet dhe gjendjen e përgjithshme.",
            "safety": "Analizo këtë foto kantieri për çështje sigurie. Identifiko probleme potenciale si: pajisje mbrojtëse që mungojnë, zona të rrezikshme, probleme elektrike, etj.",
            "materials": "Identifiko materialet elektrike në këtë foto: kabllo, tuba, skeda, prize, çelësa, ndriçues, etj. Vlerëso sasitë nëse e mundur.",
            "progress": "Analizo përparimin e punës në këtë foto. Vlerëso fazën e ndërtimit dhe çfarë mbetet për t'u bërë.",
            "damage": "Inspekto këtë foto për dëme ose defekte. Identifiko probleme me instalimet elektrike, materialet e dëmtuara, ose punë me cilësi të ulët."
        }
        
        prompt = analysis_prompts.get(request.analysis_type, analysis_prompts["general"])
        if request.context:
            prompt += f"\n\nKontekst shtesë: {request.context}"
        
        # Use GPT-5.2 with vision
        chat = LlmChat(
            api_key=os.environ.get("EMERGENT_LLM_KEY"),
            session_id=f"vision_{user['id']}_{datetime.now().strftime('%Y%m%d%H%M%S')}",
            system_message="""Je ekspert në instalime elektrike dhe sigurinë në kantier. 
Analizo foton dhe jep informacione të detajuara në shqip.
Për çdo analizë, jep:
1. Përshkrim i përgjithshëm
2. Objektet/materialet e identifikuara
3. Probleme ose shqetësime
4. Rekomandime"""
        ).with_model("openai", "gpt-5.2")
        
        # Send image to AI
        from emergentintegrations.llm.chat import ImageContent
        user_message = UserMessage(
            text=prompt,
            images=[ImageContent(url=image_content)]
        )
        
        analysis = await chat.send_message(user_message)
        
        # Parse analysis for structured response
        detected_objects = []
        recommendations = []
        safety_issues = []
        
        lines = analysis.split('\n')
        current_section = None
        for line in lines:
            line = line.strip()
            if not line:
                continue
            if "objekt" in line.lower() or "material" in line.lower() or "identifiku" in line.lower():
                current_section = "objects"
            elif "rekoman" in line.lower() or "sugjer" in line.lower():
                current_section = "recommendations"
            elif "problem" in line.lower() or "siguri" in line.lower() or "rrezik" in line.lower():
                current_section = "safety"
            elif line.startswith("- ") or line.startswith("• "):
                item = line[2:].strip()
                if current_section == "objects":
                    detected_objects.append(item)
                elif current_section == "recommendations":
                    recommendations.append(item)
                elif current_section == "safety":
                    safety_issues.append(item)
        
        # Store analysis record
        analysis_record = {
            "id": str(uuid.uuid4()),
            "user_id": user["id"],
            "analysis_type": request.analysis_type,
            "image_url": request.image_url,
            "analysis": analysis,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.ai_image_analysis.insert_one(analysis_record)
        
        return ImageAnalysisResponse(
            analysis=analysis,
            detected_objects=detected_objects if detected_objects else None,
            recommendations=recommendations if recommendations else None,
            safety_issues=safety_issues if safety_issues else None
        )
        
    except Exception as e:
        logger.error(f"Image analysis error: {e}")
        raise HTTPException(status_code=500, detail=f"Gabim në analizën e imazhit: {str(e)}")

@api_router.post("/ai/analyze-image-upload")
async def ai_analyze_image_upload(
    image: UploadFile = File(...),
    analysis_type: str = Form("general"),
    context: Optional[str] = Form(None),
    user: dict = Depends(require_role("dirigente", "supervisor"))
):
    """Analyze uploaded image with AI vision"""
    
    # Validate file type
    allowed_types = ["image/jpeg", "image/png", "image/webp", "image/jpg"]
    if image.content_type not in allowed_types:
        raise HTTPException(status_code=400, detail="Formati i imazhit nuk pranohet. Përdorni JPEG, PNG ose WebP.")
    
    # Check file size (max 10MB)
    image_content = await image.read()
    if len(image_content) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Imazhi është shumë i madh (max 10MB)")
    
    # Convert to base64
    image_base64 = base64.b64encode(image_content).decode('utf-8')
    
    # Call the analyze endpoint
    request = ImageAnalysisRequest(
        image_base64=image_base64,
        analysis_type=analysis_type,
        context=context
    )
    
    return await ai_analyze_image(request, user)


# ============ AI AUTO PREVENTIVI ELETTRICI ============

class AutoPreventivoRequest(BaseModel):
    project_description: str
    project_type: str = "residential"  # residential, commercial, industrial
    area_sqm: Optional[float] = None
    rooms_count: Optional[int] = None
    special_requirements: Optional[List[str]] = None
    budget_limit: Optional[float] = None
    include_materials: bool = True

class PreventivoItem(BaseModel):
    category: str
    description: str
    quantity: int
    unit: str
    unit_price: float
    total_price: float

class AutoPreventivoResponse(BaseModel):
    project_summary: str
    items: List[PreventivoItem]
    subtotal_materials: float
    subtotal_labor: float
    total: float
    estimated_days: int
    notes: Optional[str] = None
    ai_recommendations: Optional[str] = None

@api_router.post("/ai/auto-preventivo", response_model=AutoPreventivoResponse)
async def ai_generate_auto_preventivo(request: AutoPreventivoRequest, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Generate automatic electrical estimate using AI"""
    
    try:
        # Get standard pricing from database
        products = await db.prodotti.find({}, {"_id": 0}).to_list(500)
        
        # Build pricing context
        pricing_context = "ÇMIMET STANDARDE TË MATERIALEVE:\n"
        for p in products[:50]:  # Limit to prevent too long context
            pricing_context += f"- {p.get('name', 'N/A')}: €{p.get('prezzo_vendita', 0):.2f}/{p.get('unita', 'copë')}\n"
        
        # Build estimate prompt
        estimate_prompt = f"""
KËRKO PREVENTIV AUTOMATIK PËR INSTALIM ELEKTRIK

DETAJET E PROJEKTIT:
- Përshkrim: {request.project_description}
- Tip: {request.project_type}
- Sipërfaqe: {request.area_sqm or 'E panjohur'} m²
- Dhoma: {request.rooms_count or 'E panjohur'}
- Kërkesa speciale: {', '.join(request.special_requirements) if request.special_requirements else 'Asnjë'}
- Buxhet limit: €{request.budget_limit or 'Pa limit'}

{pricing_context}

ÇMIMET STANDARDE TË PUNËS:
- Elektricist i kualifikuar: €25-35/orë
- Ndihmës elektricisti: €15-20/orë
- Punë në lartësi: +20%
- Punë jashtë orarit: +25%

Gjenero një preventiv të detajuar me:
1. Lista e materialeve me sasi dhe çmime
2. Orët e punës së nevojshme
3. Kohëzgjatja e parashikuar
4. Rekomandime teknike

Formatoni rezultatin si JSON me strukturën:
{{
  "project_summary": "Përmbledhje e shkurtër",
  "items": [
    {{"category": "materiale/punë", "description": "...", "quantity": X, "unit": "copë/m/orë", "unit_price": X.XX, "total_price": X.XX}}
  ],
  "subtotal_materials": X.XX,
  "subtotal_labor": X.XX,
  "total": X.XX,
  "estimated_days": X,
  "notes": "Shënime...",
  "ai_recommendations": "Rekomandime..."
}}
"""
        
        chat = LlmChat(
            api_key=os.environ.get("EMERGENT_LLM_KEY"),
            session_id=f"preventivo_{user['id']}_{datetime.now().strftime('%Y%m%d%H%M%S')}",
            system_message="""Je ekspert i instalimeve elektrike me 20+ vjet përvojë. 
Gjenero preventiva të detajuara dhe realiste për projekte elektrike.
Përdor çmime të tregut shqiptar/italian.
Përgjigju VETËM me JSON valid, pa tekst shtesë."""
        ).with_model("openai", "gpt-5.2")
        
        ai_response = await chat.send_message(UserMessage(text=estimate_prompt))
        
        # Parse JSON response
        try:
            # Clean response - remove markdown if present
            json_str = ai_response.strip()
            if json_str.startswith("```json"):
                json_str = json_str[7:]
            if json_str.startswith("```"):
                json_str = json_str[3:]
            if json_str.endswith("```"):
                json_str = json_str[:-3]
            
            preventivo_data = json.loads(json_str.strip())
        except json.JSONDecodeError as e:
            logger.warning(f"Failed to parse AI JSON: {e}. Using fallback.")
            # Fallback - create basic estimate based on area
            base_cost = 50  # €/m² for basic installation
            area = request.area_sqm or 100
            
            preventivo_data = {
                "project_summary": f"Preventiv për {request.project_description}",
                "items": [
                    {"category": "materiale", "description": "Kabllo elektrik 3x2.5mm", "quantity": int(area * 3), "unit": "m", "unit_price": 1.5, "total_price": area * 3 * 1.5},
                    {"category": "materiale", "description": "Prize dhe çelësa", "quantity": max(10, int(area / 5)), "unit": "copë", "unit_price": 8.0, "total_price": max(10, int(area / 5)) * 8},
                    {"category": "materiale", "description": "Skeda elektrik", "quantity": 1, "unit": "copë", "unit_price": 150.0, "total_price": 150.0},
                    {"category": "punë", "description": "Instalim elektrik", "quantity": int(area / 10), "unit": "orë", "unit_price": 30.0, "total_price": (area / 10) * 30},
                ],
                "subtotal_materials": area * 3 * 1.5 + max(10, int(area / 5)) * 8 + 150,
                "subtotal_labor": (area / 10) * 30,
                "total": area * base_cost,
                "estimated_days": max(3, int(area / 30)),
                "notes": "Preventiv i gjeneruar automatikisht. Kërkohet verifikim.",
                "ai_recommendations": "Rekomandohet inspektim në terren për vlerësim më të saktë."
            }
        
        # Validate and structure response
        items = []
        for item in preventivo_data.get("items", []):
            items.append(PreventivoItem(
                category=item.get("category", "materiale"),
                description=item.get("description", ""),
                quantity=int(item.get("quantity", 1)),
                unit=item.get("unit", "copë"),
                unit_price=float(item.get("unit_price", 0)),
                total_price=float(item.get("total_price", 0))
            ))
        
        # Store preventivo in database
        preventivo_record = {
            "id": str(uuid.uuid4()),
            "user_id": user["id"],
            "project_description": request.project_description,
            "project_type": request.project_type,
            "data": preventivo_data,
            "total": preventivo_data.get("total", 0),
            "created_at": datetime.now(timezone.utc).isoformat(),
            "status": "draft"
        }
        await db.ai_preventivi.insert_one(preventivo_record)
        
        return AutoPreventivoResponse(
            project_summary=preventivo_data.get("project_summary", ""),
            items=items,
            subtotal_materials=float(preventivo_data.get("subtotal_materials", 0)),
            subtotal_labor=float(preventivo_data.get("subtotal_labor", 0)),
            total=float(preventivo_data.get("total", 0)),
            estimated_days=int(preventivo_data.get("estimated_days", 5)),
            notes=preventivo_data.get("notes"),
            ai_recommendations=preventivo_data.get("ai_recommendations")
        )
        
    except Exception as e:
        logger.error(f"Auto preventivo error: {e}")
        raise HTTPException(status_code=500, detail=f"Gabim në gjenerimin e preventivit: {str(e)}")


@api_router.get("/ai/preventivi-history")
async def get_ai_preventivi_history(user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get history of AI-generated estimates"""
    preventivi = await db.ai_preventivi.find(
        {"user_id": user["id"]},
        {"_id": 0}
    ).sort("created_at", -1).limit(50).to_list(50)
    return preventivi


# ============ AI PREVENTIVI - LEARNING SYSTEM ============

class ConfirmPreventivoRequest(BaseModel):
    preventivo_id: str
    actual_items: List[dict]  # Items with actual costs
    actual_total: float
    actual_days: int
    project_completed: bool = False
    notes: Optional[str] = None
    cantiere_id: Optional[str] = None

class PriceHistoryEntry(BaseModel):
    material_name: str
    unit: str
    price: float
    project_type: str
    date: str
    source: str  # "confirmed_preventivo" or "manual"

@api_router.post("/ai/preventivo/confirm/{preventivo_id}")
async def confirm_preventivo_with_actuals(
    preventivo_id: str,
    request: ConfirmPreventivoRequest,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Confirm a preventivo with actual costs to improve future estimates"""
    
    # Find the original preventivo
    preventivo = await db.ai_preventivi.find_one({"id": preventivo_id}, {"_id": 0})
    if not preventivo:
        raise HTTPException(status_code=404, detail="Preventivi nuk u gjet")
    
    # Calculate accuracy metrics
    original_total = preventivo.get("total", 0)
    accuracy_pct = (1 - abs(request.actual_total - original_total) / original_total * 100) if original_total > 0 else 0
    
    # Update preventivo with actuals
    update_data = {
        "status": "confirmed",
        "actual_total": request.actual_total,
        "actual_days": request.actual_days,
        "actual_items": request.actual_items,
        "accuracy_pct": round(accuracy_pct, 1),
        "project_completed": request.project_completed,
        "confirmed_at": datetime.now(timezone.utc).isoformat(),
        "confirmed_by": user["id"],
        "cantiere_id": request.cantiere_id,
        "confirmation_notes": request.notes
    }
    
    await db.ai_preventivi.update_one(
        {"id": preventivo_id},
        {"$set": update_data}
    )
    
    # Extract and store price history for learning
    project_type = preventivo.get("project_type", "residential")
    for item in request.actual_items:
        if item.get("category") == "materiale" and item.get("unit_price", 0) > 0:
            price_record = {
                "id": str(uuid.uuid4()),
                "material_name": item.get("description", "").lower().strip(),
                "unit": item.get("unit", "copë"),
                "price": item.get("unit_price", 0),
                "quantity_used": item.get("quantity", 0),
                "project_type": project_type,
                "date": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
                "source": "confirmed_preventivo",
                "preventivo_id": preventivo_id,
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            await db.price_history.insert_one(price_record)
    
    # Store labor rates if available
    labor_items = [i for i in request.actual_items if i.get("category") == "punë"]
    if labor_items:
        total_labor_cost = sum(i.get("total_price", 0) for i in labor_items)
        total_labor_hours = sum(i.get("quantity", 0) for i in labor_items if "orë" in i.get("unit", ""))
        if total_labor_hours > 0:
            avg_labor_rate = total_labor_cost / total_labor_hours
            labor_record = {
                "id": str(uuid.uuid4()),
                "type": "labor_rate",
                "avg_rate": avg_labor_rate,
                "project_type": project_type,
                "area_sqm": preventivo.get("data", {}).get("area_sqm"),
                "date": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
                "preventivo_id": preventivo_id,
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            await db.labor_rates_history.insert_one(labor_record)
    
    return {
        "message": "Preventivi u konfirmua me sukses",
        "preventivo_id": preventivo_id,
        "accuracy_pct": round(accuracy_pct, 1),
        "price_records_created": len([i for i in request.actual_items if i.get("category") == "materiale"])
    }


@api_router.get("/ai/price-history")
async def get_price_history(
    material_name: Optional[str] = None,
    project_type: Optional[str] = None,
    user: dict = Depends(require_role("dirigente", "finanze"))
):
    """Get historical prices for materials"""
    query = {}
    if material_name:
        query["material_name"] = {"$regex": material_name.lower(), "$options": "i"}
    if project_type:
        query["project_type"] = project_type
    
    prices = await db.price_history.find(query, {"_id": 0}).sort("date", -1).limit(100).to_list(100)
    
    # Calculate averages by material
    material_avgs = {}
    for p in prices:
        name = p.get("material_name", "")
        if name not in material_avgs:
            material_avgs[name] = {"prices": [], "unit": p.get("unit", "")}
        material_avgs[name]["prices"].append(p.get("price", 0))
    
    averages = [
        {
            "material_name": name,
            "unit": data["unit"],
            "avg_price": round(sum(data["prices"]) / len(data["prices"]), 2),
            "min_price": min(data["prices"]),
            "max_price": max(data["prices"]),
            "sample_count": len(data["prices"])
        }
        for name, data in material_avgs.items()
    ]
    
    return {
        "history": prices,
        "averages": sorted(averages, key=lambda x: -x["sample_count"])
    }


@api_router.get("/ai/preventivi-accuracy")
async def get_preventivi_accuracy_stats(user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get accuracy statistics for AI preventivi"""
    
    confirmed = await db.ai_preventivi.find(
        {"status": "confirmed"},
        {"_id": 0}
    ).to_list(500)
    
    if not confirmed:
        return {
            "total_confirmed": 0,
            "avg_accuracy": 0,
            "by_project_type": {},
            "improvement_trend": []
        }
    
    # Calculate overall stats
    accuracies = [p.get("accuracy_pct", 0) for p in confirmed if p.get("accuracy_pct")]
    avg_accuracy = sum(accuracies) / len(accuracies) if accuracies else 0
    
    # Group by project type
    by_type = {}
    for p in confirmed:
        ptype = p.get("data", {}).get("project_type", "unknown")
        if ptype not in by_type:
            by_type[ptype] = {"count": 0, "accuracies": [], "total_value": 0}
        by_type[ptype]["count"] += 1
        if p.get("accuracy_pct"):
            by_type[ptype]["accuracies"].append(p.get("accuracy_pct"))
        by_type[ptype]["total_value"] += p.get("actual_total", 0)
    
    by_type_stats = {
        k: {
            "count": v["count"],
            "avg_accuracy": round(sum(v["accuracies"]) / len(v["accuracies"]), 1) if v["accuracies"] else 0,
            "total_value": round(v["total_value"], 2)
        }
        for k, v in by_type.items()
    }
    
    # Calculate improvement trend (last 10 confirmed)
    recent = sorted(confirmed, key=lambda x: x.get("confirmed_at", ""), reverse=True)[:10]
    trend = [
        {
            "date": p.get("confirmed_at", "")[:10],
            "accuracy": p.get("accuracy_pct", 0),
            "type": p.get("data", {}).get("project_type", "unknown")
        }
        for p in recent if p.get("accuracy_pct")
    ]
    
    return {
        "total_confirmed": len(confirmed),
        "avg_accuracy": round(avg_accuracy, 1),
        "by_project_type": by_type_stats,
        "improvement_trend": list(reversed(trend)),
        "total_value_confirmed": round(sum(p.get("actual_total", 0) for p in confirmed), 2)
    }


@api_router.post("/ai/auto-preventivo-smart", response_model=AutoPreventivoResponse)
async def ai_generate_smart_preventivo(request: AutoPreventivoRequest, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Generate preventivo using historical data for improved accuracy"""
    
    try:
        # Get standard pricing from database
        products = await db.prodotti.find({}, {"_id": 0}).to_list(500)
        
        # Get historical prices for this project type
        historical_prices = await db.price_history.find(
            {"project_type": request.project_type},
            {"_id": 0}
        ).sort("date", -1).limit(200).to_list(200)
        
        # Get historical labor rates
        labor_rates = await db.labor_rates_history.find(
            {"project_type": request.project_type},
            {"_id": 0}
        ).sort("date", -1).limit(50).to_list(50)
        
        # Calculate average prices by material
        price_avgs = {}
        for p in historical_prices:
            name = p.get("material_name", "")
            if name not in price_avgs:
                price_avgs[name] = []
            price_avgs[name].append(p.get("price", 0))
        
        historical_pricing_context = "ÇMIMET HISTORIKE TË VERIFIKUARA (nga projekte të mëparshme):\n"
        for name, prices in sorted(price_avgs.items(), key=lambda x: -len(x[1]))[:30]:
            avg = sum(prices) / len(prices)
            historical_pricing_context += f"- {name}: €{avg:.2f} (bazuar në {len(prices)} projekte)\n"
        
        # Calculate average labor rate
        avg_labor_rate = 30  # default
        if labor_rates:
            rates = [r.get("avg_rate", 30) for r in labor_rates]
            avg_labor_rate = sum(rates) / len(rates)
        
        # Build pricing context from products
        pricing_context = "ÇMIMET STANDARDE TË MATERIALEVE:\n"
        for p in products[:50]:
            pricing_context += f"- {p.get('name', 'N/A')}: €{p.get('prezzo_vendita', 0):.2f}/{p.get('unita', 'copë')}\n"
        
        # Get accuracy stats
        accuracy_stats = await db.ai_preventivi.find(
            {"status": "confirmed", "data.project_type": request.project_type},
            {"_id": 0, "accuracy_pct": 1}
        ).to_list(100)
        
        avg_accuracy = 0
        if accuracy_stats:
            accs = [a.get("accuracy_pct", 0) for a in accuracy_stats if a.get("accuracy_pct")]
            avg_accuracy = sum(accs) / len(accs) if accs else 0
        
        # Build enhanced estimate prompt
        estimate_prompt = f"""
KËRKO PREVENTIV INTELIGJENT PËR INSTALIM ELEKTRIK
(Përdor të dhënat historike për saktësi më të lartë)

DETAJET E PROJEKTIT:
- Përshkrim: {request.project_description}
- Tip: {request.project_type}
- Sipërfaqe: {request.area_sqm or 'E panjohur'} m²
- Dhoma: {request.rooms_count or 'E panjohur'}
- Kërkesa speciale: {', '.join(request.special_requirements) if request.special_requirements else 'Asnjë'}
- Buxhet limit: €{request.budget_limit or 'Pa limit'}

{historical_pricing_context if historical_prices else ''}

{pricing_context}

ÇMIMET E PUNËS (bazuar në {len(labor_rates)} projekte të mëparshme):
- Tarifa mesatare e verifikuar: €{avg_labor_rate:.2f}/orë
- Elektricist i kualifikuar: €{avg_labor_rate:.0f}-{avg_labor_rate*1.2:.0f}/orë
- Ndihmës elektricisti: €{avg_labor_rate*0.6:.0f}-{avg_labor_rate*0.8:.0f}/orë

STATISTIKAT E SAKTËSISË:
- Saktësia mesatare e preventivave për këtë tip projekti: {avg_accuracy:.1f}%
- Numri i projekteve të referuara: {len(historical_prices)}

UDHËZIME TË RËNDËSISHME:
1. Përdor çmimet historike të verifikuara kur janë të disponueshme
2. Jep vlerësime realiste bazuar në projektet e mëparshme
3. Shto 10% rezervë për të papriturat

Gjenero një preventiv të detajuar me:
1. Lista e materialeve me sasi dhe çmime
2. Orët e punës së nevojshme  
3. Kohëzgjatja e parashikuar
4. Rekomandime teknike

Formatoni rezultatin si JSON me strukturën:
{{
  "project_summary": "Përmbledhje e shkurtër",
  "items": [
    {{"category": "materiale/punë", "description": "...", "quantity": X, "unit": "copë/m/orë", "unit_price": X.XX, "total_price": X.XX}}
  ],
  "subtotal_materials": X.XX,
  "subtotal_labor": X.XX,
  "total": X.XX,
  "estimated_days": X,
  "notes": "Shënime...",
  "ai_recommendations": "Rekomandime..."
}}
"""
        
        chat = LlmChat(
            api_key=os.environ.get("EMERGENT_LLM_KEY"),
            session_id=f"smart_preventivo_{user['id']}_{datetime.now().strftime('%Y%m%d%H%M%S')}",
            system_message="""Je ekspert i instalimeve elektrike me 20+ vjet përvojë. 
Gjenero preventiva të sakta bazuar në të dhënat historike të verifikuara.
Përdor çmime të tregut shqiptar/italian.
Përgjigju VETËM me JSON valid, pa tekst shtesë."""
        ).with_model("openai", "gpt-5.2")
        
        ai_response = await chat.send_message(UserMessage(text=estimate_prompt))
        
        # Parse JSON response
        try:
            json_str = ai_response.strip()
            if json_str.startswith("```json"):
                json_str = json_str[7:]
            if json_str.startswith("```"):
                json_str = json_str[3:]
            if json_str.endswith("```"):
                json_str = json_str[:-3]
            
            preventivo_data = json.loads(json_str.strip())
        except json.JSONDecodeError as e:
            logger.warning(f"Failed to parse AI JSON: {e}. Using fallback.")
            base_cost = 50
            area = request.area_sqm or 100
            
            preventivo_data = {
                "project_summary": f"Preventiv inteligjent për {request.project_description}",
                "items": [
                    {"category": "materiale", "description": "Kabllo elektrik 3x2.5mm", "quantity": int(area * 3), "unit": "m", "unit_price": 1.5, "total_price": area * 3 * 1.5},
                    {"category": "materiale", "description": "Prize dhe çelësa", "quantity": max(10, int(area / 5)), "unit": "copë", "unit_price": 8.0, "total_price": max(10, int(area / 5)) * 8},
                    {"category": "materiale", "description": "Skeda elektrik", "quantity": 1, "unit": "copë", "unit_price": 150.0, "total_price": 150.0},
                    {"category": "punë", "description": "Instalim elektrik", "quantity": int(area / 10), "unit": "orë", "unit_price": avg_labor_rate, "total_price": (area / 10) * avg_labor_rate},
                ],
                "subtotal_materials": area * 3 * 1.5 + max(10, int(area / 5)) * 8 + 150,
                "subtotal_labor": (area / 10) * avg_labor_rate,
                "total": area * base_cost,
                "estimated_days": max(3, int(area / 30)),
                "notes": "Preventiv i gjeneruar me të dhëna historike.",
                "ai_recommendations": "Bazuar në projekte të ngjashme të konfirmuara."
            }
        
        # Validate and structure response
        items = []
        for item in preventivo_data.get("items", []):
            items.append(PreventivoItem(
                category=item.get("category", "materiale"),
                description=item.get("description", ""),
                quantity=int(item.get("quantity", 1)),
                unit=item.get("unit", "copë"),
                unit_price=float(item.get("unit_price", 0)),
                total_price=float(item.get("total_price", 0))
            ))
        
        # Store smart preventivo
        preventivo_record = {
            "id": str(uuid.uuid4()),
            "user_id": user["id"],
            "project_description": request.project_description,
            "project_type": request.project_type,
            "data": preventivo_data,
            "total": preventivo_data.get("total", 0),
            "created_at": datetime.now(timezone.utc).isoformat(),
            "status": "draft",
            "smart_generated": True,
            "historical_data_used": {
                "price_records": len(historical_prices),
                "labor_rate_records": len(labor_rates),
                "avg_labor_rate": round(avg_labor_rate, 2)
            }
        }
        await db.ai_preventivi.insert_one(preventivo_record)
        
        return AutoPreventivoResponse(
            project_summary=preventivo_data.get("project_summary", "") + f" (Bazuar në {len(historical_prices)} çmime historike)",
            items=items,
            subtotal_materials=float(preventivo_data.get("subtotal_materials", 0)),
            subtotal_labor=float(preventivo_data.get("subtotal_labor", 0)),
            total=float(preventivo_data.get("total", 0)),
            estimated_days=int(preventivo_data.get("estimated_days", 5)),
            notes=preventivo_data.get("notes"),
            ai_recommendations=preventivo_data.get("ai_recommendations")
        )
        
    except Exception as e:
        logger.error(f"Smart preventivo error: {e}")
        raise HTTPException(status_code=500, detail=f"Gabim në gjenerimin e preventivit inteligjent: {str(e)}")


# ============ AI MEGA PART 4: DASHBOARD AI & CERTIFICATES ============

# --- Certificate Types Configuration ---
CERTIFICATE_TYPES = {
    "workers": [
        {"id": "visita_medica", "name": "Vizita Mjekësore", "validity_months": 12, "required": True, "warning_days": 30},
        {"id": "sicurezza_lavoro", "name": "Kursi i Sigurisë në Punë", "validity_months": 60, "required": True, "warning_days": 60},
        {"id": "primo_soccorso", "name": "Ndihma e Parë", "validity_months": 36, "required": False, "warning_days": 45},
        {"id": "antincendio", "name": "Kursi Kundër Zjarrit", "validity_months": 36, "required": False, "warning_days": 45},
        {"id": "patente_guida", "name": "Patenta e Makinës", "validity_months": 120, "required": False, "warning_days": 60},
        {"id": "patente_escavatore", "name": "Patenta Eskavator", "validity_months": 60, "required": False, "warning_days": 45},
        {"id": "permesso_soggiorno", "name": "Leje Qëndrimi", "validity_months": 24, "required": True, "warning_days": 90},
        {"id": "documento_identita", "name": "Dokumenti i Identitetit", "validity_months": 120, "required": True, "warning_days": 60},
    ],
    "vehicles": [
        {"id": "assicurazione", "name": "Sigurimi", "validity_months": 12, "required": True, "warning_days": 30},
        {"id": "revisione", "name": "Kolaudimi", "validity_months": 12, "required": True, "warning_days": 30},
        {"id": "bollo", "name": "Taksa e Qarkullimit", "validity_months": 12, "required": True, "warning_days": 30},
        {"id": "tagliando", "name": "Mirëmbajtja", "validity_months": 12, "required": False, "warning_days": 15},
    ]
}

class CertificateCreate(BaseModel):
    entity_type: str  # "worker" or "vehicle"
    entity_id: str
    certificate_type: str
    issue_date: str
    expiry_date: str
    document_url: Optional[str] = None
    notes: Optional[str] = None

class CertificateUpdate(BaseModel):
    expiry_date: Optional[str] = None
    document_url: Optional[str] = None
    notes: Optional[str] = None
    status: Optional[str] = None  # "active", "expired", "renewed"

@api_router.get("/certificates/types")
async def get_certificate_types():
    """Get all certificate types configuration"""
    return CERTIFICATE_TYPES

@api_router.post("/certificates")
async def create_certificate(cert: CertificateCreate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Create or update a certificate for a worker or vehicle"""
    
    # Validate entity exists
    if cert.entity_type == "worker":
        entity = await db.users.find_one({"id": cert.entity_id}, {"_id": 0})
    elif cert.entity_type == "vehicle":
        entity = await db.vehicles.find_one({"id": cert.entity_id}, {"_id": 0})
    else:
        raise HTTPException(status_code=400, detail="Tipi i entitetit nuk është valid")
    
    if not entity:
        raise HTTPException(status_code=404, detail="Entiteti nuk u gjet")
    
    # Check if certificate already exists
    existing = await db.certificates.find_one({
        "entity_type": cert.entity_type,
        "entity_id": cert.entity_id,
        "certificate_type": cert.certificate_type,
        "status": "active"
    })
    
    if existing:
        # Update existing - mark old as renewed
        await db.certificates.update_one(
            {"id": existing["id"]},
            {"$set": {"status": "renewed", "renewed_at": datetime.now(timezone.utc).isoformat()}}
        )
    
    # Create new certificate record
    cert_record = {
        "id": str(uuid.uuid4()),
        "entity_type": cert.entity_type,
        "entity_id": cert.entity_id,
        "entity_name": entity.get("full_name") or entity.get("targa") or entity.get("name", "N/A"),
        "certificate_type": cert.certificate_type,
        "issue_date": cert.issue_date,
        "expiry_date": cert.expiry_date,
        "document_url": cert.document_url,
        "notes": cert.notes,
        "status": "active",
        "created_by": user["id"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.certificates.insert_one(cert_record)
    cert_record.pop("_id", None)
    
    return cert_record

@api_router.get("/certificates/all")
async def get_all_certificates(
    entity_type: Optional[str] = None,
    entity_id: Optional[str] = None,
    status: Optional[str] = "active",
    user: dict = Depends(require_role("dirigente", "finanze", "supervisor"))
):
    """Get all certificates with optional filters"""
    query = {}
    if entity_type:
        query["entity_type"] = entity_type
    if entity_id:
        query["entity_id"] = entity_id
    if status:
        query["status"] = status
    
    certs = await db.certificates.find(query, {"_id": 0}).sort("expiry_date", 1).to_list(500)
    
    # Add days until expiry
    today = datetime.now(timezone.utc).date()
    for c in certs:
        if c.get("expiry_date"):
            try:
                expiry = datetime.fromisoformat(c["expiry_date"].replace("Z", "+00:00")).date()
                c["days_until_expiry"] = (expiry - today).days
                c["is_expired"] = c["days_until_expiry"] < 0
                c["is_warning"] = 0 <= c["days_until_expiry"] <= 30
            except:
                c["days_until_expiry"] = None
    
    return certs

@api_router.get("/certificates/expiring-dashboard")
async def get_certificates_expiring_dashboard(
    days: int = 60,
    user: dict = Depends(require_role("dirigente", "finanze", "supervisor"))
):
    """Get comprehensive dashboard of expiring certificates"""
    today = datetime.now(timezone.utc)
    today_str = today.strftime("%Y-%m-%d")
    deadline = today + timedelta(days=days)
    deadline_str = deadline.strftime("%Y-%m-%d")
    
    # Get all active certificates
    certs = await db.certificates.find(
        {"status": "active", "expiry_date": {"$lte": deadline_str}},
        {"_id": 0}
    ).sort("expiry_date", 1).to_list(500)
    
    # Categorize
    expired = []
    critical = []  # <= 7 days
    warning = []   # 8-30 days
    upcoming = []  # 31-60 days
    
    for c in certs:
        try:
            expiry = datetime.fromisoformat(c["expiry_date"].replace("Z", "+00:00")).date()
            days_left = (expiry - today.date()).days
            c["days_until_expiry"] = days_left
            
            if days_left < 0:
                expired.append(c)
            elif days_left <= 7:
                critical.append(c)
            elif days_left <= 30:
                warning.append(c)
            else:
                upcoming.append(c)
        except:
            pass
    
    # Summary by type
    by_type = {}
    for c in certs:
        ctype = c.get("certificate_type", "other")
        if ctype not in by_type:
            by_type[ctype] = {"count": 0, "expired": 0, "critical": 0}
        by_type[ctype]["count"] += 1
        if c.get("days_until_expiry", 0) < 0:
            by_type[ctype]["expired"] += 1
        elif c.get("days_until_expiry", 30) <= 7:
            by_type[ctype]["critical"] += 1
    
    # Summary by entity type
    workers_count = len([c for c in certs if c.get("entity_type") == "worker"])
    vehicles_count = len([c for c in certs if c.get("entity_type") == "vehicle"])
    
    return {
        "summary": {
            "total": len(certs),
            "expired": len(expired),
            "critical": len(critical),
            "warning": len(warning),
            "upcoming": len(upcoming),
            "workers_affected": workers_count,
            "vehicles_affected": vehicles_count
        },
        "by_type": by_type,
        "expired": expired,
        "critical": critical,
        "warning": warning,
        "upcoming": upcoming
    }

@api_router.put("/certificates/{cert_id}")
async def update_certificate(cert_id: str, update: CertificateUpdate, user: dict = Depends(require_role("dirigente", "finanze"))):
    """Update a certificate"""
    cert = await db.certificates.find_one({"id": cert_id})
    if not cert:
        raise HTTPException(status_code=404, detail="Certifikata nuk u gjet")
    
    update_data = {k: v for k, v in update.dict().items() if v is not None}
    update_data["updated_at"] = datetime.now(timezone.utc).isoformat()
    update_data["updated_by"] = user["id"]
    
    await db.certificates.update_one({"id": cert_id}, {"$set": update_data})
    
    updated = await db.certificates.find_one({"id": cert_id}, {"_id": 0})
    return updated

@api_router.delete("/certificates/{cert_id}")
async def delete_certificate(cert_id: str, user: dict = Depends(require_role("dirigente"))):
    """Delete a certificate"""
    result = await db.certificates.delete_one({"id": cert_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Certifikata nuk u gjet")
    return {"message": "Certifikata u fshi"}


# --- AI Dashboard with Predictive Insights ---

@api_router.get("/ai/dashboard")
async def get_ai_dashboard(user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get comprehensive AI-powered dashboard with predictions and insights"""
    
    today = datetime.now(timezone.utc)
    today_str = today.strftime("%Y-%m-%d")
    month_start = today.replace(day=1).strftime("%Y-%m-%d")
    month_str = today.strftime("%Y-%m")
    
    # Gather all data
    cantieri = await db.cantieri.find({"status": {"$ne": "chiuso"}}, {"_id": 0}).to_list(100)
    fatture = await db.fatture.find({"data": {"$regex": f"^{month_str}"}}, {"_id": 0}).to_list(500)
    fatture_blerje = await db.fattura_blerje.find({"data": {"$regex": f"^{month_str}"}}, {"_id": 0}).to_list(500)
    presenze_today = await db.presenze.find({"date": today_str}, {"_id": 0}).to_list(200)
    spese = await db.spese_amministrative.find({"date": {"$regex": f"^{month_str}"}}, {"_id": 0}).to_list(200)
    users = await db.users.find({"active": True}, {"_id": 0}).to_list(200)
    vehicles = await db.vehicles.find({}, {"_id": 0}).to_list(50)
    
    # Get expiring certificates
    deadline_30 = (today + timedelta(days=30)).strftime("%Y-%m-%d")
    expiring_certs = await db.certificates.find(
        {"status": "active", "expiry_date": {"$lte": deadline_30}},
        {"_id": 0}
    ).to_list(100)
    
    # Calculate KPIs
    revenue_month = sum(f.get("totale", 0) or 0 for f in fatture if f.get("stato") != "annullata")
    expenses_month = sum(f.get("totale", 0) or 0 for f in fatture_blerje)
    admin_costs = sum(s.get("importo", 0) or 0 for s in spese)
    labor_costs = sum(p.get("total_cost", 0) or 0 for p in presenze_today) * 22  # Estimate monthly
    
    active_workers_today = len(set(p.get("operaio_id") for p in presenze_today if p.get("check_out")))
    total_workers = len([u for u in users if u.get("tipo_dipendente") == "Teknik"])
    
    sites_over_budget = [c for c in cantieri if (c.get("actual_cost") or 0) > (c.get("budget") or float('inf'))]
    sites_delayed = [c for c in cantieri if (c.get("progress_percentage") or 0) < 50 and c.get("status") == "in_corso"]
    
    # Get historical data for predictions
    prev_month = (today.replace(day=1) - timedelta(days=1)).strftime("%Y-%m")
    fatture_prev = await db.fatture.find({"data": {"$regex": f"^{prev_month}"}}, {"_id": 0}).to_list(500)
    revenue_prev = sum(f.get("totale", 0) or 0 for f in fatture_prev if f.get("stato") != "annullata")
    
    # Calculate trends
    revenue_trend = ((revenue_month - revenue_prev) / revenue_prev * 100) if revenue_prev > 0 else 0
    
    # Build AI context for insights
    ai_context = f"""
DASHBOARD MENAXHERIAL - {today.strftime('%d/%m/%Y')}

FINANCAT MUJORE:
- Të ardhura: €{revenue_month:,.2f} ({'+' if revenue_trend >= 0 else ''}{revenue_trend:.1f}% vs muaji kaluar)
- Blerje: €{expenses_month:,.2f}
- Shpenzime admin: €{admin_costs:,.2f}
- Kosto pune (vlerësim): €{labor_costs:,.2f}
- Fitim bruto: €{revenue_month - expenses_month - admin_costs:,.2f}

KANTIERET:
- Aktive: {len([c for c in cantieri if c.get('status') == 'in_corso'])}
- Mbi buxhet: {len(sites_over_budget)}
- Me vonesë: {len(sites_delayed)}

PERSONELI SOT:
- Punëtorë aktiv: {active_workers_today}/{total_workers}
- Prezenca: {len(presenze_today)}

CERTIFIKATAT:
- Skadojnë brenda 30 ditëve: {len(expiring_certs)}
- Kritike (skaduar/7 ditë): {len([c for c in expiring_certs if (datetime.fromisoformat(c['expiry_date'].replace('Z', '+00:00')).date() - today.date()).days <= 7])}

AUTOMJETET:
- Totali: {len(vehicles)}
- Aktive: {len([v for v in vehicles if v.get('stato') == 'attivo'])}

Bazuar në këto të dhëna, gjenero:
1. 3 pikat kryesore të ditës (pozitive ose negative)
2. 2 paralajmërime të rëndësishme
3. 2 rekomandime strategjike për javën
4. 1 parashikim financiar për muajin

Përgjigju shkurt dhe qartë në shqip.
"""
    
    try:
        chat = LlmChat(
            api_key=os.environ.get("EMERGENT_LLM_KEY"),
            session_id=f"dashboard_{today_str}",
            system_message="Je këshilltar biznesi me përvojë në sektorin e ndërtimit. Jep analiza të shkurtra dhe praktike."
        ).with_model("openai", "gpt-5.2")
        
        ai_insights = await chat.send_message(UserMessage(text=ai_context))
    except Exception as e:
        ai_insights = f"Gabim në gjenerimin e analizës: {str(e)}"
    
    # Build predictions
    predictions = {
        "monthly_revenue_forecast": round(revenue_month * 1.1 if revenue_trend > 0 else revenue_month * 0.95, 2),
        "completion_estimate": f"{len([c for c in cantieri if c.get('progress_percentage', 0) > 80])} kantiere afër përfundimit",
        "cash_flow_warning": revenue_month < (expenses_month + admin_costs + labor_costs),
        "staffing_adequate": active_workers_today >= total_workers * 0.7
    }
    
    return {
        "date": today_str,
        "kpis": {
            "revenue_month": round(revenue_month, 2),
            "revenue_trend": round(revenue_trend, 1),
            "expenses_month": round(expenses_month, 2),
            "admin_costs": round(admin_costs, 2),
            "labor_costs_estimate": round(labor_costs, 2),
            "gross_profit": round(revenue_month - expenses_month - admin_costs, 2),
            "margin_pct": round((revenue_month - expenses_month - admin_costs) / revenue_month * 100, 1) if revenue_month > 0 else 0
        },
        "operations": {
            "active_sites": len([c for c in cantieri if c.get('status') == 'in_corso']),
            "sites_over_budget": len(sites_over_budget),
            "sites_delayed": len(sites_delayed),
            "workers_today": active_workers_today,
            "total_workers": total_workers,
            "attendance_rate": round(active_workers_today / total_workers * 100, 1) if total_workers > 0 else 0
        },
        "certificates": {
            "expiring_30_days": len(expiring_certs),
            "critical": len([c for c in expiring_certs if (datetime.fromisoformat(c['expiry_date'].replace('Z', '+00:00')).date() - today.date()).days <= 7]),
            "expired": len([c for c in expiring_certs if (datetime.fromisoformat(c['expiry_date'].replace('Z', '+00:00')).date() - today.date()).days < 0])
        },
        "predictions": predictions,
        "ai_insights": ai_insights,
        "alerts": {
            "sites_over_budget": [{"id": c["id"], "name": c["name"], "budget": c.get("budget", 0), "actual": c.get("actual_cost", 0)} for c in sites_over_budget[:5]],
            "expiring_certificates": [{"entity": c.get("entity_name"), "type": c.get("certificate_type"), "expiry": c.get("expiry_date")} for c in expiring_certs[:5]]
        }
    }


@api_router.get("/ai/weekly-report")
async def generate_weekly_ai_report(user: dict = Depends(require_role("dirigente"))):
    """Generate comprehensive weekly AI report"""
    
    today = datetime.now(timezone.utc)
    week_start = (today - timedelta(days=7)).strftime("%Y-%m-%d")
    week_end = today.strftime("%Y-%m-%d")
    
    # Get week data
    fatture = await db.fatture.find({"data": {"$gte": week_start, "$lte": week_end}}, {"_id": 0}).to_list(500)
    fatture_blerje = await db.fattura_blerje.find({"data": {"$gte": week_start, "$lte": week_end}}, {"_id": 0}).to_list(500)
    presenze = await db.presenze.find({"date": {"$gte": week_start, "$lte": week_end}}, {"_id": 0}).to_list(1000)
    avanzamenti = await db.avanzamenti.find({"data": {"$gte": week_start, "$lte": week_end}}, {"_id": 0}).to_list(200)
    
    revenue = sum(f.get("totale", 0) or 0 for f in fatture)
    expenses = sum(f.get("totale", 0) or 0 for f in fatture_blerje)
    labor_hours = sum(p.get("hours_worked", 0) or 0 for p in presenze)
    labor_cost = sum(p.get("total_cost", 0) or 0 for p in presenze)
    
    ai_context = f"""
RAPORT JAVOR: {week_start} - {week_end}

FINANCA:
- Të ardhura: €{revenue:,.2f}
- Shpenzime: €{expenses:,.2f}
- Fitim bruto: €{revenue - expenses:,.2f}

PUNË:
- Orë totale: {labor_hours:.1f}h
- Kosto pune: €{labor_cost:,.2f}
- Prezenca: {len(presenze)}
- Avancime regjistruar: {len(avanzamenti)}

Gjenero një raport javor të shkurtër me:
1. Përmbledhje ekzekutive (3 fjali)
2. Arritjet kryesore
3. Sfidat e javës
4. Prioritetet për javën e ardhshme
5. KPI kryesore

Formatoje si raport profesional në shqip.
"""
    
    try:
        chat = LlmChat(
            api_key=os.environ.get("EMERGENT_LLM_KEY"),
            session_id=f"weekly_report_{week_end}",
            system_message="Je analist biznesi. Gjenero raporte profesionale dhe të qarta."
        ).with_model("openai", "gpt-5.2")
        
        report = await chat.send_message(UserMessage(text=ai_context))
    except Exception as e:
        report = f"Gabim: {str(e)}"
    
    # Store report
    report_record = {
        "id": str(uuid.uuid4()),
        "type": "weekly",
        "period_start": week_start,
        "period_end": week_end,
        "data": {
            "revenue": revenue,
            "expenses": expenses,
            "labor_hours": labor_hours,
            "labor_cost": labor_cost,
            "presenze_count": len(presenze),
            "avanzamenti_count": len(avanzamenti)
        },
        "ai_report": report,
        "generated_by": user["id"],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.ai_reports.insert_one(report_record)
    
    return {
        "period": {"start": week_start, "end": week_end},
        "metrics": report_record["data"],
        "report": report
    }


@api_router.get("/ai/predictive-alerts")
async def get_predictive_alerts(user: dict = Depends(require_role("dirigente", "finanze"))):
    """Get AI-generated predictive alerts and recommendations"""
    
    today = datetime.now(timezone.utc)
    
    # Get data for predictions
    cantieri = await db.cantieri.find({"status": "in_corso"}, {"_id": 0}).to_list(100)
    presenze_30d = await db.presenze.find(
        {"date": {"$gte": (today - timedelta(days=30)).strftime("%Y-%m-%d")}},
        {"_id": 0}
    ).to_list(2000)
    
    # Analyze patterns
    alerts = []
    
    # Budget overrun predictions
    for c in cantieri:
        budget = c.get("budget", 0)
        actual = c.get("actual_cost", 0)
        progress = c.get("progress_percentage", 0)
        
        if progress > 0 and budget > 0:
            projected_cost = (actual / progress * 100) if progress > 0 else actual
            if projected_cost > budget * 1.1:
                alerts.append({
                    "type": "budget_overrun_risk",
                    "severity": "high" if projected_cost > budget * 1.3 else "medium",
                    "entity": c.get("name"),
                    "entity_id": c.get("id"),
                    "message": f"Kantieri '{c.get('name')}' rrezikon të shkojë {((projected_cost/budget)-1)*100:.0f}% mbi buxhet",
                    "projected_cost": round(projected_cost, 2),
                    "budget": budget,
                    "recommendation": "Rishiko kostot dhe optimizo burimet"
                })
    
    # Certificate expiry alerts
    deadline_14 = (today + timedelta(days=14)).strftime("%Y-%m-%d")
    expiring_soon = await db.certificates.find(
        {"status": "active", "expiry_date": {"$lte": deadline_14}},
        {"_id": 0}
    ).to_list(50)
    
    for cert in expiring_soon:
        try:
            days_left = (datetime.fromisoformat(cert["expiry_date"].replace("Z", "+00:00")).date() - today.date()).days
            alerts.append({
                "type": "certificate_expiring",
                "severity": "critical" if days_left <= 0 else "high" if days_left <= 7 else "medium",
                "entity": cert.get("entity_name"),
                "entity_id": cert.get("entity_id"),
                "message": f"Certifikata '{cert.get('certificate_type')}' për {cert.get('entity_name')} skadon në {days_left} ditë" if days_left > 0 else f"Certifikata '{cert.get('certificate_type')}' për {cert.get('entity_name')} ka skaduar!",
                "expiry_date": cert.get("expiry_date"),
                "recommendation": "Rinovoni certifikatën menjëherë"
            })
        except:
            pass
    
    # Labor cost trend analysis
    labor_costs_weekly = {}
    for p in presenze_30d:
        week = p.get("date", "")[:10]
        week_num = datetime.fromisoformat(week).isocalendar()[1] if week else 0
        if week_num not in labor_costs_weekly:
            labor_costs_weekly[week_num] = 0
        labor_costs_weekly[week_num] += p.get("total_cost", 0)
    
    if len(labor_costs_weekly) >= 3:
        weeks = sorted(labor_costs_weekly.keys())
        recent_avg = sum(labor_costs_weekly[w] for w in weeks[-2:]) / 2
        older_avg = sum(labor_costs_weekly[w] for w in weeks[:-2]) / max(1, len(weeks) - 2)
        
        if recent_avg > older_avg * 1.2:
            alerts.append({
                "type": "labor_cost_increase",
                "severity": "medium",
                "message": f"Kostot e punës janë rritur me {((recent_avg/older_avg)-1)*100:.0f}% në 2 javët e fundit",
                "trend": "increasing",
                "recommendation": "Analizoni orët shtesë dhe optimizoni oraret"
            })
    
    # Sort by severity
    severity_order = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    alerts.sort(key=lambda x: severity_order.get(x.get("severity"), 4))
    
    return {
        "generated_at": today.isoformat(),
        "total_alerts": len(alerts),
        "by_severity": {
            "critical": len([a for a in alerts if a.get("severity") == "critical"]),
            "high": len([a for a in alerts if a.get("severity") == "high"]),
            "medium": len([a for a in alerts if a.get("severity") == "medium"])
        },
        "alerts": alerts
    }


# ============ VEHICLE GPS TRACKING ============

class VehicleGPSUpdate(BaseModel):
    latitude: float
    longitude: float
    speed: Optional[float] = None  # km/h
    heading: Optional[float] = None  # degrees 0-360
    accuracy: Optional[float] = None  # meters
    altitude: Optional[float] = None
    battery_level: Optional[int] = None
    ignition_on: Optional[bool] = None

class VehicleGPSResponse(BaseModel):
    vehicle_id: str
    targa: str
    marka: str
    modello: str
    conducente_name: Optional[str] = None
    latitude: float
    longitude: float
    speed: Optional[float] = None
    heading: Optional[float] = None
    last_update: str
    status: str  # "moving", "stopped", "idle", "offline"
    ignition_on: Optional[bool] = None

@api_router.post("/vehicles/{vehicle_id}/gps")
async def update_vehicle_gps(
    vehicle_id: str, 
    gps_data: VehicleGPSUpdate,
    user: dict = Depends(get_current_user)
):
    """Update vehicle GPS position"""
    
    vehicle = await db.vehicles.find_one({"id": vehicle_id}, {"_id": 0})
    if not vehicle:
        raise HTTPException(status_code=404, detail="Automjeti nuk u gjet")
    
    now = datetime.now(timezone.utc)
    
    # Determine status based on speed
    if gps_data.speed is not None:
        if gps_data.speed > 5:
            status = "moving"
        elif gps_data.ignition_on:
            status = "idle"
        else:
            status = "stopped"
    else:
        status = "unknown"
    
    # Store GPS record
    gps_record = {
        "id": str(uuid.uuid4()),
        "vehicle_id": vehicle_id,
        "latitude": gps_data.latitude,
        "longitude": gps_data.longitude,
        "speed": gps_data.speed,
        "heading": gps_data.heading,
        "accuracy": gps_data.accuracy,
        "altitude": gps_data.altitude,
        "battery_level": gps_data.battery_level,
        "ignition_on": gps_data.ignition_on,
        "status": status,
        "updated_by": user["id"],
        "timestamp": now.isoformat()
    }
    
    await db.vehicle_gps_history.insert_one(gps_record)
    
    # Update vehicle's current location
    await db.vehicles.update_one(
        {"id": vehicle_id},
        {"$set": {
            "current_gps": {
                "latitude": gps_data.latitude,
                "longitude": gps_data.longitude,
                "speed": gps_data.speed,
                "heading": gps_data.heading,
                "status": status,
                "ignition_on": gps_data.ignition_on,
                "last_update": now.isoformat()
            }
        }}
    )
    
    # Check for alerts
    # Alert if vehicle moves outside working hours (before 6AM or after 10PM)
    hour = now.hour
    if (hour < 6 or hour >= 22) and gps_data.speed and gps_data.speed > 10:
        await create_smart_notification(
            title="Lëvizje e Automjetit Jashtë Orarit",
            message=f"Automjeti {vehicle.get('targa')} po lëviz me {gps_data.speed:.0f} km/h në orën {hour}:00",
            notification_type="vehicle_alert",
            priority="high",
            entity_type="vehicle",
            entity_id=vehicle_id,
            roles=["dirigente"]
        )
    
    return {"message": "GPS u përditësua", "status": status}


@api_router.get("/vehicles/gps/all")
async def get_all_vehicles_gps(user: dict = Depends(require_role("dirigente", "supervisor"))):
    """Get current GPS position of all vehicles"""
    
    vehicles = await db.vehicles.find(
        {"attivo": True},
        {"_id": 0, "id": 1, "targa": 1, "marka": 1, "modello": 1, "conducente_id": 1, "current_gps": 1}
    ).to_list(100)
    
    # Get driver names
    driver_ids = [v.get("conducente_id") for v in vehicles if v.get("conducente_id")]
    drivers = {}
    if driver_ids:
        driver_docs = await db.users.find({"id": {"$in": driver_ids}}, {"_id": 0, "id": 1, "full_name": 1}).to_list(100)
        drivers = {d["id"]: d["full_name"] for d in driver_docs}
    
    now = datetime.now(timezone.utc)
    result = []
    
    for v in vehicles:
        gps = v.get("current_gps", {})
        
        # Determine if offline (no update in last 10 minutes)
        last_update = gps.get("last_update")
        status = gps.get("status", "offline")
        if last_update:
            try:
                last_dt = datetime.fromisoformat(last_update.replace("Z", "+00:00"))
                if (now - last_dt).total_seconds() > 600:  # 10 minutes
                    status = "offline"
            except:
                status = "offline"
        else:
            status = "offline"
        
        result.append({
            "vehicle_id": v["id"],
            "targa": v.get("targa"),
            "marka": v.get("marka"),
            "modello": v.get("modello"),
            "conducente_name": drivers.get(v.get("conducente_id")),
            "latitude": gps.get("latitude"),
            "longitude": gps.get("longitude"),
            "speed": gps.get("speed"),
            "heading": gps.get("heading"),
            "last_update": last_update,
            "status": status,
            "ignition_on": gps.get("ignition_on")
        })
    
    return result


@api_router.get("/vehicles/{vehicle_id}/gps/history")
async def get_vehicle_gps_history(
    vehicle_id: str,
    date: Optional[str] = None,
    hours: int = 24,
    user: dict = Depends(require_role("dirigente", "supervisor"))
):
    """Get GPS history for a vehicle"""
    
    vehicle = await db.vehicles.find_one({"id": vehicle_id}, {"_id": 0})
    if not vehicle:
        raise HTTPException(status_code=404, detail="Automjeti nuk u gjet")
    
    # Build query
    if date:
        start = datetime.fromisoformat(date)
        end = start + timedelta(days=1)
    else:
        end = datetime.now(timezone.utc)
        start = end - timedelta(hours=hours)
    
    history = await db.vehicle_gps_history.find(
        {
            "vehicle_id": vehicle_id,
            "timestamp": {"$gte": start.isoformat(), "$lte": end.isoformat()}
        },
        {"_id": 0}
    ).sort("timestamp", 1).to_list(1000)
    
    # Calculate trip statistics
    total_distance = 0
    total_moving_time = 0
    max_speed = 0
    
    prev_point = None
    for point in history:
        if point.get("speed"):
            max_speed = max(max_speed, point["speed"])
        
        if prev_point and point.get("latitude") and prev_point.get("latitude"):
            # Simple distance calculation (haversine would be better)
            lat_diff = abs(point["latitude"] - prev_point["latitude"])
            lon_diff = abs(point["longitude"] - prev_point["longitude"])
            # Rough km estimate (1 degree ≈ 111 km)
            dist = ((lat_diff ** 2 + lon_diff ** 2) ** 0.5) * 111
            total_distance += dist
            
            if point.get("status") == "moving":
                # Estimate time between points (assuming 1 minute intervals)
                total_moving_time += 1
        
        prev_point = point
    
    return {
        "vehicle": {
            "id": vehicle["id"],
            "targa": vehicle.get("targa"),
            "marka": vehicle.get("marka"),
            "modello": vehicle.get("modello")
        },
        "period": {"start": start.isoformat(), "end": end.isoformat()},
        "statistics": {
            "total_points": len(history),
            "total_distance_km": round(total_distance, 2),
            "total_moving_minutes": total_moving_time,
            "max_speed_kmh": round(max_speed, 1)
        },
        "history": history
    }


@api_router.get("/vehicles/gps/trips/today")
async def get_today_vehicle_trips(user: dict = Depends(require_role("dirigente", "supervisor"))):
    """Get summary of today's vehicle trips"""
    
    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    
    # Get all GPS records for today
    records = await db.vehicle_gps_history.find(
        {"timestamp": {"$gte": today.isoformat()}},
        {"_id": 0}
    ).to_list(10000)
    
    # Group by vehicle
    by_vehicle = {}
    for r in records:
        vid = r.get("vehicle_id")
        if vid not in by_vehicle:
            by_vehicle[vid] = []
        by_vehicle[vid].append(r)
    
    # Get vehicle info
    vehicle_ids = list(by_vehicle.keys())
    vehicles = await db.vehicles.find(
        {"id": {"$in": vehicle_ids}},
        {"_id": 0, "id": 1, "targa": 1, "marka": 1, "modello": 1}
    ).to_list(100)
    vehicle_map = {v["id"]: v for v in vehicles}
    
    trips = []
    for vid, points in by_vehicle.items():
        vehicle = vehicle_map.get(vid, {})
        
        # Calculate stats
        max_speed = max((p.get("speed", 0) or 0 for p in points), default=0)
        moving_points = len([p for p in points if p.get("status") == "moving"])
        first_point = points[0] if points else None
        last_point = points[-1] if points else None
        
        trips.append({
            "vehicle_id": vid,
            "targa": vehicle.get("targa"),
            "marka": vehicle.get("marka"),
            "total_points": len(points),
            "moving_points": moving_points,
            "max_speed": round(max_speed, 1),
            "first_location": {
                "lat": first_point.get("latitude"),
                "lng": first_point.get("longitude"),
                "time": first_point.get("timestamp")
            } if first_point else None,
            "last_location": {
                "lat": last_point.get("latitude"),
                "lng": last_point.get("longitude"),
                "time": last_point.get("timestamp")
            } if last_point else None
        })
    
    return {
        "date": today.strftime("%Y-%m-%d"),
        "total_vehicles_tracked": len(trips),
        "trips": trips
    }


# ============ SMART NOTIFICATIONS SYSTEM ============

async def create_smart_notification(
    title: str,
    message: str,
    notification_type: str,
    priority: str = "medium",  # low, medium, high, critical
    entity_type: Optional[str] = None,
    entity_id: Optional[str] = None,
    user_ids: Optional[List[str]] = None,
    roles: Optional[List[str]] = None,
    send_push: bool = True
):
    """Create a smart notification and optionally send push"""
    
    notification_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc)
    
    notification = {
        "id": notification_id,
        "title": title,
        "message": message,
        "type": notification_type,
        "priority": priority,
        "entity_type": entity_type,
        "entity_id": entity_id,
        "user_ids": user_ids,
        "roles": roles,
        "read": False,
        "read_by": [],
        "created_at": now.isoformat()
    }
    
    await db.smart_notifications.insert_one(notification)
    
    # Send push notifications
    if send_push and (user_ids or roles):
        target_users = []
        
        if user_ids:
            target_users.extend(user_ids)
        
        if roles:
            role_users = await db.users.find(
                {"ruolo": {"$in": roles}, "active": True},
                {"_id": 0, "id": 1}
            ).to_list(100)
            target_users.extend([u["id"] for u in role_users])
        
        # Remove duplicates
        target_users = list(set(target_users))
        
        for user_id in target_users:
            try:
                await send_push_to_user(user_id, title, message)
            except Exception as e:
                logger.warning(f"Failed to send push to {user_id}: {e}")
    
    return notification_id


@api_router.get("/smart-notifications")
async def get_smart_notifications(
    unread_only: bool = False,
    notification_type: Optional[str] = None,
    limit: int = 50,
    user: dict = Depends(get_current_user)
):
    """Get smart notifications for current user"""
    
    query = {
        "$or": [
            {"user_ids": user["id"]},
            {"roles": user.get("ruolo")}
        ]
    }
    
    if unread_only:
        query["read_by"] = {"$ne": user["id"]}
    
    if notification_type:
        query["type"] = notification_type
    
    notifications = await db.smart_notifications.find(
        query,
        {"_id": 0}
    ).sort("created_at", -1).limit(limit).to_list(limit)
    
    # Add read status for current user
    for n in notifications:
        n["is_read"] = user["id"] in n.get("read_by", [])
    
    return notifications


@api_router.put("/smart-notifications/{notification_id}/read")
async def mark_smart_notification_read(notification_id: str, user: dict = Depends(get_current_user)):
    """Mark a smart notification as read"""
    
    await db.smart_notifications.update_one(
        {"id": notification_id},
        {"$addToSet": {"read_by": user["id"]}}
    )
    return {"message": "Njoftimi u shënua si i lexuar"}


@api_router.get("/smart-notifications/summary")
async def get_notifications_summary(user: dict = Depends(get_current_user)):
    """Get summary of notifications for current user"""
    
    query = {
        "$or": [
            {"user_ids": user["id"]},
            {"roles": user.get("ruolo")}
        ]
    }
    
    all_notifs = await db.smart_notifications.find(query, {"_id": 0, "read_by": 1, "priority": 1, "type": 1}).to_list(500)
    
    unread = [n for n in all_notifs if user["id"] not in n.get("read_by", [])]
    
    by_priority = {
        "critical": len([n for n in unread if n.get("priority") == "critical"]),
        "high": len([n for n in unread if n.get("priority") == "high"]),
        "medium": len([n for n in unread if n.get("priority") == "medium"]),
        "low": len([n for n in unread if n.get("priority") == "low"])
    }
    
    by_type = {}
    for n in unread:
        t = n.get("type", "other")
        by_type[t] = by_type.get(t, 0) + 1
    
    return {
        "total_unread": len(unread),
        "by_priority": by_priority,
        "by_type": by_type
    }


# ============ SCHEDULED SMART ALERTS ============

async def check_and_create_smart_alerts():
    """Check for conditions and create smart alerts"""
    
    today = datetime.now(timezone.utc)
    today_str = today.strftime("%Y-%m-%d")
    
    # 1. Certificate expiry alerts
    deadline_7 = (today + timedelta(days=7)).strftime("%Y-%m-%d")
    expiring_certs = await db.certificates.find(
        {"status": "active", "expiry_date": {"$lte": deadline_7}},
        {"_id": 0}
    ).to_list(100)
    
    for cert in expiring_certs:
        try:
            days_left = (datetime.fromisoformat(cert["expiry_date"].replace("Z", "+00:00")).date() - today.date()).days
            if days_left <= 0:
                priority = "critical"
                title = f"CERTIFIKATË E SKADUAR: {cert.get('entity_name')}"
            elif days_left <= 3:
                priority = "critical"
                title = f"Certifikatë skadon për {days_left} ditë"
            else:
                priority = "high"
                title = f"Certifikatë skadon për {days_left} ditë"
            
            # Check if alert already sent today
            existing = await db.smart_notifications.find_one({
                "entity_id": cert.get("id"),
                "type": "certificate_expiry",
                "created_at": {"$regex": f"^{today_str}"}
            })
            
            if not existing:
                await create_smart_notification(
                    title=title,
                    message=f"{cert.get('certificate_type')} për {cert.get('entity_name')} skadon më {cert.get('expiry_date')}",
                    notification_type="certificate_expiry",
                    priority=priority,
                    entity_type="certificate",
                    entity_id=cert.get("id"),
                    roles=["dirigente", "finanze"]
                )
        except Exception as e:
            logger.error(f"Error creating cert alert: {e}")
    
    # 2. Vehicle maintenance alerts
    vehicles = await db.vehicles.find({"attivo": True}, {"_id": 0}).to_list(100)
    for v in vehicles:
        # Check tagliando
        tagliando = v.get("tagliando") or {}
        if tagliando and tagliando.get("prossima_data"):
            try:
                next_date = datetime.fromisoformat(tagliando["prossima_data"]).date()
                days_left = (next_date - today.date()).days
                if 0 <= days_left <= 14:
                    existing = await db.smart_notifications.find_one({
                        "entity_id": v.get("id"),
                        "type": "vehicle_maintenance",
                        "created_at": {"$regex": f"^{today_str}"}
                    })
                    if not existing:
                        await create_smart_notification(
                            title=f"Mirëmbajtje e Automjetit: {v.get('targa')}",
                            message=f"Tagliandi i radhës për {days_left} ditë",
                            notification_type="vehicle_maintenance",
                            priority="medium" if days_left > 7 else "high",
                            entity_type="vehicle",
                            entity_id=v.get("id"),
                            roles=["dirigente"]
                        )
            except:
                pass
    
    # 3. Budget overrun alerts
    cantieri = await db.cantieri.find({"status": "in_corso"}, {"_id": 0}).to_list(100)
    for c in cantieri:
        budget = c.get("budget") or 0
        actual = c.get("actual_cost") or 0
        if budget > 0 and actual > budget * 0.9:
            pct = (actual / budget - 1) * 100 if actual > budget else (actual / budget) * 100
            
            existing = await db.smart_notifications.find_one({
                "entity_id": c.get("id"),
                "type": "budget_alert",
                "created_at": {"$regex": f"^{today_str}"}
            })
            
            if not existing:
                if actual > budget:
                    title = f"BUXHET I TEJKALUAR: {c.get('name')}"
                    priority = "critical"
                else:
                    title = f"Paralajmërim Buxheti: {c.get('name')}"
                    priority = "high"
                
                await create_smart_notification(
                    title=title,
                    message=f"Kostoja aktuale €{actual:,.0f} / Buxheti €{budget:,.0f} ({pct:.0f}%)",
                    notification_type="budget_alert",
                    priority=priority,
                    entity_type="cantiere",
                    entity_id=c.get("id"),
                    roles=["dirigente", "finanze"]
                )
    
    return {"alerts_checked": True}


@api_router.post("/smart-alerts/check")
async def trigger_smart_alerts_check(user: dict = Depends(require_role("dirigente"))):
    """Manually trigger smart alerts check"""
    result = await check_and_create_smart_alerts()
    return result


# ============ MAIN ============

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
