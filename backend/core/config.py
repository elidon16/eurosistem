"""Application configuration"""
import os
from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent.parent
load_dotenv(ROOT_DIR / '.env')

# JWT Configuration
JWT_SECRET = os.environ.get('JWT_SECRET', 'electromanager-secret-key-2024')
JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_HOURS = 24

# CORS Configuration
CORS_ORIGINS = os.environ.get('CORS_ORIGINS', '*').split(',')

# Banche supportate
BANCHE_SUPPORTATE = [
    "OTP Bank",
    "Raiffeisen Bank", 
    "BKT",
    "Union Bank",
    "Credins Bank",
    "Intesa San Paolo"
]

# Categorie documenti dipendenti
CATEGORIE_DOCUMENTI = [
    "passaporto",
    "carta_identita",
    "permesso_soggiorno",
    "patente",
    "certificazione_sicurezza",
    "visita_medica",
    "contratto",
    "certificazione_professionale",
    "altro"
]

# Tipi bonus
TIPI_BONUS = [
    "premio_produzione",
    "bonus_presenza",
    "indennita_trasferta",
    "straordinario",
    "premio_fine_lavoro",
    "altro"
]

# Roles hierarchy
ROLES_HIERARCHY = {
    "dirigente": 100,
    "supervisor": 80,
    "finanze": 70,
    "capo_cantiere": 50,
    "operaio": 10,
}
