# Backend Refactoring Plan - EURO SISTEM

## Current State (Before Refactoring)
- **server.py**: 7730+ lines monolithic file
- All models, routes, and utilities in one file
- Difficult to maintain and debug
- Causes instability issues

## New Modular Architecture

```
/app/backend/
├── core/                    # ✅ COMPLETED
│   ├── __init__.py
│   ├── config.py           # App configuration, constants
│   ├── database.py         # MongoDB connection
│   └── security.py         # JWT, password hashing, auth
│
├── models/                  # ✅ COMPLETED
│   ├── __init__.py
│   ├── user.py             # User/Auth models
│   ├── cantiere.py         # Construction site models
│   ├── finance.py          # Fatture, Cassa, Permute
│   ├── hr.py               # Documents, Advances, Bonuses
│   ├── inventory.py        # Suppliers, Warehouses, Purchases
│   ├── preventivi.py       # Quotes and Clients
│   └── communication.py    # Chat, Notifications, Alerts
│
├── routers/                 # 🔄 IN PROGRESS
│   ├── __init__.py
│   ├── auth.py             # ✅ Auth & Users (7 routes)
│   ├── hr.py               # ✅ HR Management (15 routes)
│   ├── cantieri.py         # ⏳ Pending
│   ├── fatture.py          # ⏳ Pending
│   ├── cassa.py            # ⏳ Pending
│   ├── inventory.py        # ⏳ Pending
│   └── chat.py             # ⏳ Pending
│
├── services/                # ⏳ PLANNED
│   ├── pdf_generator.py    # PDF generation logic
│   ├── email_service.py    # Email notifications
│   └── file_parser.py      # Invoice parsing
│
├── main.py                  # ✅ New modular entry point
├── server.py                # Current production file (legacy)
└── server_backup.py         # Backup before changes
```

## Migration Strategy

### Phase 1: Core Extraction ✅ COMPLETED
- [x] Extract database connection to `core/database.py`
- [x] Extract configuration to `core/config.py`
- [x] Extract security utilities to `core/security.py`

### Phase 2: Models Extraction ✅ COMPLETED
- [x] Create Pydantic models in separate files
- [x] User models: `models/user.py`
- [x] Cantiere models: `models/cantiere.py`
- [x] Finance models: `models/finance.py`
- [x] HR models: `models/hr.py`
- [x] Inventory models: `models/inventory.py`
- [x] Preventivi models: `models/preventivi.py`
- [x] Communication models: `models/communication.py`

### Phase 3: Routers Extraction 🔄 IN PROGRESS
- [x] Auth router: `routers/auth.py` (7 routes) ✅
- [x] HR router: `routers/hr.py` (15 routes) ✅
- [x] Cantieri router: `routers/cantieri.py` (6 CRUD routes) ✅ 
  - Note: File created but NOT yet integrated in server.py
  - server.py still has its own /api/cantieri routes
- [x] Fatture router: `routers/fatture.py` (8 routes) ✅ NEW
  - Created: Create, List, Get, Update, Delete, Status update
  - Note: File created but NOT yet integrated in server.py
- [x] Fatture Acquisto router: `routers/fatture_acquisto.py` (7 routes) ✅ NEW
  - Created: CRUD, payment status
  - Note: File created but NOT yet integrated in server.py
- [x] Cassa router: `routers/cassa.py` (6 routes) ✅ NEW
  - Created: Saldo, Movimenti CRUD, Report, Banche list
  - Note: File created but NOT yet integrated in server.py

### Phase 4: Migration to main.py (PENDING)
To migrate from server.py to main.py with modular routers:
1. Add all new routers to main.py
2. Test that all routes work correctly
3. Update supervisor to use main.py instead of server.py
4. Remove duplicate routes from server.py
- [ ] Cassa router: ~15 routes
- [ ] Inventory router: ~20 routes
- [ ] Chat router: ~10 routes
- [ ] Report router: ~10 routes

### Phase 4: Integration Testing
- [ ] Test each router independently
- [ ] Integration tests with new structure
- [ ] Performance comparison

### Phase 5: Production Switch
- [ ] Update supervisor to use main.py
- [ ] Monitor for issues
- [ ] Remove legacy server.py

## Benefits of New Architecture

1. **Maintainability**: Each module has a single responsibility
2. **Testability**: Routes can be tested in isolation
3. **Scalability**: Easy to add new features
4. **Performance**: Faster imports and better caching
5. **Collaboration**: Multiple developers can work simultaneously

## Files Created

| File | Lines | Purpose |
|------|-------|---------|
| core/config.py | 55 | Configuration constants |
| core/database.py | 17 | MongoDB connection |
| core/security.py | 59 | Auth utilities |
| models/user.py | 30 | User models |
| models/cantiere.py | 90 | Cantiere models |
| models/finance.py | 135 | Finance models |
| models/hr.py | 50 | HR models |
| models/inventory.py | 95 | Inventory models |
| models/preventivi.py | 45 | Preventivi models |
| models/communication.py | 110 | Communication models |
| routers/auth.py | 110 | Auth routes |
| routers/hr.py | 250 | HR routes |
| main.py | 75 | New entry point |
| **Total** | ~1120 | **vs 7730 in server.py** |

## Next Steps

To continue the refactoring:
1. Extract cantieri router (highest usage)
2. Extract fatture router (complex logic)
3. Extract cassa router (financial critical)
4. Update server.py imports gradually
5. Switch to main.py when ready

## Rollback Plan

If issues occur:
1. The original `server.py` is unchanged and still working
2. Backup available at `server_backup.py`
3. New modules are additive, not replacing
