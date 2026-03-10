# ElectroManager PRD - Product Requirements Document

## App Overview
ElectroManager è un'applicazione web per la gestione cantieri di una ditta di impianti elettrici.

## Problem Statement
App per una ditta di impianti elettrici con tanti dipendenti ed operai. Gestione cantieri, avanzamenti lavori, materiale mancante, presenze, costi, fatturazione e comunicazione interna.

## User Personas & Roles

### 1. Dirigente (Director)
- **Vede**: TUTTO (costi, prezzi, supervisori, finanze)
- **Modifica**: Tutto
- **Menu**: Dashboard, Cantieri, Utenti, Assegnazioni, Prodotti, Fatture, Report, Feedback, Alert, Chat, Impostazioni

### 2. Supervisor
- **Vede**: Tutto TRANNE costi/prezzi
- **Modifica**: Cantieri, utenti, assegnazioni
- **Menu**: Dashboard, Cantieri, Utenti, Assegnazioni, Report (solo ore), Feedback, Alert, Chat

### 3. Finanze (Finance)
- **Vede**: Tutto
- **Modifica**: SOLO sezione finanziaria (prodotti, fatture, costi)
- **Menu**: Dashboard, Prodotti, Fatture, Report, Chat, Impostazioni

### 4. Capo Cantiere (Site Manager)
- **Vede**: I suoi cantieri
- **Modifica**: Avanzamenti, materiali, presenze dei propri cantieri
- **Menu**: Dashboard, Cantieri

### 5. Operaio (Worker)
- **Vede**: Le sue assegnazioni e ore
- **Modifica**: Registra proprie ore, feedback anonimi
- **Menu**: Dashboard (con notifiche), Chat

## Core Features Implemented

### v1.0 (Data: 2026-03-09)
- ✅ Autenticazione JWT con ruoli
- ✅ Gestione cantieri CRUD
- ✅ Avanzamenti lavori con foto
- ✅ Richieste materiale mancante
- ✅ Registrazione presenze
- ✅ Dashboard per ogni ruolo
- ✅ Catalogo prodotti
- ✅ Report costi per cantiere
- ✅ Feedback anonimi
- ✅ Sistema notifiche
- ✅ Multilingua (IT, AL, EN)

### v2.0 (Data: 2026-03-09)
- ✅ Nuovi ruoli: Dirigente, Finanze
- ✅ Gerarchia permessi basata su ruolo
- ✅ Sistema Fatturazione (draft, inviata, pagata)
- ✅ Assegnazioni giornaliere con calendario settimanale
- ✅ Chat interna (gruppi e messaggi diretti)
- ✅ Sistema Alert automatici
  - Cantieri senza avanzamento > 7 giorni
  - Materiale urgente in attesa > 2 giorni
  - Cantieri sopra budget
- ✅ Export report CSV/Excel/PDF
- ✅ Nascondi costi per ruoli non autorizzati

### v2.1 (Data: 2026-03-09)
- ✅ Correzione traduzioni albanesi complete (oltre 60 nuove chiavi)
- ✅ Campo IVA modificabile nella creazione fatture (default 22%, modificabile)
- ✅ Sostituzione stringhe hardcoded in tutti i componenti frontend

### v2.2 (Data: 2026-03-09)
- ✅ IVA predefinita cambiata a 20%
- ✅ Aggiunta casella "Costi di Amministrazione" nelle fatture (disattivata per default, percentuale modificabile)
- ✅ Nuova tab "Documenti" nella pagina dettaglio cantiere
  - Upload documenti con categorie (Preventivi, Contratti, Foto Cantiere, Disegni Tecnici, Altri)
  - Supporto file: PDF, immagini, DWG, DXF, Word, Excel
  - Permessi upload: Dirigente, Finanze, Supervisore, Capo Cantiere
  - Download e eliminazione documenti
- ✅ API backend per gestione documenti (/api/documenti)

### v2.3 (Data: 2026-03-10)
- ✅ Fatture: Nuovo status "Klering" (Permuta) oltre a Pagato/Non Pagato
- ✅ Fatture: Solo Dirigente può cambiare status a Pagato/Klering. Finanze può richiedere ma serve approvazione
- ✅ Fatture: Selezione valuta Euro/Lek (ALL)
- ✅ Fatture: "Genera Bozza Mensile" - crea automaticamente fattura dai materiali del mese
- ✅ Preventivo Cantiere: Nuova sezione con lista articoli e prezzi stimati
- ✅ Costi Fissi Azienda: Nuova pagina con categorie (Affitto, Utenze, Assicurazioni, Leasing, Stipendi Admin, Altri)
- ✅ Report Costi: Dashboard completa con:
  - Ricavi totali, Costi totali, Utile netto, Surplus/Deficit
  - Breakdown: Costi Materiali, Costi Dipendenti, Costi Fissi
  - Confronto Preventivo vs Reale per ogni cantiere
  - Riepilogo fatture per status

### v3.0 (Data: 2026-03-10)
- ✅ Rebranding completo: EURO SISTEM
  - Nuovo logo con icona fulmine arancione (#F57B00)
  - Colori brand: arancione (#F57B00) e nero (#1a1a1a)
  - Login page con design aggiornato
- ✅ Impostazioni Azienda (solo Dirigente può modificare):
  - Nome: EURO SISTEM SHPK
  - NIPT: L37315001F
  - Indirizzo: Rruga Edith Durham, Shkoder 4001, Albania
  - Email: info@eurosistem.al
  - IVA predefinita, Valuta predefinita
- ✅ Export Fatture Professionale:
  - PDF: Layout colorato con logo, dati azienda, tabella articoli
  - Excel: Esportazione completa con formattazione
- ✅ Tasso di Cambio EUR/ALL:
  - Aggiornamento automatico da internet (exchangerate-api.com)
  - Impostazione manuale disponibile
- ✅ Sistema Notifiche Push In-App:
  - Centro notifiche con storico
  - Badge conteggio non lette
  - Supporto per tutti i ruoli

## Tech Stack
- **Frontend**: React 18, Tailwind CSS, Shadcn/UI, Recharts
- **Backend**: FastAPI (Python)
- **Database**: MongoDB
- **Auth**: JWT con bcrypt

## API Endpoints
- `/api/auth/*` - Autenticazione
- `/api/users/*` - Gestione utenti
- `/api/cantieri/*` - Gestione cantieri
- `/api/avanzamenti/*` - Avanzamenti lavori
- `/api/materiali/*` - Materiali
- `/api/presenze/*` - Presenze
- `/api/assegnazioni/*` - Assegnazioni giornaliere
- `/api/fatture/*` - Fatturazione
- `/api/chat/*` - Chat interna
- `/api/alerts/*` - Sistema alert
- `/api/report/*` - Report con export
- `/api/feedback` - Feedback anonimi
- `/api/prodotti/*` - Catalogo prodotti

## Credenziali Test
| Ruolo | Username | Password |
|-------|----------|----------|
| Dirigente | dirigente | dirigente123 |
| Supervisor | admin | admin123 |
| Finanze | finanze | finanze123 |

## P0 Features (Completate)
- [x] Autenticazione con ruoli
- [x] Gestione cantieri
- [x] Avanzamenti con foto
- [x] Materiali mancanti
- [x] Presenze
- [x] Report costi
- [x] Fatturazione
- [x] Chat interna
- [x] Alert automatici

## P1 Features (Next)
- [ ] Notifiche push mobile
- [ ] Export PDF fatture
- [ ] Dashboard analytics avanzata
- [ ] Integrazione calendario Google

## P2 Features (Future)
- [ ] App mobile nativa
- [ ] Integrazione WhatsApp Business
- [ ] Firma digitale documenti
- [ ] GPS tracking operai
