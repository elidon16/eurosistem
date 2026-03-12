# EURO SISTEM - Product Requirements Document

## App Overview
EURO SISTEM è un'applicazione web PWA per la gestione cantieri di un'azienda di impianti elettrici.

## Problem Statement
App per una ditta di impianti elettrici con tanti dipendenti ed operai. Gestione cantieri, avanzamenti lavori, materiale mancante, presenze, costi, fatturazione, preventivi, buste paga, fornitori, magazzini e comunicazione interna.

## User Personas & Roles

### 1. Dirigente (Director)
- **Vede**: TUTTO (costi, prezzi, supervisori, finanze)
- **Modifica**: Tutto, incluso impostazioni aziendali
- **Menu**: Dashboard, Cantieri, Utenti, Assegnazioni, Prodotti, Fornitori, Fatture, Fatture Acquisto, Costi Fissi, Buste Paga, Report Presenze, Report Costi, Magazzini, Report, Feedback, Alert, Chat, Impostazioni

### 2. Supervisor
- **Vede**: Tutto TRANNE costi/prezzi
- **Modifica**: Cantieri, utenti, assegnazioni
- **Menu**: Dashboard, Cantieri, Utenti, Assegnazioni, Magazzini, Report (solo ore), Feedback, Alert, Chat

### 3. Finanze (Finance)
- **Vede**: Tutto
- **Modifica**: SOLO sezione finanziaria (prodotti, fatture, costi, buste paga, fornitori, magazzini)
- **Menu**: Dashboard, Prodotti, Fornitori, Fatture, Fatture Acquisto, Costi Fissi, Buste Paga, Report Presenze, Report Costi, Magazzini, Chat, Impostazioni

### 4. Capo Cantiere (Site Manager)
- **Vede**: I suoi cantieri
- **Modifica**: Avanzamenti, materiali, presenze dei propri cantieri
- **Menu**: Dashboard, Cantieri

### 5. Operaio (Worker)
- **Vede**: Le sue assegnazioni e ore
- **Modifica**: Registra proprie ore, feedback anonimi
- **Menu**: Dashboard (con notifiche), Chat

## Tech Stack
- **Frontend**: React 18, Tailwind CSS, Shadcn/UI, Recharts, react-select
- **Backend**: FastAPI (Python), reportlab (PDF), openpyxl (Excel), httpx, pdfplumber
- **Database**: MongoDB
- **Auth**: JWT con bcrypt

## Credenziali Test
| Ruolo | Username | Password |
|-------|----------|----------|
| Dirigente | dirigente | dirigente123 |
| Supervisor | admin | admin123 |
| Finanze | finanze | finanze123 |

---

## Changelog

### v5.3 (Data: 2026-03-12)
- **Smart Notifications per Scadenze**:
  - Notifiche push per scadenza Sigurimi automjetit (7 giorni prima)
  - Notifiche push per scadenza Kolaudimi automjetit (14 giorni prima)
  - Alert automatici salvati in DB quando scadenza imminente
  - Notifiche per attrezzature in riparazione da >7 giorni
  - Scheduler già attivo: daily_alerts_morning, daily_alerts_afternoon, deadline_push_notifications

### v5.2 (Data: 2026-03-12)
- **Modulo PAGAT ADMINISTRATIVE (Gestione Stipendi)**:
  - Nuova pagina /pagat-administrative per gestire paghe dipendenti amministrativi
  - Selezione mese con dropdown
  - Generazione automatica paghe mensili per tutti i dipendenti Administrativ
  - Tracciamento status: Paguar (Pagato) / Pa Paguar (Non Pagato)
  - Metodo pagamento: Cash / Bankë
  - Card riepilogo: Totali, Pagati, Da Pagare
  - Integrazione automatica con Shpenzimet Administrative e Faturat e Blerjes quando pagato
  - Report paghe per dipendente/mese/periodo

- **Tipo Dipendente in Përdoruesit**:
  - Selezione obbligatoria: Teknik o Administrativ
  - Teknik: Tariffa oraria + Specializzazione (Elektricist, Instalues, Teknik i Lartë, Tjetër)
  - Administrativ: Stipendio mensile + Ruolo (Kontabilist, Sekretar, Manager, Tjetër)
  - UI con card selezionabili e campi dinamici

### v5.1 (Data: 2026-03-12)
- **Redesign Completo UI in stile Apple iOS**:
  - Login page ridisegnata: card centrata, sfondo con overlay, logo ⚡ EUROSISTEM prominente
  - Sistema Light/Dark mode con toggle persistente
  - Colori iOS: Light (#F2F2F7 bg, #FFFFFF cards) / Dark (#000000 bg, #1C1C1E cards)
  - Brand color #FF6B00 (arancione Eurosistem) uniforme in entrambi i modi
  - Tipografia SF Pro (system fonts)
  - Bordi arrotondati iOS (12px cards, 20px modals)
  - Sidebar ridisegnata con accordion groups
  - Toggle tema in header e nella pagina Cilësimet
  - Transizioni animate 0.3s
  - Tutti i testi in albanese (rimosso italiano/inglese residuo)

### v5.0 (Data: 2026-03-12)
- **Nuovo Modulo: PAJISJET (Attrezzature)**:
  - Pagina lista attrezzature con card informative e badge di stato
  - Filtri per tipo e stato
  - Pagina dettaglio con 3 tabs: Të Dhënat, Storiku, Riparimet
  - Assegnazione attrezzatura a cantieri e operatori
  - Storico assegnazioni
  - Gestione riparazioni con costi
  - API CRUD complete per attrezzature, assegnazioni, riparazioni
  - Tipi: Vegël Elektrike, Instrument Matjeje, Shkallë/Skelë, Gjenerator, Vegël Dore, Tjetër
  - Stati: I Disponueshëm, Në Kantier, Në Riparim, Jashtë Shërbimit
  - Menu Sidebar: "Pajisjet" aggiunto nel gruppo Operativ

- **Selettore Valuta EUR/LEK per tutti i costi**:
  - Veicoli: Tagliandi, Sigurimi, Kolaudimi, Gjobat, Riparimet, Karburanti
  - Attrezzature: Riparimet
  - Dropdown con selezione EUR o LEK in tutti i form costi

### v4.9 (Data: 2026-03-12)
- **Nuovo Modulo: AUTOMJETET (Veicoli)**:
  - Lista veicoli con card informative e badge di stato
  - Warning visivi per scadenze (bordo rosso per critiche)
  - Pagina dettaglio con 7 tabs:
    1. Të Dhënat e Përgjithshme (Info Generali)
    2. Tagliandi (Manutenzione con calcolo km)
    3. Sigurimi (Assicurazione con alert scadenza)
    4. Kolaudimi (Revisione con alert scadenza)
    5. Gjobat (Multe con conducente responsabile)
    6. Riparimet (Riparazioni)
    7. Karburanti (Rifornimenti con grafico consumo)
  - Sistema notifiche smart per scadenze (30gg, settimanale, giornaliero ultimi 3gg, post-scadenza)
  - Auto-risoluzione alert quando data aggiornata
  - Conducente assegnato da utenti esistenti
  - Costi totali per veicolo e flotta
  - API CRUD complete per veicoli, multe, riparazioni, rifornimenti
- **Menu Sidebar Accordion**: Automjetet aggiunto nel gruppo Operativ

### v4.8 (Data: 2026-03-12)
- **Traduzione Completa in Albanese**: 
  - Tradotti tutti i ruoli (Dirigente → Drejtor i Përgjithshëm, Operaio → Punëtor, etc.)
  - Tradotti tutti i mesi (Gennaio → Janar, etc.)
  - Tradotti ~100+ messaggi di errore e stringhe UI
  - Tradotto il prompt AI per i consigli del report mensile
  - Tradotte le label dei form (Nome Cantiere → Emri i Kantierit, etc.)
- **Fix Backend AI Tips**: I consigli IA nei report mensili ora vengono generati in albanese
- **Fix UI Multilingua**: Tutti i placeholder e le etichette dei form tradotti

### v4.7 (Data: 2026-03-12)
- **Feature: Gestione Dinamica Conti Bancari**:
  - Nuova tab "BANKAT" nella pagina Arka (/arka)
  - CRUD completo per conti bancari con campi: Nome Banca, Titolare, IBAN, SWIFT/BIC, Valuta
  - Dialog per aggiunta/modifica banche con validazione
  - Lista banche con dettagli visibili (Titolare, IBAN, SWIFT, badge valuta)
  - Endpoint API: GET/POST/PUT/DELETE `/api/config/banks`
  - Test backend completi: `/app/backend/tests/test_banks_api.py`
- **Fix: Traduzioni Complete in Albanese**:
  - Aggiunte ~60 nuove traduzioni mancanti in LanguageContext.js
  - Dashboard: VLERA E STOQEVE, SHITJET 6M, BLERJET 6M, MARZHI 6M, VEPRIME TË SHPEJTA
  - Sezioni: STOKU SIPAS MAGAZINËS, BLERJET SIPAS FURNITORIT, SHITJET VS BLERJET
  - Pagina Arka: Titolo "ARKA" invece di "CASSA_TITLE"
- **Backend Stabilizzato**: Backend funzionante senza errori "Bad Gateway"

### v4.6 (Data: 2026-03-11)
- **Fix Tab Mobile Cantiere**: Tab ora scrollabili orizzontalmente, niente più testo sovrapposto
- **Feature: Modifica Cantiere**: Aggiunto pulsante e dialog per modificare informazioni cantiere direttamente dalla pagina dettaglio
- **Fix Backend ObjectId**: Corretto errore serializzazione nel report mensile
- **Miglioramento Gestione Errori**: Messaggi specifici per 401/403, interceptor axios migliorato

### v4.5 (Data: 2026-03-11)
- **Feature: Integrazione Google Maps**:
  - Pagina "Mappa Presenze GPS" completamente riscritta con Google Maps
  - Visualizzazione marker operai attivi (verde) con posizione GPS check-in
  - Visualizzazione marker cantieri (blu) con coordinate
  - InfoWindow con dettagli: nome, orario check-in, ore lavorate, distanza dal cantiere
  - Filtri per mostrare/nascondere Operai o Cantieri
  - Auto-zoom per includere tutti i marker
  - Aggiornamento automatico ogni 30 secondi
  - Marker "La mia posizione" con pulsante centratura
  - Selezione posizione GPS nel form nuovo cantiere
- **Fix: Layout Mobile Fatture Acquisto**:
  - Ristrutturato layout articoli per essere responsive
  - Sezione destinazioni con flex wrap

### v4.4 (Data: 2026-03-11)
- **Feature: Notifiche Push PWA**:
  - Backend: Endpoint VAPID key, subscribe/unsubscribe, test notification
  - Backend: Job schedulato ogni mattina (08:00) per controllare scadenze e inviare notifiche
  - Notifiche automatiche per:
    - Fatture vendita in scadenza domani
    - Fatture acquisto/fornitori in scadenza domani
    - Rate appartamenti tra 3 giorni
    - Documenti dipendenti tra 7 giorni
  - Frontend: Hook `usePushNotifications` aggiornato con registrazione automatica subscription
  - Frontend: Nuova sezione "Notifiche Push" in Impostazioni → Integrazioni
  - Service Worker già configurato per ricevere e mostrare notifiche

### v4.3 (Data: 2026-03-11)
- **Feature: Template Fattura Albanese (FATURE TATIMORE)**:
  - Nuovo endpoint `/api/fatture/{id}/export/pdf-albanese` per fatture vendita
  - Nuovo endpoint `/api/fatture-acquisto/{id}/export/pdf-albanese` per fatture acquisto
  - Layout conforme allo standard albanese con:
    - Header: Logo + "FATURE TATIMORE SHITJE/BLERJE"
    - Box SHITESI (venditore), BLERESI (acquirente), TRANSPORTUESI
    - Tabella articoli: NR, Kodi, Pershkrimi, Njesi, Sasia, Cmimi pa TVSH, Vlefta pa/me TVSH
    - TOTALI in EUR e LEK con tasso di cambio
    - Sezione firme: BLERESI, TRANSPORTUESI, SHITESI
    - Codici fiscali: Vendi ushtrimit, Operatori, NSLF, NIVF
    - Sezione banche automatica in fondo (da configurazione)
  - Pulsante export PDF albanese nella lista fatture
- **Feature: Gestione Banche Aziendali**:
  - Nuova sezione in Impostazioni → tab "Banche"
  - CRUD completo per conti bancari (nome banca, conto LEK/EUR, IBAN LEK/EUR)
  - Banche configurate incluse automaticamente nei PDF fatture albanesi
  - Endpoint: GET/POST/PUT/DELETE `/api/config/banks`

### v4.2 (Data: 2026-03-11)
- **Feature: Integrazione Google Calendar**:
  - OAuth 2.0 flow completo per connessione account Google
  - Sincronizzazione automatica scadenze:
    - Fatture da incassare (scadenza pagamento)
    - Fatture acquisto da pagare
    - Rate appartamenti non pagate
    - Documenti dipendenti in scadenza
  - UI in Impostazioni → tab "Integrazioni"
  - Pulsante connessione/disconnessione
  - Sincronizzazione manuale con risultati dettagliati
  - Eventi creati come "tutto il giorno" con promemoria automatici

### v4.1 (Data: 2026-03-11)
- **Feature: Modulo Varianti di Cantiere (Lavori Extra)**:
  - CRUD completo per varianti con stati (Bozza, In Attesa, Approvata, Rifiutata, Eseguita)
  - **Firma digitale cliente** su smartphone/tablet (canvas touch)
  - **Ricarico automatico 20%** sui materiali
  - **Ritenuta di garanzia 5-10%** configurabile
  - Separazione Budget Contratto vs Totale Varianti
  - Generazione fattura automatica da variante firmata
  - Dashboard riepilogo varianti in tempo reale
- **Feature: DDA (Diario Digitale Avanzato)**:
  - Registrazione giornaliera meteo e temperatura
  - Tracciamento mezzi utilizzati (ore, carburante)
  - Segnalazione problemi giornalieri
  - Statistiche aggregate (ore mezzi, carburante totale)

### v4.0 (Data: 2026-03-11)
- **Feature: Gestione HR Dipendenti**:
  - **Pagina Dettaglio Dipendente** (`/users/:id`): Nuova pagina con profilo completo
  - **4 Cards Riepilogative**: Documenti, Anticipi, Bonus, Saldo Bonus/Anticipi
  - **Tab Documenti**: 
    - Upload documenti (passaporto, permesso soggiorno, patente, certificazioni, etc.)
    - Data scadenza con badge automatici (Valido/In scadenza/Scaduto)
    - 8 categorie predefinite
  - **Tab Anticipi Stipendio**:
    - Erogazione anticipi con scelta metodo (contanti/banca)
    - Selezione banca specifica per bonifici
    - **Registrazione automatica USCITA in Cassa**
    - Tracciamento stato recupero in busta paga
  - **Tab Bonus e Premi**:
    - Assegnazione bonus con 6 tipi (premio produzione, presenza, trasferta, etc.)
    - Collegamento opzionale a cantiere specifico
    - Tracciamento inclusione in busta paga
  - **Navigazione**: Click su card utente -> pagina dettaglio
- **Backend**: 
  - Nuovi endpoint `/api/documenti-dipendente`, `/api/anticipi`, `/api/bonus`
  - Collezioni MongoDB: `documenti_dipendente`, `anticipi`, `bonus_dipendenti`
  - Endpoint cron per check scadenze documenti

### v3.9 (Data: 2026-03-10)
- Fatture Acquisto -> Cassa: Dialog registrazione pagamento fornitore
- Stipendi -> Cassa con Split Banca/Contanti
- Scadenzario Pagamenti (nuova pagina `/scadenzario`)
- Dashboard Finanziario Cantiere
- Costi Fissi -> Cassa
- Export Contabilità (CSV movimenti, Prima Nota)

### v3.8 (Data: 2026-03-10)
- Nuova Sezione Cassa Completa con gestione multi-valuta EUR/LEK
- Tab Permute/Klering
- Tab Report Finanziario con grafici
- Gestione Multi-Banca (6 banche supportate)
- Pagamento Fatture Automatico in Cassa

### v3.7 (Data: 2026-03-10)
- Sezione Preventivi Completa
- Gestione Clienti
- IVA 20% Default

### v3.6-v3.0 (Precedenti)
- Formato Fatture PDF Professionale
- Auto-aggiunta Prodotti al Catalogo
- Generazione Bozza Fattura da Cantiere
- Fornitori, Magazzini, Fatture Acquisto
- Dashboard Finanziaria con Grafici
- Costi Fissi, Buste Paga, Report Presenze

---

## API Endpoints Principali

### HR/Dipendenti (v4.0)
- `GET/POST /api/documenti-dipendente` - Gestione documenti dipendenti
- `GET /api/documenti-dipendente/in-scadenza` - Documenti in scadenza
- `GET /api/categorie-documenti` - Categorie disponibili
- `GET/POST /api/anticipi` - Gestione anticipi stipendio
- `GET /api/anticipi/da-recuperare/{user_id}` - Anticipi non recuperati
- `PUT /api/anticipi/{id}/conferma-dipendente` - Conferma ricezione
- `GET/POST /api/bonus` - Gestione bonus
- `GET /api/bonus/da-includere/{user_id}` - Bonus non inclusi in payslip
- `GET /api/tipi-bonus` - Tipi di bonus disponibili
- `POST /api/cron/check-scadenze-documenti` - Check scadenze e creazione alert

### Cassa/Finanza
- `GET/POST /api/cassa/movimenti` - Movimenti cassa
- `GET /api/cassa/saldo` - Saldi per valuta/metodo/banca
- `GET /api/cassa/report` - Report aggregati per grafici
- `GET /api/scadenzario` - Crediti, debiti, stipendi da pagare

### Fatturazione
- `POST /fatture/{id}/registra-pagamento` - Pagamento fatture vendita
- `POST /fatture-acquisto/{id}/registra-pagamento` - Pagamento fatture acquisto
- `POST /buste-paga/{id}/paga` - Pagamento stipendi con split

---

## Database Collections
- `users` - Utenti e credenziali
- `cantieri` - Cantieri/progetti
- `fatture` - Fatture di vendita
- `fatture_acquisto` - Fatture di acquisto
- `fornitori` - Fornitori
- `prodotti` - Catalogo prodotti
- `magazzini` - Magazzini e stock
- `preventivi` - Preventivi
- `clienti` - Clienti
- `cassa_movimenti` - Movimenti cassa (EUR/LEK, contanti/banca)
- `permute` - Permute/Klering con proprietà
- `documenti_dipendente` - Documenti dei dipendenti (NEW v4.0)
- `anticipi` - Anticipi stipendio (NEW v4.0)
- `bonus_dipendenti` - Bonus e premi (NEW v4.0)

---

## Backlog Prioritizzato

### P0 - Critici
- [x] **Refactoring server.py** - FASE 1-3 IN CORSO
  - ✅ Struttura modulare creata: `/app/backend/core/`, `/app/backend/models/`, `/app/backend/routers/`
  - ✅ Core utilities estratti (config, database, security)
  - ✅ Modelli Pydantic estratti (608 righe)
  - ✅ Router auth.py e hr.py estratti (440 righe)
  - ✅ Router cantieri.py estratto (6 routes CRUD) - NEW 2026-03-11
  - 🔄 Fase 3 in corso: migrazione altri router (fatture, cassa, inventory)
  - ⏳ Fase 4-5: integrazione e switch a main.py

- [x] **Feature: Check-in GPS Cantiere** - COMPLETATO 2026-03-11
  - ✅ Backend: Endpoint check-in/check-out con validazione GPS
  - ✅ Frontend: CheckInComponent per operai con stati (ready/active/completed)
  - ✅ Frontend: CheckInMapPage per dirigenti con monitoraggio presenze
  - ✅ Calcolo distanza Haversine con tolleranza 500m
  - ✅ Warning per check-in lontani dal cantiere
  - ✅ Creazione automatica record presenze al check-out
  - ✅ Testing agent: 100% pass rate

### P1 - Alta Priorità
- [x] **Bug**: Articoli preventivo non mostrati in dettaglio cantiere - RISOLTO 2026-03-11
- [x] **Bug**: ProdottoResponse cost_price validation error - RISOLTO 2026-03-11
- [x] **Feature: Miglioramento UI Documenti Dipendenti** - COMPLETATO 2026-03-11
  - ✅ Sezione "Documenti Obbligatori da Caricare" con segnaposto per documenti mancanti/scaduti
  - ✅ Click su documento mancante apre dialog pre-compilato con categoria e nome
  - ✅ Card completezza con percentuale e conteggio (validi/mancanti/scaduti)
  - ✅ Badge "Mancante" e "Scaduto" per documenti non conformi
  - ✅ Testing agent: 100% pass rate

- [x] **Feature: Vendita Appartamenti con Rate** - COMPLETATO 2026-03-11
  - ✅ Dialog vendita completo: nome acquirente, prezzo, valuta, acconto, piano rate con date
  - ✅ Acconto registrato automaticamente in cassa al momento della vendita
  - ✅ Pulsante "Segna Pagata" per ogni rata con registrazione automatica in cassa
  - ✅ Vista riepilogativa: totale incassato, da incassare, lista rate con stati
  - ✅ Scadenzario tab "Permute" con badge colorati (Da Pagare/In Scadenza/In Ritardo)
  - ✅ Alert automatico per rate scadute (integrato nel cron job)
  - ✅ Testing agent: 100% pass rate (8/8 backend + UI)

- [x] **Feature: Dashboard Margine Profitto Cantieri** - COMPLETATO 2026-03-11
  - ✅ Endpoint GET /api/stats/cantieri-profit-margin
  - ✅ Formula: (Budget + Varianti) - (Fatture Acquisto + Stipendi + Costi Fissi)
  - ✅ Dashboard con summary (ricavi, costi, margine totale, %)
  - ✅ Lista cantieri ordinata per margine con badge verde/rosso
  - ✅ Testing agent: 100% pass rate (9/9 pytest + UI)

- [x] **Feature: Gestione Subappalti (SAL)** - COMPLETATO 2026-03-11
  - ✅ Pagina /subappalti con CRUD completo
  - ✅ Creazione subappalto: nome, descrizione, importo contratto, date
  - ✅ Registrazione SAL (Stato Avanzamento Lavori): descrizione, %, importo
  - ✅ Vista lista con barra avanzamento, totale SAL, badge stato
  - ✅ Dialog dettaglio con storico SAL completo

- [x] **Feature: Export Fiscale Albania (TVSh)** - COMPLETATO 2026-03-11
  - ✅ Endpoint GET /api/export/fiscale-albania (JSON)
  - ✅ Endpoint GET /api/export/fiscale-albania/excel (download)
  - ✅ Tab "Fiscale" in ReportPage con riepilogo vendite/acquisti
  - ✅ Calcolo automatico TVSh vendite, TVSh credito, TVSh dovuta
  - ✅ Tabelle dettaglio fatture vendita e acquisto
  - ✅ Download Excel "Deklarata_TVSh" per dichiarazione fiscale

- [x] **Feature: PWA & Notifiche Push** - COMPLETATO 2026-03-11
  - ✅ Service Worker (sw.js) per offline mode e caching
  - ✅ Manifest.json per installazione PWA
  - ✅ Hook usePushNotifications per gestione permessi
  - ✅ Pulsante "Abilita notifiche" nel header

- [x] **Refactoring: Nuovi Router Modulari** - COMPLETATO 2026-03-11
  - ✅ routers/fatture.py (6 routes)
  - ✅ routers/fatture_acquisto.py (6 routes)
  - ✅ routers/cassa.py (6 routes)
  - Note: File creati, pronti per migrazione da server.py a main.py
- [x] **Feature: Alert Intelligenti Automatici** - COMPLETATO 2026-03-11
  - ✅ Budget cantiere > 80% → Alert ALTA PRIORITÀ "Budget quasi esaurito"
  - ✅ Fattura non pagata > 30 giorni → Alert ALTA PRIORITÀ "Cliente in ritardo"
  - ✅ Stock sotto minimo (5 unità) → Alert AVVISO "Stock in esaurimento"
  - ✅ Operaio assegnato senza check-in → Alert AVVISO "Operaio assente"
  - ✅ Endpoint CRON per controlli giornalieri automatici
  - ✅ Notifiche push al Direttore Generale
  - ✅ Pagina Alert aggiornata con nuove icone e tipi
- [x] **Feature: Preventivi Automatici con IA** - COMPLETATO 2026-03-11
  - ✅ Pulsante "Genera con IA" nella pagina Preventivi
  - ✅ Chat per descrivere lavoro in italiano/albanese
  - ✅ Analisi preventivi passati + catalogo prodotti + ore operai
  - ✅ Generazione automatica con materiali, quantità, prezzi e manodopera
  - ✅ Anteprima preventivo con totali IVA inclusa
  - ✅ Applicazione al form di creazione per modifiche pre-salvataggio
  - ✅ Testing agent: 100% pass rate
- [x] **Feature: Report Mensile Automatico** - COMPLETATO 2026-03-11
  - ✅ Endpoint /api/reports/monthly - Report base completo
  - ✅ Endpoint /api/reports/monthly/with-ai - Con 3 consigli IA
  - ✅ Endpoint /api/cron/monthly-report - Generazione automatica + notifiche
  - ✅ Endpoint /api/reports/monthly/{id}/pdf - Export PDF
  - ✅ Tab "Mensile" nella pagina Report con tutte le card
  - ✅ Ricavi mese vs precedente con variazione %
  - ✅ Cantiere più/meno redditizio con profitto
  - ✅ Top operaio del mese con ore lavorate
  - ✅ Fatture non pagate con totale e lista
  - ✅ Saldo cassa EUR e LEK
  - ✅ 3 consigli IA contestuali e azionabili
  - ✅ Testing agent: 100% pass rate
- [x] **Feature: Dossier Ispezione PDF** - COMPLETATO 2026-03-11
  - ✅ Endpoint /api/dossier-ispezione/dipendente/{id}/pdf - Singolo dipendente
  - ✅ Endpoint /api/dossier-ispezione/cantiere/{id}/pdf - Per cantiere
  - ✅ Endpoint /api/dossier-ispezione/azienda/pdf - Aziendale completo
  - ✅ PDF include: dati anagrafici, documenti con stato scadenza, ore 90gg
  - ✅ Pulsanti download su pagine Utenti, Dettaglio Utente, Dettaglio Cantiere
  - ✅ Testing agent: 100% pass rate
- [x] **Feature: Gestione Completezza Documenti** - COMPLETATO 2026-03-11
  - ✅ 16 categorie documenti pre-definite per Albania (7 obbligatorie)
  - ✅ Endpoint /api/documenti/completezza/{user_id} - Stato singolo dipendente
  - ✅ Endpoint /api/documenti/completezza-aziendale - Overview aziendale
  - ✅ Nuova pagina "Stato Documenti Ispezione" con dashboard
  - ✅ Card riepilogative: Pronti, Scaduti, Mancanti
  - ✅ Lista dipendenti con % completezza e stato
  - ✅ Link nel menu laterale (Documenti Ispezione)
- [ ] Diario Digitale Cantiere (DDA) - GIÀ COMPLETO (verificato)
- [ ] Dossier Ispezione PDF - per controlli albanesi
- [ ] Gestione Subappalti - SAL passivi, documentazione
- [ ] Alert proattivi budget cantiere

### P2 - Media Priorità
- [ ] Modulo Extra-Capitolato - varianti cliente
- [ ] Magazzino Virtuale - trasferimenti materiali
- [ ] Parsing fatture albanesi migliorato
- [ ] Email notifiche scadenze automatiche

### P3 - Future
- [ ] App mobile nativa
- [x] Integrazione Google Calendar - COMPLETATO 2026-03-11
- [x] GPS tracking operai - COMPLETATO (Check-in GPS)
- [x] Firma digitale documenti - COMPLETATO (Firma varianti)
- [ ] Integrazione WhatsApp Business
- [ ] Notifiche Push PWA (infrastruttura pronta)

---

## Technical Debt
- [x] **server.py refactoring**: Fase 1-2 completate, Fase 3 in corso
  - Nuova struttura: `/app/backend/{core,models,routers}/`
  - Documentazione: `/app/backend/REFACTORING.md`
- [ ] CantiereDetailPage.js: 1500+ righe
- [ ] CassaPage.js: 700+ righe
- [ ] Cleanup MissingMaterialsPage.js (obsoleto)

---

## Known Issues
- [RESOLVED] SelectItem empty string in bonus dialog - Fixed 2026-03-11
- [RESOLVED] ProdottoResponse cost_price validation error - Fixed 2026-03-11
- [RESOLVED] Traduzioni mancanti Dashboard/Arka - Fixed 2026-03-12
- [ ] Ambiente di sviluppo occasionalmente instabile - Migliorato, Bad Gateway rari
  - Causa originale: server.py con 11769 righe
  - Stato: Backend stabile al momento

---

## Next Priority Tasks

1. **P1 - Importazione PDF/Excel Fatture**
   - Verificare parsing automatico PDF fatture albanesi
   - Endpoint esistente: `/api/fatture-acquisto/upload`
   - Estendere se necessario per parsing OCR completo

2. **P2 - Migrazione a main.py** (bloccato da config supervisor READONLY)
   - Router modulari già creati
   - Supervisor usa ancora server.py
   - Permessi scrittura ottenuti ma migrazione rischiosa

3. **P2 - Parsing OCR Fatture Albanesi**
   - Estrazione automatica dati da PDF fatture fornitori
   - Già implementato parsing base per PDF con pdfplumber

4. **P3 - Integrazione WhatsApp Business**
   - Notifiche via WhatsApp per scadenze importanti
