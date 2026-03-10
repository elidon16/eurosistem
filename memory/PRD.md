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

## API Endpoints
- `/api/auth/*` - Autenticazione
- `/api/users/*` - Gestione utenti
- `/api/cantieri/*` - Gestione cantieri con preventivi
- `/api/avanzamenti/*` - Avanzamenti lavori
- `/api/materiali/*` - Materiali
- `/api/presenze/*` - Presenze
- `/api/assegnazioni/*` - Assegnazioni giornaliere (con hours_worked, PUT per modifica)
- `/api/fatture/*` - Fatturazione vendita (tipo F/F.V, con manodopera, export PDF/Excel)
- `/api/fornitori/*` - Gestione fornitori (CRUD completo)
- `/api/magazzini/*` - Gestione magazzini con responsabili e stock
- `/api/fatture-acquisto/*` - Fatture acquisto con distribuzione articoli
- `/api/stock/*` - Gestione stock e trasferimenti
- `/api/documenti/*` - Documenti cantiere
- `/api/fixed-costs/*` - Costi fissi aziendali (con fornitore e info fattura)
- `/api/cost-categories/*` - Categorie costi personalizzabili
- `/api/employee-salaries/*` - Configurazione paghe dipendenti
- `/api/payslips/*` - Buste paga (generazione, approvazione, export PDF)
- `/api/reports/costs` - Report costi mensili
- `/api/chat/*` - Chat interna
- `/api/alerts/*` - Sistema alert
- `/api/notifications/*` - Notifiche in-app
- `/api/config/*` - Configurazioni (azienda, tasso cambio)

## Credenziali Test
| Ruolo | Username | Password |
|-------|----------|----------|
| Dirigente | dirigente | dirigente123 |
| Supervisor | admin | admin123 |
| Finanze | finanze | finanze123 |

---

## Changelog

### v3.9 (Data: 2026-03-10)
- ✅ **Fatture Acquisto → Cassa**: 
  - Dialog "Registra Pagamento Fornitore" quando si clicca "Segna Pagata"
  - Scelta metodo (Contanti/Banca), banca specifica, valuta, importo
  - Registrazione automatica USCITA in Cassa con nome fornitore
- ✅ **Stipendi → Cassa con Split Banca/Contanti**:
  - Dialog "Paga Stipendio" con importo bonifico + importo contanti separati
  - Selezione banca per bonifico
  - Registrazione automatica USCITA in Cassa (2 movimenti se split)
- ✅ **Scadenzario Pagamenti** (nuova pagina `/scadenzario`):
  - 4 Card riepilogo: Da Incassare, Da Pagare, Stipendi, Saldo Previsionale
  - Tab Crediti: fatture vendita non pagate con scadenza
  - Tab Debiti: fatture acquisto da pagare
  - Tab Stipendi: buste paga in attesa
  - Tab Permute: rate da incassare
  - Evidenziazione pagamenti in ritardo
- ✅ **Dashboard Finanziario Cantiere** (endpoint `/api/cantieri/{id}/dashboard-finanziario`):
  - Budget vs Fatturato vs Speso
  - Margine e percentuale
  - Breakdown costi materiali e manodopera
- ✅ **Costi Fissi → Cassa** (endpoint `/api/fixed-costs/{id}/registra-pagamento`):
  - Registrazione pagamento costo fisso mensile
  - USCITA automatica in Cassa
- ✅ **Export Contabilità**:
  - `/api/export/movimenti-cassa` - CSV movimenti
  - `/api/export/prima-nota` - Formato Prima Nota per commercialista

### v3.8 (Data: 2026-03-10)
- ✅ **Nuova Sezione Cassa Completa**:
  - Pagina `/cassa` con gestione finanziaria completa
  - **4 Card Saldo**: Cassa Euro Contanti, Cassa Euro Banca, Cassa Lek Contanti, Cassa Lek Banca
  - **Tab Movimenti**: Lista entrate/uscite con filtri, creazione nuovo movimento
  - **Tab Permute/Klering**: Gestione scambi e baratto
    - Creazione permuta con proprietà o materiali
    - Per ogni proprietà: m², prezzo/m², totale, indirizzo
    - Registrazione vendita con prezzo, numero rate
    - Tracciamento pagamenti (contanti/banca)
    - Pagamenti automaticamente registrati come movimenti cassa
  - Statistiche in tempo reale (totale, venduto, non venduto)
- ✅ **Tab Report Finanziario**:
  - Grafico a barre "Andamento Mensile Euro" con entrate/uscite per mese
  - Grafico a torta "Distribuzione per Metodo" (Contanti vs Banca)
  - Riepilogo Permute: valore totale, venduto, incassato, da incassare
  - Progresso incasso con barra visuale
  - Lista proprietà non vendute
  - Suddivisione per categoria (entrate/uscite)
- ✅ **Gestione Multi-Banca**:
  - 6 Banche supportate: OTP Bank, Raiffeisen Bank, BKT, Union Bank, Credins Bank, Intesa San Paolo
  - Saldi individuali per ogni banca (EUR e LEK)
  - Selezione banca quando metodo = "Banca"
- ✅ **Pagamento Fatture Automatico in Cassa**:
  - Dialog "Registra Pagamento" quando si clicca "Pagata" o "Klering"
  - Scelta metodo (Contanti/Banca/Klering), valuta (EUR/LEK), importo
  - Selezione banca specifica per pagamenti bancari
  - Creazione automatica movimento in Cassa con nome cliente
  - Pagamento Klering segna fattura come "klering" senza movimento cassa
- ✅ **Metodo Pagamento nelle Fatture**:
  - Nuovo campo "Metodo Pagamento" nel form fatture
  - Opzioni: Pagamento Contanti, Bonifico Bancario
  - Campo salvato e visibile nelle fatture

### v3.7 (Data: 2026-03-10)
- ✅ **Sezione Preventivi Completa**:
  - Nuova pagina `/preventivi` con lista, filtri e statistiche
  - Form creazione preventivo con:
    - Selezione cliente esistente o creazione nuovo cliente
    - Colonne articoli: Nr, FV/V (Fornitura/Vendita), Codice, Descrizione, UM, Qtà, Prezzo, Totale
    - IVA modificabile (0%, 4%, 10%, 20%, 22%) - default 20%
    - Validità in giorni (default 30)
    - Note e condizioni
  - Stati preventivo: In Attesa, Approvato, Respinto
  - **Approvazione automatica crea cantiere** con tutti i dati del preventivo
  - Download/Anteprima PDF
- ✅ **Gestione Clienti**:
  - Collezione `clienti` nel database
  - CRUD clienti (nome, indirizzo, città, P.IVA, telefono, email, referente)
  - Selezione rapida cliente nel form preventivo
- ✅ **IVA 20% Default**:
  - Modificata IVA default da 22% a 20%
  - Campo modificabile in tutti i form (preventivi, fatture)

### v3.6 (Data: 2026-03-10)
- ✅ **Formato Fatture PDF Professionale**:
  - Template PDF con struttura: Header azienda/cliente, tabella articoli, totali EUR/LEK, coordinate bancarie, firme
  - Colonne tabella: Nr, FV/V (nuovo), Codice, Descrizione, U.M., Qtà, Prezzo, Totale
  - Pulsanti "PDF" e "Anteprima" nella vista fattura
- ✅ **Colonna FV/V nel form fatture**:
  - Dropdown per ogni articolo con valori "FV" (Fornitura) o "V" (Vendita)
  - Default "FV" per tutti gli articoli
- ✅ **Auto-aggiunta Prodotti al Catalogo**:
  - Quando si crea una fattura acquisto, gli articoli con codice vengono aggiunti automaticamente al catalogo Prodotti
  - Aggiornamento automatico del prezzo se cambiato
- ✅ **Generazione Bozza Fattura da Cantiere**:
  - Pulsante "Genera Bozza Fattura" nella tab Ricevuti del cantiere
  - Include automaticamente tutti i materiali non ancora fatturati
  - Dialog con riepilogo materiali, dati cliente, opzione SAL
  - Materiali segnati come "Fatturato" dopo generazione

### v3.5 (Data: 2026-03-10)
- ✅ **Pagina Dettaglio Fornitore**:
  - Click su fornitore apre pagina dettaglio con tutte le fatture acquisto
  - Fatture raggruppate per Settimana/Mese/Anno con toggle
  - Card statistiche: numero fatture, totale importo, ultima fattura
  - Informazioni fornitore (indirizzo, telefono, email, referente)
- ✅ **Pagina Dettaglio Fattura Acquisto**:
  - Articoli divisi per destinazione (Cantieri vs Magazzini)
  - Tabella completa con Codice, Descrizione, Quantità, Prezzo, Totale, Destinazione
  - Pulsante elimina con conferma
- ✅ **Eliminazione a Cascata**:
  - Eliminare una fattura acquisto rimuove automaticamente i materiali dai cantieri/magazzini
  - Eliminazione da collezioni `cantiere_materiali` e `stock`
- ✅ **Opzione Situazione (SAL) nelle Fatture Vendita**:
  - Checkbox "Situazione (SAL)" nel form nuova fattura
  - Genera numerazione progressiva separata per cantiere (SAL 1, SAL 2, ecc.)
  - Badge SAL visibile nella lista fatture
- ✅ **Traduzioni aggiornate** per IT, AL, EN per tutte le nuove funzionalità

### v3.4 (Data: 2026-03-10)
- ✅ **Miglioramenti Fatture Acquisto**:
  - **Nuovo campo "Codice"**: ogni articolo può avere un codice prodotto
  - **Calcolo automatico totale per riga**: Quantità × Prezzo Unitario
  - **Riepilogo IVA a fine fattura**:
    - Campo Aliquota IVA (%) modificabile (default 20%)
    - Imponibile (totale senza IVA)
    - Importo IVA calcolato automaticamente
    - Totale con IVA in evidenza
  - Parser PDF aggiornato per estrarre il campo "Kodi" dalle fatture albanesi
  - Traduzioni aggiornate per IT, EN, AL

### v3.3 (Data: 2026-03-10)
- ✅ **Nuova Sezione Fornitori**:
  - CRUD completo per fornitori
  - Campi: nome, NIPT/P.IVA, indirizzo, città, paese, telefono, email, persona contatto, note
  - Ricerca e filtri
  - Integrazione con fatture acquisto
- ✅ **Nuova Sezione Magazzini**:
  - CRUD completo per magazzini
  - Selezione multipla responsabili (dai dipendenti)
  - Visualizzazione stock in tempo reale
  - Trasferimento stock tra magazzini e verso cantieri
- ✅ **Nuova Sezione Fatture Acquisto**:
  - Creazione fatture acquisto da fornitori
  - Distribuzione articoli: ogni articolo può andare a cantiere O magazzino
  - **NUOVO: Pulsante "Invia tutto a..."**: assegna tutti gli articoli a un'unica destinazione con un click
  - **NUOVO: Divisione quantità**: ogni articolo può essere diviso tra più destinazioni (es. 100 pz: 60 al Cantiere A, 40 al Magazzino B)
  - Upload PDF/XML con parsing automatico articoli (supporto formato albanese Alba Elettrica)
  - Gestione stati (In Attesa, Pagata, Annullata)
  - Aggiornamento automatico stock magazzino
- ✅ **Gestione Stock**:
  - Stock automaticamente aggiornato quando fattura acquisto ha articoli per magazzino
  - Trasferimento stock da magazzino a cantiere o altro magazzino
  - Tracciamento movimenti stock
  - Blocco eliminazione magazzini con stock presente
- ✅ **Dashboard Finanziaria con Grafici**:
  - 4 Card riepilogative: Valore Stock, Vendite 6M, Acquisti 6M, Margine 6M
  - Grafico Donut: Stock per Magazzino
  - Grafico Bar: Acquisti per Fornitore (top 10)
  - Grafico Area: Trend Vendite vs Acquisti (6 mesi)

### v3.2 (Data: 2026-03-10)
- ✅ **Costi Fissi Potenziati**:
  - Gestione categorie personalizzabili (oltre alle 6 predefinite)
  - Campo fornitore (nome, P.IVA)
  - Informazioni fattura (numero, data, scadenza)
  - Modifica ed eliminazione costi
- ✅ **Nuova Pagina Buste Paga**:
  - Configurazione stipendio per ogni dipendente (orario o mensile)
  - Generazione automatica buste paga per mese
  - Workflow approvazione (Bozza → Approvato → Pagato)
  - Export PDF busta paga con branding EURO SISTEM
- ✅ **Report Presenze Mensile**:
  - Panoramica presenze per tutti i dipendenti
  - Calcolo automatico stipendio lordo basato su ore/configurazione paga
  - Dettaglio ore per cantiere
  - Dettaglio giornaliero espandibile
  - Export PDF report individuale
  - Card riepilogative (dipendenti, ore totali, media, costo totale)
- ✅ **Modifica Assegnazioni**:
  - Pulsante Edit sulle assegnazioni nel calendario
  - Dialog per modificare cantiere, operaio, data, ore
  - Validazione conflitti date
- ✅ **Tipo Fattura F / F.V**:
  - F = Solo Fornitura materiali
  - F.V = Fornitura + Manodopera
  - Sezione manodopera con ore e tariffa oraria
  - Calcolo totale include manodopera

### v3.1 (Data: 2026-03-10)
- ✅ **Assegnazioni Selezione Multipla**: Checkbox per più operai, ore lavorative
- ✅ **Filtro Operai Duplicati**: Avviso visivo per operai già assegnati

### v3.0 (Data: 2026-03-10)
- ✅ Rebranding completo: EURO SISTEM
- ✅ Impostazioni Azienda modificabili
- ✅ Export Fatture PDF/Excel professionale
- ✅ Tasso di Cambio EUR/ALL automatico
- ✅ Sistema Notifiche Push In-App

### v2.x (Precedenti)
- Sistema fatturazione completo con stati e approvazione
- Preventivo per cantiere
- Costi fissi azienda
- Report costi dashboard
- Tab documenti cantiere
- Multilingua (IT, AL, EN)

---

## P1 Features - COMPLETATE ✅
- ✅ Upload preventivi da PDF/Excel con parsing automatico articoli
- ✅ Logica generazione bozza fattura con prezzi da preventivo
- ✅ Sezione Fornitori completa
- ✅ Sezione Magazzini con stock e trasferimenti
- ✅ Fatture Acquisto con distribuzione articoli

## P2 Features (Future/Backlog)
- [ ] App mobile nativa (React Native o Flutter)
- [ ] Integrazione Google Calendar per appuntamenti
- [ ] Backup automatico dati su cloud
- [ ] Notifiche push mobile
- [ ] Dashboard analytics avanzata
- [ ] Integrazione WhatsApp Business
- [ ] Firma digitale documenti
- [ ] GPS tracking operai

## Known Issues (da verificare)
- [ ] Pagina Assegnazioni: Testato - funziona correttamente (data 2026-03-10)
- [ ] Pulsante "+" Costi Fissi: Testato - funziona correttamente (data 2026-03-10)

## Technical Debt
- [ ] Refactoring `server.py` (5500+ righe) in moduli separati con APIRouter
  - Proposta: routers/auth.py, routers/cantieri.py, routers/fatture.py, routers/payroll.py, routers/fornitori.py, routers/magazzini.py, routers/cassa.py
  - models.py per i modelli Pydantic
  - schemas.py per le response
- [ ] Cleanup file obsoleto: `/app/frontend/src/pages/MissingMaterialsPage.js`
- [ ] CantiereDetailPage.js supera 1500 righe - scomporre in componenti
- [ ] CassaPage.js supera 700 righe - considerare scomposizione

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
