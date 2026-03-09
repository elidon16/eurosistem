import React, { createContext, useContext, useState, useEffect } from 'react';

const translations = {
  it: {
    // Common
    app_name: "ElectroManager",
    login: "Accedi",
    logout: "Esci",
    save: "Salva",
    cancel: "Annulla",
    delete: "Elimina",
    edit: "Modifica",
    create: "Crea",
    search: "Cerca",
    loading: "Caricamento...",
    error: "Errore",
    success: "Successo",
    confirm: "Conferma",
    back: "Indietro",
    actions: "Azioni",
    send: "Invia",
    all: "Tutti",
    export: "Esporta",
    download: "Scarica",
    
    // Auth
    username: "Nome utente",
    password: "Password",
    login_title: "Accesso ElectroManager",
    login_subtitle: "Gestione cantieri impianti elettrici",
    invalid_credentials: "Credenziali non valide",
    
    // Navigation
    dashboard: "Dashboard",
    cantieri: "Cantieri",
    users: "Utenti",
    materials: "Materiali",
    presenze: "Presenze",
    report: "Report",
    settings: "Impostazioni",
    notifications: "Notifiche",
    feedback: "Feedback",
    products: "Prodotti",
    assignments: "Assegnazioni",
    my_hours: "Le Mie Ore",
    invoices: "Fatture",
    chat: "Chat",
    alerts: "Alert",
    
    // Roles
    dirigente: "Dirigente",
    supervisor: "Supervisore",
    finanze: "Finanze",
    capo_cantiere: "Capo Cantiere",
    operaio: "Operaio",
    
    // Cantieri
    new_cantiere: "Nuovo Cantiere",
    cantiere_name: "Nome Cantiere",
    address: "Indirizzo",
    client_name: "Nome Cliente",
    client_phone: "Telefono Cliente",
    start_date: "Data Inizio",
    end_date: "Data Fine Prevista",
    budget: "Budget",
    progress: "Avanzamento",
    status: "Stato",
    active: "Attivo",
    closed: "Chiuso",
    description: "Descrizione",
    
    // Users
    new_user: "Nuovo Utente",
    full_name: "Nome Completo",
    email: "Email",
    phone: "Telefono",
    role: "Ruolo",
    
    // Materials
    material_request: "Richiesta Materiale",
    product_name: "Nome Prodotto",
    quantity: "Quantità",
    unit: "Unità",
    missing: "Mancante",
    urgency: "Urgenza",
    urgent: "Urgente",
    normal: "Normale",
    pending: "In Attesa",
    delivered: "Consegnato",
    
    // Presenze
    date: "Data",
    hours_worked: "Ore Lavorate",
    worker: "Operaio",
    confirmed: "Confermato",
    not_confirmed: "Non Confermato",
    
    // Progress
    new_progress: "Nuovo Avanzamento",
    progress_percentage: "Percentuale Avanzamento",
    photos: "Foto",
    notes: "Note",
    
    // Feedback
    anonymous_feedback: "Feedback Anonimo",
    category: "Categoria",
    message: "Messaggio",
    work_issues: "Problemi Lavoro",
    colleague_issues: "Problemi Colleghi",
    client_issues: "Problemi Cliente",
    site_issues: "Problemi Cantiere",
    suggestions: "Suggerimenti",
    
    // Report
    monthly_report: "Report Mensile",
    total_hours: "Ore Totali",
    labor_cost: "Costo Manodopera",
    material_cost: "Costo Materiali",
    total_cost: "Costo Totale",
    taxes: "Tasse",
    export_pdf: "Esporta PDF",
    export_excel: "Esporta Excel",
    export_csv: "Esporta CSV",
    
    // Stats
    active_sites: "Cantieri Attivi",
    active_workers: "Operai Attivi",
    pending_materials: "Materiali in Attesa",
    feedbacks: "Feedback",
    
    // Settings
    hourly_rate: "Tariffa Oraria",
    tax_percentage: "Percentuale Tasse",
    
    // Messages
    user_created: "Utente creato con successo",
    cantiere_created: "Cantiere creato con successo",
    saved_successfully: "Salvato con successo",
    deleted_successfully: "Eliminato con successo",
    
    // Worker
    tomorrow_assignment: "Assegnazione Domani",
    register_hours: "Registra Ore",
    was_present: "Ero Presente",
    was_absent: "Ero Assente",
    
    // Invoices
    new_invoice: "Nuova Fattura",
    invoice_number: "Numero Fattura",
    client_vat: "P.IVA Cliente",
    subtotal: "Imponibile",
    tax_amount: "IVA",
    total: "Totale",
    due_date: "Scadenza",
    draft: "Bozza",
    sent: "Inviata",
    paid: "Pagata",
    
    // Chat
    new_group: "Nuovo Gruppo",
    group_name: "Nome Gruppo",
    members: "Membri",
    new_message: "Nuovo Messaggio",
    type_message: "Scrivi un messaggio...",
    direct_message: "Messaggio Diretto",
    
    // Alerts
    alert_resolved: "Alert Risolto",
    check_anomalies: "Controlla Anomalie",
    
    // Assignments
    assign_worker: "Assegna Operaio",
    daily_assignments: "Assegnazioni Giornaliere",
  },
  
  al: {
    // Common
    app_name: "ElectroManager",
    login: "Hyr",
    logout: "Dil",
    save: "Ruaj",
    cancel: "Anulo",
    delete: "Fshi",
    edit: "Ndrysho",
    create: "Krijo",
    search: "Kërko",
    loading: "Duke ngarkuar...",
    error: "Gabim",
    success: "Sukses",
    confirm: "Konfirmo",
    back: "Kthehu",
    actions: "Veprime",
    send: "Dërgo",
    all: "Të gjitha",
    export: "Eksporto",
    download: "Shkarko",
    
    // Auth
    username: "Emri i përdoruesit",
    password: "Fjalëkalimi",
    login_title: "Hyrja ElectroManager",
    login_subtitle: "Menaxhimi i kantiereve të instalimeve elektrike",
    invalid_credentials: "Kredencialet e pavlefshme",
    
    // Navigation
    dashboard: "Paneli",
    cantieri: "Kantieret",
    users: "Përdoruesit",
    materials: "Materialet",
    presenze: "Prezenca",
    report: "Raporti",
    settings: "Cilësimet",
    notifications: "Njoftimet",
    feedback: "Feedback",
    products: "Produktet",
    assignments: "Caktimet",
    my_hours: "Orët e Mia",
    invoices: "Faturat",
    chat: "Bisedë",
    alerts: "Alerte",
    
    // Roles
    dirigente: "Drejtori",
    supervisor: "Mbikëqyrësi",
    finanze: "Financat",
    capo_cantiere: "Shefi i Kantierit",
    operaio: "Punëtor",
    
    // Cantieri
    new_cantiere: "Kantier i Ri",
    cantiere_name: "Emri i Kantierit",
    address: "Adresa",
    client_name: "Emri i Klientit",
    client_phone: "Telefoni i Klientit",
    start_date: "Data e Fillimit",
    end_date: "Data e Përfundimit",
    budget: "Buxheti",
    progress: "Progresi",
    status: "Statusi",
    active: "Aktiv",
    closed: "Mbyllur",
    description: "Përshkrimi",
    
    // Users
    new_user: "Përdorues i Ri",
    full_name: "Emri i Plotë",
    email: "Email",
    phone: "Telefoni",
    role: "Roli",
    
    // Materials
    material_request: "Kërkesë Materiali",
    product_name: "Emri i Produktit",
    quantity: "Sasia",
    unit: "Njësia",
    missing: "Mungon",
    urgency: "Urgjenca",
    urgent: "Urgjent",
    normal: "Normal",
    pending: "Në Pritje",
    delivered: "Dorëzuar",
    
    // Presenze
    date: "Data",
    hours_worked: "Orët e Punuara",
    worker: "Punëtor",
    confirmed: "Konfirmuar",
    not_confirmed: "Pa Konfirmuar",
    
    // Progress
    new_progress: "Progres i Ri",
    progress_percentage: "Përqindja e Progresit",
    photos: "Foto",
    notes: "Shënime",
    
    // Feedback
    anonymous_feedback: "Feedback Anonim",
    category: "Kategoria",
    message: "Mesazhi",
    work_issues: "Probleme Pune",
    colleague_issues: "Probleme me Kolegët",
    client_issues: "Probleme me Klientin",
    site_issues: "Probleme me Kantierin",
    suggestions: "Sugjerime",
    
    // Report
    monthly_report: "Raporti Mujor",
    total_hours: "Orët Totale",
    labor_cost: "Kosto e Punës",
    material_cost: "Kosto e Materialeve",
    total_cost: "Kosto Totale",
    taxes: "Taksat",
    export_pdf: "Eksporto PDF",
    export_excel: "Eksporto Excel",
    export_csv: "Eksporto CSV",
    
    // Stats
    active_sites: "Kantieret Aktive",
    active_workers: "Punëtorët Aktivë",
    pending_materials: "Materialet në Pritje",
    feedbacks: "Feedback",
    
    // Settings
    hourly_rate: "Tarifa për Orë",
    tax_percentage: "Përqindja e Taksave",
    
    // Messages
    user_created: "Përdoruesi u krijua me sukses",
    cantiere_created: "Kantieri u krijua me sukses",
    saved_successfully: "U ruajt me sukses",
    deleted_successfully: "U fshi me sukses",
    
    // Worker
    tomorrow_assignment: "Caktimi i Nesërm",
    register_hours: "Regjistro Orët",
    was_present: "Isha Prezent",
    was_absent: "Isha Munguar",
    
    // Invoices
    new_invoice: "Faturë e Re",
    invoice_number: "Numri i Faturës",
    client_vat: "NIPT Klienti",
    subtotal: "Nëntotali",
    tax_amount: "TVSH",
    total: "Totali",
    due_date: "Data e Pagesës",
    draft: "Draft",
    sent: "Dërguar",
    paid: "Paguar",
    
    // Chat
    new_group: "Grup i Ri",
    group_name: "Emri i Grupit",
    members: "Anëtarët",
    new_message: "Mesazh i Ri",
    type_message: "Shkruaj një mesazh...",
    direct_message: "Mesazh Direkt",
    
    // Alerts
    alert_resolved: "Alert i Zgjidhur",
    check_anomalies: "Kontrollo Anomalitë",
    
    // Assignments
    assign_worker: "Cakto Punëtorin",
    daily_assignments: "Caktimet Ditore",
  },
  
  en: {
    // Common
    app_name: "ElectroManager",
    login: "Login",
    logout: "Logout",
    save: "Save",
    cancel: "Cancel",
    delete: "Delete",
    edit: "Edit",
    create: "Create",
    search: "Search",
    loading: "Loading...",
    error: "Error",
    success: "Success",
    confirm: "Confirm",
    back: "Back",
    actions: "Actions",
    send: "Send",
    all: "All",
    export: "Export",
    download: "Download",
    
    // Auth
    username: "Username",
    password: "Password",
    login_title: "ElectroManager Login",
    login_subtitle: "Electrical installation site management",
    invalid_credentials: "Invalid credentials",
    
    // Navigation
    dashboard: "Dashboard",
    cantieri: "Sites",
    users: "Users",
    materials: "Materials",
    presenze: "Attendance",
    report: "Report",
    settings: "Settings",
    notifications: "Notifications",
    feedback: "Feedback",
    products: "Products",
    assignments: "Assignments",
    my_hours: "My Hours",
    invoices: "Invoices",
    chat: "Chat",
    alerts: "Alerts",
    
    // Roles
    dirigente: "Director",
    supervisor: "Supervisor",
    finanze: "Finance",
    capo_cantiere: "Site Manager",
    operaio: "Worker",
    
    // Cantieri
    new_cantiere: "New Site",
    cantiere_name: "Site Name",
    address: "Address",
    client_name: "Client Name",
    client_phone: "Client Phone",
    start_date: "Start Date",
    end_date: "Expected End Date",
    budget: "Budget",
    progress: "Progress",
    status: "Status",
    active: "Active",
    closed: "Closed",
    description: "Description",
    
    // Users
    new_user: "New User",
    full_name: "Full Name",
    email: "Email",
    phone: "Phone",
    role: "Role",
    
    // Materials
    material_request: "Material Request",
    product_name: "Product Name",
    quantity: "Quantity",
    unit: "Unit",
    missing: "Missing",
    urgency: "Urgency",
    urgent: "Urgent",
    normal: "Normal",
    pending: "Pending",
    delivered: "Delivered",
    
    // Presenze
    date: "Date",
    hours_worked: "Hours Worked",
    worker: "Worker",
    confirmed: "Confirmed",
    not_confirmed: "Not Confirmed",
    
    // Progress
    new_progress: "New Progress",
    progress_percentage: "Progress Percentage",
    photos: "Photos",
    notes: "Notes",
    
    // Feedback
    anonymous_feedback: "Anonymous Feedback",
    category: "Category",
    message: "Message",
    work_issues: "Work Issues",
    colleague_issues: "Colleague Issues",
    client_issues: "Client Issues",
    site_issues: "Site Issues",
    suggestions: "Suggestions",
    
    // Report
    monthly_report: "Monthly Report",
    total_hours: "Total Hours",
    labor_cost: "Labor Cost",
    material_cost: "Material Cost",
    total_cost: "Total Cost",
    taxes: "Taxes",
    export_pdf: "Export PDF",
    export_excel: "Export Excel",
    export_csv: "Export CSV",
    
    // Stats
    active_sites: "Active Sites",
    active_workers: "Active Workers",
    pending_materials: "Pending Materials",
    feedbacks: "Feedbacks",
    
    // Settings
    hourly_rate: "Hourly Rate",
    tax_percentage: "Tax Percentage",
    
    // Messages
    user_created: "User created successfully",
    cantiere_created: "Site created successfully",
    saved_successfully: "Saved successfully",
    deleted_successfully: "Deleted successfully",
    
    // Worker
    tomorrow_assignment: "Tomorrow's Assignment",
    register_hours: "Register Hours",
    was_present: "Was Present",
    was_absent: "Was Absent",
    
    // Invoices
    new_invoice: "New Invoice",
    invoice_number: "Invoice Number",
    client_vat: "Client VAT",
    subtotal: "Subtotal",
    tax_amount: "Tax",
    total: "Total",
    due_date: "Due Date",
    draft: "Draft",
    sent: "Sent",
    paid: "Paid",
    
    // Chat
    new_group: "New Group",
    group_name: "Group Name",
    members: "Members",
    new_message: "New Message",
    type_message: "Type a message...",
    direct_message: "Direct Message",
    
    // Alerts
    alert_resolved: "Alert Resolved",
    check_anomalies: "Check Anomalies",
    
    // Assignments
    assign_worker: "Assign Worker",
    daily_assignments: "Daily Assignments",
  }
};

const LanguageContext = createContext();

export const LanguageProvider = ({ children }) => {
  const [language, setLanguage] = useState(() => {
    return localStorage.getItem('electromanager_lang') || 'it';
  });

  useEffect(() => {
    localStorage.setItem('electromanager_lang', language);
  }, [language]);

  const t = (key) => {
    return translations[language][key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return context;
};

export default LanguageContext;
