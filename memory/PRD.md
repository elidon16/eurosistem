# EURO SISTEM - Product Requirements Document

## Panoramica del Progetto
Applicazione PWA per la gestione di cantieri di un'impresa di installazioni elettriche (EUROSISTEM).

**Stack Tecnologico:** React + FastAPI + MongoDB  
**Preview URL:** https://obra-manager-30.preview.emergentagent.com  
**Lingua UI:** Albanese (Shqip) - COMPLETATO

---

## Moduli Completati

### 1. Sistema di Autenticazione
- Login/Logout con JWT
- Ruoli: dirigente, supervisor, capo_cantiere, operaio, administrativ, finanze
- Protezione route basata su ruoli

### 2. Gestione Cantieri
- CRUD cantieri con geolocalizzazione
- Tracking progresso e stato
- Preventivi e fatturazione
- Dashboard margini profitto

### 3. Gestione Utenti (Përdoruesit) - AGGIORNATO 12/03/2026
- **Sistema Ruoli Completo**:
  - Drejtori (viola) - Direttore
  - Mbikëqyrësi (giallo) - Supervisore
  - Shefi i Kantierit (arancione) - Capo Cantiere
  - Punëtor (verde) - Operaio
  - Administrativ (blu) - Amministrativo
  - Financier (teal) - Finanze
- **Gestione Ruoli Custom**: Dialog "Menaxho Rolet" per aggiungere/eliminare ruoli personalizzati
- **Tipi Dipendente**: Teknik (cantiere) / Administrativ (ufficio)
- **Badge Colorati**: Ogni ruolo ha un colore distintivo
- **Gestione Eliminazione Utenti** (NUOVO):
  - Filtro stato utenti: Të gjithë / Aktivë / Joaktivë
  - Utenti attivi: pulsante "Çaktivizo" (soft delete - imposta active=false)
  - Utenti inattivi: pulsante "Fshi përgjithmonë" (eliminazione permanente)
  - Endpoint backend: DELETE /api/users/{id} (disattiva), DELETE /api/users/{id}/permanent (elimina)
- Gestione documenti e scadenze
- Sistema anticipi e bonus
- Pulsante "Dosja e Kompanisë" (ex Dossier Aziendale)

### 4. Modulo Automezzi (Automjetet)
- Gestione flotta veicoli
- Tabs: Info, Tagliando, Sigurim, Kolaudim, Gjoba, Riparazioni, Karburante
- Selezione valuta EUR/LEK per tutti i costi
- Integrazione costi con Faturat e Blerjes
- Notifiche scadenze automatiche

### 5. Modulo Attrezzature (Pajisjet)
- Gestione inventario attrezzature
- Tabs: Info, Assegnazione, Manutenzione, Riparazioni
- Toggle manutenzione programmata
- Assegnazione a cantieri con storico
- Integrazione costi con Faturat e Blerjes

### 6. Modulo Paghe Administrative
- Generazione paghe mensili per personale Administrativ
- Tracking stato pagamenti (Paguar/Pa Paguar)
- Integrazione con Shpenzime Operative
- Pagina dedicata /pagat-administrative

### 7. Sistema Notifiche Smart
- Cron job per controllo scadenze
- Notifiche per: assicurazione, revisione, manutenzione
- Timing: 30gg, 7gg, 3gg, 2gg, 1gg, scaduto
- Badge contatore in sidebar

### 8. Redesign iOS (Light/Dark Mode)
- Palette colori iOS completa
- ThemeContext per gestione tema
- Toggle in sidebar header
- Light: #F2F2F7 background, #FFFFFF cards, #000000 text
- Dark: #000000 background, #1C1C1E cards, #FFFFFF text
- Accent: #FF6B00 (brand orange)

### 9. Localizzazione Albanese - COMPLETATO
- Rimosse TUTTE le stringhe italiane/inglesi
- LanguageContext.js con ~300 traduzioni
- Tutte le pagine in albanese
- Tutti i componenti in albanese

---

## Completato Questa Sessione (12-13/03/2026)

### Sistema Paghe e Presenze Ridisegnato - COMPLETATO
- ✅ **Configurazione Orario**: 08:00-12:00 + 13:00-16:00 = 7h standard, straordinari +25%
- ✅ **Backend**: `/api/work-schedule` - configurazione orario
- ✅ **Backend**: `/api/attendance/dashboard` - dashboard real-time (oggi/mese/per cantiere)
- ✅ **Backend**: `/api/attendance/worker/{id}` - dettagli presenze singolo lavoratore
- ✅ **Backend**: `/api/report/labor-budget` - confronto budget vs costo reale per cantiere
- ✅ **Backend**: `/api/report/monthly-payroll` - report mensile diviso cantieri/amministrativo
- ✅ **Backend**: `/api/leave-requests` CRUD - gestione richieste ferie/permessi
- ✅ **Backend**: `/api/leave-calendar` - calendario ferie approvate
- ✅ **Backend**: `/api/certificates/expiring` - certificati in scadenza 30 giorni
- ✅ **Frontend**: `AttendanceDashboardPage.js` - Dashboard con:
  - 5 card statistiche (attivi, completati, assenti, avvisi, costo oggi)
  - Statistiche mensili (ore totali, straordinari, costo, giorni)
  - Tab "Përmbledhje" con grafico budget vs actual
  - Tab "Budget vs Aktual" con tabella dettagliata
  - Tab "Per Kantier" con card per cantiere
  - Tab "Paralajmërime" con avvisi e assenti
- ✅ **Frontend**: `LeaveManagementPage.js` - Gestione ferie con:
  - Lista richieste con filtri (mese, stato)
  - Dialog nuova richiesta (tipo, date, note)
  - Approvazione/rifiuto per admin
  - Calendario visivo delle ferie
- ✅ **Menu**: Voci "Dashboard Presenze" e "Pushimet" in Operativ
- ✅ **Checkout GPS**: Calcola automaticamente straordinari e costi nel cantiere
- ✅ **Test**: 100% backend (13/13), 100% frontend

### Integrazione Cloudinary per Foto e Documenti - COMPLETATO
- ✅ **Backend**: Endpoint `/api/cloudinary/signature` - genera firma sicura per upload
- ✅ **Backend**: Endpoint `/api/cloudinary/upload-complete` - registra upload nel DB
- ✅ **Backend**: Endpoint `/api/cloudinary/media/{entity_type}/{entity_id}` - ottiene media per entità
- ✅ **Backend**: Endpoint DELETE `/api/cloudinary/media/{upload_id}` - elimina media
- ✅ **Frontend Componenti**: `CloudinaryUpload.js` con:
  - `PhotoUploader` - upload multiplo foto con progress
  - `DocumentUploader` - upload documento con descrizione
  - `ProfilePhotoUploader` - upload foto profilo (cerchio cliccabile)
  - `PhotoGallery` - galleria foto con lightbox e delete
  - `DocumentList` - lista documenti scaricabili
- ✅ **CantiereDetailPage**: Nuova tab "FOTO" con:
  - Sezione "Galeria e Fotove" per foto avanzamento lavori
  - Sezione "Dokumentet e Kantierit" per contratti/permessi
- ✅ **VehicleDetailPage**: Nuova tab "Foto/Dok" con:
  - Foto veicolo nell'header (cliccabile per upload)
  - Sezione "Foto të Makinës"
  - Sezione "Dokumentet (Sigurimi, Regjistrimi, etj.)"
- ✅ **UserDetailPage**: `ProfilePhotoUploader` per foto profilo lavoratori
- ✅ **VehiclesPage**: Mostra foto veicolo nella card se presente
- ✅ **Organizzazione Cloudinary**: Cartelle /cantieri/{id}, /lavoratori/{id}, /veicoli/{id}, /documenti/
- ✅ **Test**: 100% backend (14/14), 100% frontend

### Sistema Cambio Valuta EUR/LEK (Kursi i Këmbimit) - COMPLETATO
- ✅ **Backend**: Endpoint `/api/exchange-rate/current` - tasso corrente da exchangerate-api.com
- ✅ **Backend**: Endpoint `/api/exchange-rate/history` - storico ultimi 30 giorni
- ✅ **Backend**: Endpoint `/api/exchange-rate/convert` - convertitore EUR/LEK bidirezionale
- ✅ **Backend**: Endpoint `/api/exchange-rate/refresh` - aggiornamento manuale (protetto da ruolo)
- ✅ **Backend**: Cron job giornaliero alle 06:00 per aggiornamento automatico
- ✅ **Frontend**: Nuova pagina `/exchange-rate` (`ExchangeRatePage.js`)
  - Tasso corrente con indicatore di trend
  - Grafico storico 30 giorni (LineChart)
  - Calcolatore di conversione bidirezionale
- ✅ **Menu**: Voce "Kursi i Këmbimit" aggiunta sotto Financiar
- ✅ **Integrazione in tutte le pagine con importi**:
  - `InvoicesPage.js` - fetchExchangeRate da API
  - `PurchaseInvoicesPage.js` - fetchExchangeRate + visualizzazione conversione nei totali
  - `PreventiviPage.js` - fetchExchangeRate da API
  - `CassaPage.js` - fetchExchangeRate da API
  - `PayrollPage.js` - fetchExchangeRate da API
  - `SubappaltiPage.js` - fetchExchangeRate da API
  - `SpeseAmministrativePage.js` - usa tasso API reale
- ✅ **Componente Riutilizzabile**: `CurrencyInput.js` con hook useExchangeRate, convertCurrency, formatCurrency, DualCurrencyDisplay
- ✅ **Test**: 100% backend, 100% frontend

### Modulo Spese Amministrative Riprogettato - COMPLETATO
- ✅ **Tab LISTA**: Tabella spese con filtri (mese, anno, categoria), azioni modifica/elimina
- ✅ **Tab RAPORTE**: 
  - Report Mensile (raggruppato per categoria) con PDF export
  - Report Annuale (tabella 12 mesi) con PDF export
  - Report per Categoria (storico completo)
- ✅ **Tab GRAFIKE**: Grafico a barre ultimi 6 mesi per categoria (Qira, Sigurime, Tatime, Tjera)
- ✅ **Dashboard Cards**: Mese corrente, mese precedente, variazione %, totale filtrato
- ✅ **Test**: 100% backend (18/18), 100% frontend

### Gestione Eliminazione Utenti - COMPLETATO
- ✅ **Backend**: Endpoint DELETE /api/users/{id}/permanent per eliminazione definitiva
- ✅ **Backend**: Endpoint DELETE /api/users/{id} per disattivazione (soft delete)
- ✅ **Frontend**: Filtro stato utenti (Të gjithë / Aktivë / Joaktivë)
- ✅ **Frontend**: Pulsante "Çaktivizo" (icona UserMinus arancione) per utenti attivi
- ✅ **Frontend**: Pulsante "Fshi përgjithmonë" (icona Trash2 rossa) per utenti inattivi
- ✅ **UI**: Card utenti inattivi con opacità ridotta e badge "Joaktiv"
- ✅ **Mobile**: Layout responsive verificato
- ✅ **Test**: Flusso completo testato (creazione → disattivazione → eliminazione permanente)

### Test 3 Action Richieste
- ✅ **Action 1 - Flusso Carburante**: Verificato integrazione costi rifornimento in cantiere_materials
- ✅ **Action 2 - Flusso Paghe**: Backend completo, costi integrati in "Raporti i Kostove" (€1,500.00 per Ana Sekretare)
- ✅ **Action 3 - Sistema Notifiche**: Scheduler attivo con 4 job (daily_alerts_morning/afternoon, monthly_report, deadline_push_notifications)

### Audit Lingua Albanese - COMPLETO
- ✅ Pulizia completa lingua - solo albanese
- ✅ Dashboard tradotto: "Marzhi i Fitimit të Kantiereve", "Të Ardhura Totale", "Kostot Totale", etc.
- ✅ Layout grid 2x2 per cards metriche
- ✅ Rinominato FixedCostsPage.js → ShpenzimeAdministrativePage.js
- ✅ Date locale it-IT → sq-AL
- ✅ Componenti tradotti (CheckIn, DDA, Varianti)
- ✅ AlertsPage.js: "Alta Priorità" → "Prioritet i Lartë", "Avvisi" → "Paralajmërime"
- ✅ CostReportPage.js: "Reale" → "Aktuale", "Dettaglio" → "Detaje"
- ✅ Backend alerts tradotti: "Avanzamento mancante" → "Përparim i munguar", "Cantiere sopra budget" → "Kantier mbi buxhet"
- ✅ Database alerts aggiornati in albanese

### Audit Finale Lingua - SECONDA PASSATA (12/03/2026)
- ✅ ReportPage.js: "Distribuzione Costi" → "Shpërndarja e Kostove", "Manodopera" → "Puna e Dorës"
- ✅ ReportPage.js: "Nome" → "Emri", "Avanzamento" → "Përparimi", "Cliente" → "Klienti", "Fornitore" → "Furnitori"
- ✅ PayrollPage.js: "Importo Bonifico Bancario" → "Shuma Transfertë Bankare", "Importo Contanti" → "Shuma Cash"
- ✅ PayrollPage.js: "Totale da pagare" → "Totali për të paguar", "Data Pagamento" → "Data e Pagesës"
- ✅ ProductsPage.js: "Nuovo Prodotto" → "Produkt i Ri", "Prezzo Costo" → "Çmimi Kosto", "Prezzo Vendita" → "Çmimi Shitje"
- ✅ ProductsPage.js: "Tutte le categorie" → "Të gjitha kategoritë", "Unità" → "Njësia", "Costo" → "Kosto", "Margine" → "Marzhi"
- ✅ CassaPage.js: "Prezzo Totale" → "Çmimi Total", "Acconto" → "Paradhënie", "Da rateizzare" → "Për këste"
- ✅ CassaPage.js: "Totale Incassato" → "Totali i Arkëtuar", "Da Incassare" → "Për të Arkëtuar"
- ✅ CassaPage.js: "Piano Rate" → "Plani i Kësteve", "Numero Rate" → "Numri i Kësteve", "Data Prima Rata" → "Data e Këstit të Parë"
- ✅ CassaPage.js: "Frequenza" (Mensile/Bimestrale/Trimestrale) → "Frekuenca" (Mujore/Dymujore/Tremujore)
- ✅ CassaPage.js: "Metodo di Pagamento" → "Mënyra e Pagesës", "Saldi Banche" → "Balanca Bankave"
- ✅ CassaPage.js: "Valore Totale Permute" → "Vlera Totale Permute", "Già Venduto" → "Shitur Tashmë"
- ✅ CassaPage.js: "Progresso Incasso" → "Përparimi i Arkëtimit"
- ✅ SettingsPage.js: "Versione" → "Versioni", "Nome" → "Emri", "Ambiente" → "Mjedisi", "Supporto" → "Mbështetja"
- ✅ SettingsPage.js: "Nome Azienda" → "Emri i Kompanisë"
- ✅ InvoicesPage.js: "Data" → "Datë"
- ✅ PreventiviPage.js: "Totale" → "Totali", "Durata stimata" → "Kohëzgjatja e parashikuar"

### Audit UI/UX Mobile - COMPLETO
- ✅ Risolto overflow orizzontale su CantieriPage.js
- ✅ Risolto overflow orizzontale su AlertsPage.js
- ✅ Verificato mobile viewport (375x667) su tutte le pagine principali:
  - Dashboard: OK
  - Cantieri: OK
  - Users con dialog: OK (scroll funzionante)
  - Cost Report: OK
  - Alerts: OK
  - Vehicles: OK
- ✅ Tradotte ulteriori stringhe italiane:
  - CantieriPage: "Posizione GPS" → "Pozicioni GPS"
  - CheckInMapPage: "La tua posizione" → "Pozicioni juaj"
  - ReportPage: "Dettaglio Vendite/Acquisti" → "Detajet e Shitjeve/Blerjeve"
  - SettingsPage: "elementi sincronizzati" → "elemente të sinkronizuara"
- ✅ Dialog scrollabili su mobile con overflow-y-auto

### Integrazione Report Costi
- ✅ Aggiunto campo `operative_costs` nel backend /api/reports/costs
- ✅ Frontend mostra "Pagat Administrative" nel breakdown costi

### Sistema Gestione Ruoli
- ✅ Aggiunti ruoli: Administrativ, Drejtori, Financier
- ✅ Dialog "Menaxho Rolet" per gestire ruoli custom
- ✅ Badge colorati per ogni ruolo
- ✅ Icone diverse per tipo ruolo
- ✅ Tradotto "Dossier Aziendale" → "Dosja e Kompanisë"

### Sistema AI MEGA - Parte 2 - COMPLETATO (13/03/2026)
- ✅ **Comandi Vocali (OpenAI Whisper)**:
  - Endpoint `POST /api/ai/voice-command`
  - Supporta formati: mp3, wav, webm, m4a, mp4 (max 25MB)
  - Trascrizione audio → GPT-5.2 per risposta intelligente
  - Rilevamento intent: QUERY, ACTION, NAVIGATE, OTHER
  - Storico in collection `ai_voice_history`
- ✅ **Computer Vision (GPT-5.2 Vision)**:
  - Endpoint `POST /api/ai/analyze-image` (URL/base64)
  - Endpoint `POST /api/ai/analyze-image-upload` (file upload)
  - 5 tipi di analisi: general, safety, materials, progress, damage
  - Supporta: JPEG, PNG, WebP (max 10MB)
  - Output: analysis, detected_objects, recommendations, safety_issues
  - Storico in collection `ai_image_analysis`
- ✅ **Auto Preventivi Elettrici**:
  - Endpoint `POST /api/ai/auto-preventivo`
  - Input: project_description, project_type (residential/commercial/industrial), area_sqm, rooms_count, budget_limit, special_requirements
  - Output: items list (materiale/punë), subtotals, total, estimated_days, ai_recommendations
  - Storico in collection `ai_preventivi`
  - Endpoint `GET /api/ai/preventivi-history`
- ✅ **Frontend**: Nuova pagina `/ai-advanced` con 3 tab
  - Tab "Komandat me Zë": Registrazione microfono, trascrizione, risposta AI
  - Tab "Analiza Imazheve": Upload foto, selezione tipo analisi, risultati strutturati
  - Tab "Auto Preventivo": Form progetto, generazione preventivo con dettaglio materiali/manodopera
- ✅ **Menu**: Voce "AI Avancuar" aggiunta in sezione "Sistemi"
- ✅ **Test**: 100% backend (13/13), 100% frontend UI

### Sistema di Apprendimento Preventivi - COMPLETATO (13/03/2026)
- ✅ **Sistema di Conferma Preventivi**:
  - Endpoint `POST /api/ai/preventivo/confirm/{id}` - conferma con costi reali
  - Calcolo automatico accuracy % tra preventivo e costo reale
  - Estrazione e memorizzazione prezzi materiali per apprendimento
  - Memorizzazione tariffe orarie medie per tipo progetto
- ✅ **Database Prezzi Storici**:
  - Collection `price_history` per prezzi materiali verificati
  - Collection `labor_rates_history` per tariffe manodopera
  - Endpoint `GET /api/ai/price-history` per consultare prezzi
- ✅ **Statistiche Accuratezza**:
  - Endpoint `GET /api/ai/preventivi-accuracy` per stats globali
  - Breakdown per tipo progetto (residential/commercial/industrial)
  - Trend di miglioramento nel tempo
- ✅ **Preventivo Intelligente (Smart Mode)**:
  - Endpoint `POST /api/ai/auto-preventivo-smart`
  - Usa prezzi storici verificati per stime più accurate
  - Calcola tariffa oraria media dai progetti precedenti
  - Toggle "Modaliteti Inteligjent" nella UI
- ✅ **Frontend**: Nuova pagina `/preventivi-smart`
  - Tab "Storiku": Lista preventivi con stato (draft/confirmed)
  - Tab "Saktësia": Grafici accuratezza per tipo progetto
  - Tab "Çmimet e Mësuara": Tabella prezzi storici
  - Dialog conferma con calcolo accuracy in tempo reale
- ✅ **Menu**: Voce "Preventiva Inteligjente" in sezione "Sistemi"

### Sistema AI MEGA - Parte 4 - COMPLETATO (13/03/2026)
- ✅ **Dashboard AI con KPI Predittivi** (`/ai-dashboard`):
  - Endpoint `GET /api/ai/dashboard` con metriche finanziarie, operative e certificati
  - KPI Cards: Të Ardhura Mujore, Fitim Bruto, Kantiere Aktive, Punëtorë Sot
  - Analiza AI e Ditës: insights giornalieri generati da GPT-5.2
  - Parashikimet AI: previsioni revenue, completion, cash flow, staffing
  - Integrazione con scadenze certificati
- ✅ **Alert Predittivi**:
  - Endpoint `GET /api/ai/predictive-alerts`
  - Rileva rischi budget overrun nei cantieri
  - Alert scadenza certificati con priorità (critical/high/medium)
  - Analisi trend costi manodopera
- ✅ **Report Settimanali AI**:
  - Endpoint `GET /api/ai/weekly-report`
  - Genera report completo con metriche e analisi AI
  - Salvataggio automatico in collection `ai_reports`
- ✅ **Sistema Gestione Certificati** (`/certificates`):
  - Endpoint CRUD completo per certificati lavoratori e veicoli
  - 8 tipi certificati lavoratori: Vizita Mjekësore, Kursi Sigurisë, Ndihma e Parë, etc.
  - 4 tipi certificati veicoli: Sigurimi, Kolaudimi, Taksa, Mirëmbajtja
  - Dashboard scadenze con categorizzazione: Skaduar, Kritike, Warning, Upcoming
  - Filtri per entità, status, ricerca
  - Dialog aggiunta con selezione entità e tipo certificato
- ✅ **Database Certificati**:
  - Collection `certificates` con tracking completo
  - Supporto per status: active, expired, renewed
  - Collegamento automatico a workers e vehicles
- ✅ **Menu**: "AI Dashboard" in Sistemi, "Certifikatat" in Operativ
- ✅ **Test**: 100% backend (11/11), 100% frontend UI

### GPS Tracking & Smart Notifications - COMPLETATO (13/03/2026)
- ✅ **GPS Tracking Veicoli** (`/vehicle-gps`):
  - Endpoint `POST /api/vehicles/{id}/gps` - aggiornamento posizione
  - Endpoint `GET /api/vehicles/gps/all` - tutte le posizioni attuali
  - Endpoint `GET /api/vehicles/{id}/gps/history` - storico GPS con statistiche
  - Endpoint `GET /api/vehicles/gps/trips/today` - riepilogo viaggi giornalieri
  - Status automatico: moving (>5km/h), idle (motore acceso), stopped, offline (>10min senza update)
  - Collection `vehicle_gps_history` per storico posizioni
  - UI: status cards, lista veicoli, dettagli con mappa Google Maps, statistiche 24h
- ✅ **Smart Notifications** (`/smart-notifications`):
  - Sistema notifiche intelligenti con priorità (critical/high/medium/low)
  - Endpoint `GET /api/smart-notifications` - lista con filtri
  - Endpoint `PUT /api/smart-notifications/{id}/read` - segna come letta
  - Endpoint `GET /api/smart-notifications/summary` - conteggi per priorità/tipo
  - Endpoint `POST /api/smart-alerts/check` - trigger controllo alert
  - Collection `smart_notifications` per memorizzazione
- ✅ **Alert Automatici**:
  - Certificati in scadenza (7 giorni)
  - Manutenzione veicoli (14 giorni)
  - Budget overrun cantieri (>90%)
  - Movimenti veicoli fuori orario (notturni)
  - De-duplicazione alert per data
- ✅ **Menu**: "GPS Automjetesh" in Operativ, "Njoftimet Inteligjente" in Sistemi
- ✅ **Test**: 100% backend (13/13), 100% frontend UI

---

## Credenziali Test
- **Dirigente:** username=`dirigente`, password=`dirigente123`
- **Operaio:** email=`mario.rossi@eurosistem.com`, password=`string`

---

## Backlog / Future Tasks

### P0 - Completato ✅
- ✅ **AI MEGA Parte 1**: Chatbot AI, Report finanziari e cantieri
- ✅ **AI MEGA Parte 2**: Computer Vision, Comandi Vocali, Preventivi automatici
- ✅ **AI MEGA Parte 3**: Sistema di apprendimento preventivi (Smart Mode)
- ✅ **AI MEGA Parte 4**: Dashboard AI, Gestione Certificati/Scadenze
- ✅ **GPS + Notifiche**: GPS Tracking Veicoli + Notifiche Intelligenti Push

### P1 - Priorità Alta
- Refactoring backend monolite (server.py > 17.200 righe) - CRITICO per stabilità
- Verifica integrazione costi tra tutti i moduli

### P2 - Priorità Media
- App mobile per operai (check-in/out)
- Export Excel per report AI
- Invio automatico email report (integrazione Resend)
- Generazione buste paga PDF
- Dashboard statistiche avanzate
- Sistema permessi granulare per ruoli

### P3 - Priorità Bassa
- App mobile nativa completa
- Integrazione WhatsApp Business
- OCR parsing fatture
- Import fatture da PDF/Excel

---

## Note Tecniche

### Database
- Collection: users, cantieri, vehicles, equipment, paghe, fattura_blerje, fixed_costs, alerts, spese_amministrative, exchange_rates, ai_chat_history, ai_voice_history, ai_image_analysis, ai_preventivi, price_history, labor_rates_history, certificates, ai_reports, vehicle_gps_history, smart_notifications
- Password field: `password_hash` (bcrypt)
- DB_NAME: `test_database`

### Backend Monolite
- File: /app/backend/server.py (~15.700 righe)
- ATTENZIONE: Fragile, riavviare dopo modifiche e verificare log

### Ambiente
- Frontend: porta 3000
- Backend: porta 8001
- Tutti gli endpoint API prefissati con /api

### API Esterne
- Exchange Rate: exchangerate-api.com (chiave in EXCHANGE_RATE_API_KEY)
- OpenAI: GPT-5.2 (text/vision), Whisper (STT) via EMERGENT_LLM_KEY
- Cloudinary: Media storage (chiavi in .env)
