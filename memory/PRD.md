# EURO SISTEM - Product Requirements Document

## App Overview
EURO SISTEM è un'applicazione web PWA per la gestione cantieri di un'azienda di impianti elettrici (precedentemente denominata ElectroManager).

## Problem Statement
App per una ditta di impianti elettrici con tanti dipendenti ed operai. Gestione cantieri, avanzamenti lavori, materiale mancante, presenze, costi, fatturazione, preventivi e comunicazione interna.

## User Personas & Roles

### 1. Dirigente (Director)
- **Vede**: TUTTO (costi, prezzi, supervisori, finanze)
- **Modifica**: Tutto, incluso impostazioni aziendali
- **Menu**: Dashboard, Cantieri, Utenti, Assegnazioni, Prodotti, Fatture, Costi Fissi, Report Costi, Report, Feedback, Alert, Chat, Impostazioni

### 2. Supervisor
- **Vede**: Tutto TRANNE costi/prezzi
- **Modifica**: Cantieri, utenti, assegnazioni
- **Menu**: Dashboard, Cantieri, Utenti, Assegnazioni, Report (solo ore), Feedback, Alert, Chat

### 3. Finanze (Finance)
- **Vede**: Tutto
- **Modifica**: SOLO sezione finanziaria (prodotti, fatture, costi)
- **Menu**: Dashboard, Prodotti, Fatture, Costi Fissi, Report Costi, Chat, Impostazioni

### 4. Capo Cantiere (Site Manager)
- **Vede**: I suoi cantieri
- **Modifica**: Avanzamenti, materiali, presenze dei propri cantieri
- **Menu**: Dashboard, Cantieri

### 5. Operaio (Worker)
- **Vede**: Le sue assegnazioni e ore
- **Modifica**: Registra proprie ore, feedback anonimi
- **Menu**: Dashboard (con notifiche), Chat

## Tech Stack
- **Frontend**: React 18, Tailwind CSS, Shadcn/UI, Recharts
- **Backend**: FastAPI (Python), reportlab (PDF), openpyxl (Excel), httpx
- **Database**: MongoDB
- **Auth**: JWT con bcrypt

## API Endpoints
- `/api/auth/*` - Autenticazione
- `/api/users/*` - Gestione utenti
- `/api/cantieri/*` - Gestione cantieri con preventivi
- `/api/avanzamenti/*` - Avanzamenti lavori
- `/api/materiali/*` - Materiali
- `/api/presenze/*` - Presenze
- `/api/assegnazioni/*` - Assegnazioni giornaliere (con hours_worked)
- `/api/fatture/*` - Fatturazione (con export PDF/Excel)
- `/api/documenti/*` - Documenti cantiere
- `/api/fixed-costs/*` - Costi fissi aziendali
- `/api/reports/costs` - Report costi mensili
- `/api/chat/*` - Chat interna
- `/api/alerts/*` - Sistema alert
- `/api/notifications/*` - Notifiche in-app
- `/api/config/*` - Configurazioni (azienda, tasso cambio)
- `/api/feedback` - Feedback anonimi
- `/api/prodotti/*` - Catalogo prodotti

## Credenziali Test
| Ruolo | Username | Password |
|-------|----------|----------|
| Dirigente | dirigente | dirigente123 |
| Supervisor | admin | admin123 |
| Finanze | finanze | finanze123 |

---

## Changelog

### v3.1 (Data: 2026-03-10)
- ✅ **Assegnazioni Selezione Multipla**: Riscritta completamente la pagina Assegnazioni
  - Selezione multipla operai con checkbox
  - Input manuale ore lavorative (default 8h, supporta decimali)
  - Filtro automatico operai già assegnati per la data selezionata
  - Avviso visivo "X operai già assegnati in questo giorno"
  - Pulsante "Seleziona Tutti" / "Deseleziona Tutti"
  - Visualizzazione ore nel calendario e nel riepilogo settimanale
- ✅ **Backend Assegnazioni**: Aggiunto campo `hours_worked` ai modelli e endpoint
- ✅ **Traduzioni**: Aggiunte 18 nuove chiavi per IT, AL, EN relative alle assegnazioni
- ✅ **Test**: Verificato export PDF/Excel fatture (funzionante), layout pulsanti (OK)

### v3.0 (Data: 2026-03-10)
- ✅ Rebranding completo: EURO SISTEM
  - Nuovo logo con icona fulmine arancione (#F57B00)
  - Colori brand: arancione (#F57B00) e nero (#1a1a1a)
  - Login page con design aggiornato
- ✅ Impostazioni Azienda (solo Dirigente può modificare):
  - Nome: EURO SISTEM SHPK, NIPT: L37315001F
  - Indirizzo: Rruga Edith Durham, Shkoder 4001, Albania
  - IVA predefinita, Valuta predefinita
- ✅ Export Fatture Professionale:
  - PDF: Layout colorato con logo, dati azienda, tabella articoli
  - Excel: Esportazione completa con formattazione
- ✅ Tasso di Cambio EUR/ALL automatico (exchangerate-api.com)
- ✅ Sistema Notifiche Push In-App con badge conteggio

### v2.3 (Data: 2026-03-10)
- ✅ Fatture: Status "Klering" (Permuta), approvazione Dirigente
- ✅ Fatture: Selezione valuta Euro/Lek (ALL)
- ✅ Fatture: "Genera Bozza Mensile" automatica
- ✅ Preventivo Cantiere con lista articoli
- ✅ Costi Fissi Azienda
- ✅ Report Costi Dashboard completa

### v2.2 (Data: 2026-03-09)
- ✅ IVA predefinita 20%
- ✅ Costi di Amministrazione opzionali
- ✅ Tab Documenti cantiere con upload

### v2.1 (Data: 2026-03-09)
- ✅ Correzione traduzioni albanesi
- ✅ Campo IVA modificabile

### v2.0 (Data: 2026-03-09)
- ✅ Nuovi ruoli: Dirigente, Finanze
- ✅ Sistema Fatturazione completo
- ✅ Assegnazioni con calendario settimanale
- ✅ Chat interna e Alert automatici
- ✅ Export report CSV/Excel/PDF

### v1.0 (Data: 2026-03-09)
- ✅ Autenticazione JWT con ruoli
- ✅ Gestione cantieri CRUD
- ✅ Avanzamenti lavori con foto
- ✅ Richieste materiale mancante
- ✅ Registrazione presenze
- ✅ Dashboard per ogni ruolo
- ✅ Multilingua (IT, AL, EN)

---

## P1 Features (Next Priority)
- [ ] Upload preventivi da PDF/Excel con parsing automatico articoli
- [ ] Logica generazione bozza fattura con prezzi da preventivo

## P2 Features (Future/Backlog)
- [ ] App mobile nativa (React Native o Flutter)
- [ ] Integrazione Google Calendar per appuntamenti
- [ ] Backup automatico dati su cloud
- [ ] Notifiche push mobile
- [ ] Dashboard analytics avanzata
- [ ] Integrazione WhatsApp Business
- [ ] Firma digitale documenti
- [ ] GPS tracking operai

## Technical Debt
- [ ] Refactoring `server.py` (2500+ righe) in moduli separati con APIRouter
  - Proposta: routers/auth.py, routers/cantieri.py, routers/fatture.py, etc.
  - models.py per i modelli Pydantic
  - schemas.py per le response
