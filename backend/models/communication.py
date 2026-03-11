"""Chat, Notifications, and Alert models"""
from pydantic import BaseModel
from typing import List, Optional

# ============ CHAT MODELS ============

class ChatGroupCreate(BaseModel):
    name: str
    member_ids: List[str]
    is_private: bool = False

class ChatGroupResponse(BaseModel):
    id: str
    name: str
    member_ids: List[str]
    members: List[dict] = []
    is_private: bool = False
    admin_id: str
    created_at: Optional[str] = None
    last_message: Optional[str] = None
    last_message_at: Optional[str] = None
    unread_count: Optional[int] = 0

class WebSocketChatMessage(BaseModel):
    group_id: Optional[str] = None
    recipient_id: Optional[str] = None
    content: str
    message_type: str = "text"
    file_url: Optional[str] = None
    file_name: Optional[str] = None
    reply_to_id: Optional[str] = None

class ChatMessageCreate(BaseModel):
    group_id: Optional[str] = None
    recipient_id: Optional[str] = None
    content: str
    message_type: str = "text"
    file_url: Optional[str] = None
    file_name: Optional[str] = None
    reply_to_id: Optional[str] = None

class ChatMessageResponse(BaseModel):
    id: str
    group_id: Optional[str] = None
    sender_id: str
    sender_name: Optional[str] = None
    recipient_id: Optional[str] = None
    content: str
    message_type: str = "text"
    file_url: Optional[str] = None
    file_name: Optional[str] = None
    reply_to_id: Optional[str] = None
    reply_to: Optional[dict] = None
    read_by: List[str] = []
    created_at: Optional[str] = None

# ============ NOTIFICATION MODELS ============

class NotificaResponse(BaseModel):
    id: str
    user_id: str
    title: str
    message: str
    type: str = "info"  # info, warning, success, error
    read: bool = False
    cantiere_id: Optional[str] = None
    cantiere_name: Optional[str] = None
    created_at: Optional[str] = None

# ============ ALERT MODELS ============

class AlertCreate(BaseModel):
    tipo: str  # scadenza_documento, budget_alert, pagamento_scaduto, etc
    titolo: str
    messaggio: str
    riferimento_tipo: Optional[str] = None
    riferimento_id: Optional[str] = None
    destinatario_id: Optional[str] = None  # user_id o None per tutti dirigenti
    priorita: str = "normale"  # bassa, normale, alta, critica
    azione_richiesta: Optional[str] = None
    dati_azione: Optional[dict] = None

class AlertResponse(BaseModel):
    id: str
    tipo: str
    titolo: str
    messaggio: str
    riferimento_tipo: Optional[str] = None
    riferimento_id: Optional[str] = None
    priorita: str = "normale"
    letto: bool = False
    risolto: bool = False
    created_at: Optional[str] = None

# ============ DOCUMENTO CANTIERE MODELS ============

class DocumentoResponse(BaseModel):
    id: str
    cantiere_id: str
    cantiere_name: Optional[str] = None
    nome: str
    tipo: str
    file_url: str
    uploaded_by: str
    uploaded_by_name: Optional[str] = None
    uploaded_at: Optional[str] = None

# ============ FEEDBACK MODELS ============

class FeedbackCreate(BaseModel):
    message: str
    rating: Optional[int] = None

class FeedbackResponse(BaseModel):
    id: str
    user_id: str
    user_name: Optional[str] = None
    message: str
    rating: Optional[int] = None
    created_at: Optional[str] = None
