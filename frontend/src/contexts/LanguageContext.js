import React, { createContext, useContext } from 'react';

const translations = {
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
  welcome: "Mirësevini",
  no_data: "Nuk ka të dhëna",
  select: "Zgjidh",
  add: "Shto",
  remove: "Hiq",
  view_all: "Shiko të gjitha",
  today: "Sot",
  tomorrow: "Nesër",
  week: "Java",
  month: "Muaji",
  year: "Viti",
  
  // Auth
  username: "Emri i përdoruesit",
  password: "Fjalëkalimi",
  login_title: "Hyrja ElectroManager",
  login_subtitle: "Menaxhimi i kantiereve të instalimeve elektrike",
  invalid_credentials: "Kredencialet e pavlefshme",
  
  // Roles
  dirigente: "Drejtor i Përgjithshëm",
  supervisor: "Mbikëqyrës",
  capo_cantiere: "Shef Kantieri",
  operaio: "Punëtor",
  finanze: "Financat",
  admin: "Administrator",
  "Direttore Generale": "Drejtor i Përgjithshëm",
  
  // Navigation
  dashboard: "Paneli",
  cantieri: "Kantieret",
  users: "Përdoruesit",
  materials: "Materialet",
  presenze: "Prezenca",
  report: "Raporti",
  settings: "Cilësimet",
  notifications: "Njoftimet",
  feedback: "Përshtypje",
  products: "Produktet",
  assignments: "Caktimet",
  my_hours: "Orët e Mia",
  invoices: "Faturat",
  preventivi: "Preventivat",
  chat: "Bisedë",
  alerts: "Alerte",
  scadenzario: "Kalendari i Afateve",
  fixed_costs: "Shpenzimet Administrative",
  payroll: "Pagat",
  attendance_report: "Raporti i Prezencave",
  cost_report: "Raporti i Kostove",
  ai_assistant: "Asistenti IA",
  warehouses: "Magazinat",
  suppliers: "Furnitorët",
  purchase_invoices: "Faturat e Blerjes",
  cassa: "Arka",
  
  // Payroll Page
  employee_salary_management: "Menaxhimi i Pagave të Punonjësve",
  salary_config: "Konfig. Pagave",
  payslips: "Fletëpagat",
  configure_salary: "Konfiguro Pagën",
  not_configured: "Pa konfiguruar",
  monthly_salary: "Paga Mujore",
  hourly_rate: "Tarifa Orare",
  salary_configured: "Paga u konfigurua",
  salary_deleted: "Paga u fshi",
  new_payslip: "Fletëpagë e Re",
  generate_payslip: "Gjenero Fletëpagën",
  
  // Cassa Page  
  movimenti: "Lëvizjet",
  permute: "Përmutet",
  nuovo_movimento: "Lëvizje e Re",
  anticipo_stipendio: "Paradhënie Page",
  contanti: "Para në Dorë",
  banca: "Bankë",
  entrata: "Hyrje",
  uscita: "Dalje",
  saldo_cassa: "Bilanci i Arkës",
  saldo_banca: "Bilanci i Bankës",
  totale_entrate: "Totali i Hyrjeve",
  totale_uscite: "Totali i Daljeve",
  tipo_movimento: "Lloji i Lëvizjes",
  importo: "Shuma",
  metodo: "Metoda",
  categoria: "Kategoria",
  descrizione_movimento: "Përshkrimi",
  cassa_eur: "Arka EUR",
  cassa_lek: "Arka LEK",
  report: "Raporti",
  
  // Report Page
  analisi_ore_costi: "Analiza e Orëve dhe Kostove",
  mese: "Muaji",
  riepilogo: "Përmbledhje",
  cantiere: "Kantieri",
  mensile: "Mujore",
  fiscale: "Fiskale",
  ore_totali: "Orët Totale",
  costo_manodopera: "Kosto e Punës",
  tasse: "Taksat",
  totale_costi: "Totali i Kostove",
  cantieri_attivi: "Kantieret Aktive",
  
  // Documents Completeness
  documenti_scaduti: "Dokumentet e Skaduara",
  documenti_mancanti: "Dokumentet që Mungojnë",
  dettaglio_dipendenti: "Detajet e Punonjësve",
  mancanti: "Mungojnë",
  incompleto: "Jo i Plotë",
  completo: "I Plotë",
  del_totale: "e totalit",
  
  // Preventivi
  new_preventivo: "Preventiv i Ri",
  generate_with_ai: "Gjenero me IA",
  generate_preventivo_ai: "Gjenero Preventiv me IA",
  preventivo_created: "Preventivi u krijua",
  preventivo_title_placeholder: "p.sh. Instalim elektrik apartamenti",
  preventivo_description_placeholder: "Përshkrimi i detajuar i punës...",
  preventivo_notes_placeholder: "Kushtet, termat e pagesës...",
  create_preventivo: "Krijo Preventiv",
  approve: "Aprovo",
  reject: "Refuzo",
  approved: "Aprovuar",
  rejected: "Refuzuar",
  pending: "Në Pritje",
  preventivo_approved: "Preventivi u aprovua",
  preventivo_rejected: "Preventivi u refuzua",
  cantiere_created: "Kantieri u krijua",
  confirm_approve_preventivo: "Të aprovohet ky preventiv? Do të krijohet automatikisht një kantier.",
  confirm_reject_preventivo: "Të refuzohet ky preventiv?",
  view_cantiere: "Shko te Kantieri",
  validity_days: "Vlefshmëria (ditë)",
  valid_until: "I vlefshëm deri",
  validity: "Vlefshmëria",
  days: "ditë",
  no_preventivi: "Nuk ka preventiva",
  total_preventivi: "Totali Preventivave",
  select_client: "Zgjidh Klientin",
  new_client: "Klient i Ri",
  client_created: "Klienti u krijua",
  client_name_required: "Emri i klientit është i detyrueshëm",
  title_required: "Titulli është i detyrueshëm",
  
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
  client_address: "Adresa",
  client_phone: "Telefoni i Klientit",
  start_date: "Data e Fillimit",
  end_date: "Data e Përfundimit",
  budget: "Buxheti",
  progress: "Progresi",
  status: "Statusi",
  active: "Aktiv",
  closed: "Mbyllur",
  description: "Përshkrimi",
  my_sites: "Kantieret e Mia",
  no_sites: "Nuk ka kantiere",
  site_progress: "Progresi i Kantierit",
  total_cantieri: "Kantieret Totale",
  example_site: "p.sh. Apartamenti Tiranë",
  example_address: "p.sh. Rruga Myslym Shyri 12",
  select_capo: "Zgjidh Shefin",
  site_description: "Përshkrimi i kantierit...",
  site_not_found: "Kantieri nuk u gjet",
  capo_prefix: "Shefi",
  start_prefix: "Fillimi",
  budget_prefix: "Buxheti",
  
  // Users
  new_user: "Përdorues i Ri",
  full_name: "Emri i Plotë",
  email: "Email",
  phone: "Telefoni",
  role: "Roli",
  user_created: "Përdoruesi u krijua me sukses",
  user_deactivated: "Përdoruesi u çaktivizua",
  total_users: "Përdoruesit Totale",
  
  // Materials
  material_request: "Kërkesë Materiali",
  material_name: "Emri i Materialit",
  quantity: "Sasia",
  unit: "Njësia",
  urgency: "Urgjenca",
  normal: "Normale",
  urgent: "Urgjente",
  notes: "Shënime",
  request_sent: "Kërkesa u dërgua",
  mark_delivered: "Shëno si Dorëzuar",
  material_delivered: "Materiali u dorëzua",
  pending_materials: "Materialet në Pritje",
  missing_materials: "Materialet që Mungojnë",
  no_missing_materials: "Nuk ka materiale që mungojnë",
  received_materials: "Materialet e Marra",
  
  // Avanzamenti
  new_avanzamento: "Progres i Ri",
  avanzamento_desc: "Përshkrimi i progresit",
  percentage: "Përqindja",
  add_photos: "Shto Foto",
  avanzamento_registered: "Progresi u regjistrua",
  avanzamenti_tab: "Progreset",
  fill_desc_percentage: "Plotëso përshkrimin dhe përqindjen",
  
  // Presenze
  new_presenza: "Prezencë e Re",
  hours_worked: "Orët e Punuara",
  date: "Data",
  presenza_registered: "Prezenca u regjistrua",
  presenze_tab: "Prezencat",
  my_attendances: "Prezencat e Mia",
  no_attendances: "Nuk ka prezenca",
  total_hours: "Orët Totale",
  fill_name_qty: "Plotëso emrin dhe sasinë",
  
  // Products
  new_product: "Produkt i Ri",
  product_name: "Emri i Produktit",
  sku: "SKU",
  category: "Kategoria",
  price: "Çmimi",
  cost_price: "Çmimi i Kostos",
  stock: "Stoku",
  product_created: "Produkti u krijua",
  no_products: "Nuk ka produkte",
  new_category: "Kategori e Re",
  category_created: "Kategoria u krijua",
  
  // Invoices
  new_invoice: "Faturë e Re",
  invoice_number: "Numri i Faturës",
  invoice_date: "Data e Faturës",
  due_date: "Data e Afatit",
  total: "Totali",
  subtotal: "Nëntotali",
  tax: "Taksa",
  invoice_created: "Fatura u krijua",
  no_invoices: "Nuk ka fatura",
  paid: "Paguar",
  unpaid: "Pa Paguar",
  overdue: "I Vonuar",
  mark_paid: "Shëno si Paguar",
  invoice_paid: "Fatura u pagua",
  total_invoices: "Faturat Totale",
  
  // Purchase Invoices
  purchase_invoices: "Faturat e Blerjes",
  new_purchase_invoice: "Faturë Blerje e Re",
  supplier: "Furnitori",
  suppliers: "Furnitorët",
  new_supplier: "Furnitor i Ri",
  supplier_name: "Emri i Furnitorit",
  supplier_created: "Furnitori u krijua",
  no_suppliers: "Nuk ka furnitorë",
  
  // Warehouses
  warehouses: "Magazinat",
  new_warehouse: "Magazinë e Re",
  warehouse_name: "Emri i Magazinës",
  warehouse_created: "Magazina u krijua",
  no_warehouses: "Nuk ka magazina",
  
  // Fixed Costs
  fixed_costs: "Shpenzimet Administrative",
  new_fixed_cost: "Kosto Fikse e Re",
  cost_type: "Lloji i Kostos",
  amount: "Shuma",
  frequency: "Frekuenca",
  monthly: "Mujore",
  yearly: "Vjetore",
  cost_created: "Kostoja u krijua",
  no_fixed_costs: "Nuk ka shpenzime administrative",
  
  // Payroll
  payroll: "Pagat",
  new_payslip: "Pagë e Re",
  employee: "Punonjësi",
  base_salary: "Paga Bazë",
  bonuses: "Bonuset",
  deductions: "Zbritjet",
  net_salary: "Paga Neto",
  payslip_created: "Paga u krijua",
  no_payslips: "Nuk ka paga",
  
  // Reports
  attendance_report: "Raporti i Prezencave",
  cost_report: "Raporti i Kostove",
  financial_report: "Raporti Financiar",
  generate_report: "Gjenero Raport",
  export_excel: "Eksporto Excel",
  export_pdf: "Eksporto PDF",
  
  // Feedback
  anonymous_feedback: "Përshtypje Anonime",
  feedback_message: "Mesazhi i Përshtypjes",
  feedback_sent: "Përshtypja u dërgua",
  no_feedback: "Nuk ka përshtypje",
  feedback_send_error: "Gabim në dërgimin e përshtypjes",
  
  // Settings
  company_settings: "Cilësimet e Kompanisë",
  company_name: "Emri i Kompanisë",
  company_address: "Adresa e Kompanisë",
  company_phone: "Telefoni i Kompanisë",
  company_email: "Email i Kompanisë",
  vat_number: "Numri i TVSH",
  settings_saved: "Cilësimet u ruajtën",
  
  // Chat
  type_message: "Shkruaj mesazhin...",
  message_sent: "Mesazhi u dërgua",
  no_messages: "Nuk ka mesazhe",
  
  // Alerts
  new_alert: "Alert i Ri",
  alert_title: "Titulli i Alert-it",
  alert_message: "Mesazhi i Alert-it",
  priority: "Prioriteti",
  high: "I Lartë",
  medium: "Mesatar",
  low: "I Ulët",
  alert_created: "Alert-i u krijua",
  no_alerts: "Nuk ka alerte",
  mark_resolved: "Shëno si Zgjidhur",
  alert_resolved: "Alert-i u zgjidh",
  
  // Dashboard
  active_sites: "Kantieret Aktive",
  active_workers: "Punëtorët Aktivë",
  pending_requests: "Kërkesat në Pritje",
  recent_feedback: "Përshtypjet e Fundit",
  cantieri_attivi: "Kantieret Aktive",
  operai_attivi: "Punëtorët Aktivë",
  feedbacks: "Përshtypjet",
  
  // Financial
  total_revenue: "Të Ardhurat Totale",
  total_expenses: "Shpenzimet Totale",
  net_profit: "Fitimi Neto",
  monthly_revenue: "Të Ardhurat Mujore",
  monthly_expenses: "Shpenzimet Mujore",
  
  // Errors
  load_error: "Gabim në ngarkim",
  save_error: "Gabim në ruajtje",
  delete_error: "Gabim në fshirje",
  network_error: "Gabim rrjeti",
  upload_photo_error: "Gabim në ngarkimin e fotos",
  registration_error: "Gabim në regjistrim",
  upload_error: "Gabim në ngarkim",
  
  // Documents
  documents: "Dokumentet",
  upload_document: "Ngarko Dokument",
  document_uploaded: "Dokumenti u ngarkua",
  no_documents: "Nuk ka dokumente",
  foto_cantiere: "Foto Kantieri",
  disegni_tecnici: "Skicat Teknike",
  altri_documenti: "Dokumente të Tjera",
  
  // Misc
  estimated_total: "Totali i Vlerësuar",
  preventivo: "Preventivi",
  client_name_ph: "p.sh. Kompania ABC",
  site_created_msg: "Kantieri u krijua me sukses",
  generate_draft: "Gjenero Draft Faturë",
  
  // DDA
  dda: "DDA",
  dda_title: "Ditari Dixhital i Avancuar",
  weather: "Moti",
  temperature: "Temperatura",
  vehicles_used: "Mjetet e Përdorura",
  daily_issues: "Problemet Ditore",
  sunny: "Me Diell",
  cloudy: "Me Re",
  rainy: "Me Shi",
  snowy: "Me Borë",
  
  // Varianti
  varianti: "Variantet",
  new_variante: "Variant i Ri",
  variante_created: "Varianti u krijua",
  variante_signed: "Varianti u nënshkrua",
  
  // Cassa
  cassa: "Arka",
  cash: "Para në Dorë",
  bank: "Bankë",
  movement: "Lëvizje",
  income: "Hyrje",
  expense: "Dalje",
  
  // Scadenzario
  scadenzario: "Kalendari i Afateve",
  credits: "Kreditë",
  debts: "Debitë",
  
  // Subappalti
  subappalti: "Nënkontraktimet",
  new_subappalto: "Nënkontraktim i Ri",
  sal: "SAL",
  
  // AI
  ai_suggestions: "Sugjerime IA",
  ai_generating: "Duke gjeneruar...",
  ai_error: "Gabim në gjenerimin e IA",
  ai_disclaimer: "IA analizon të dhënat e biznesit për të ofruar këshilla të personalizuara",
  
  // Map
  gps_map: "Harta GPS",
  my_location: "Pozicioni Im",
  center_map: "Qendërzo Hartën",
  workers: "Punëtorët",
  
  // Check-in
  check_in: "Check-in",
  check_out: "Check-out",
  checked_in: "I regjistruar",
  distance_from_site: "Distanca nga kantieri",
  
  // Banks
  banks: "Bankat",
  bank_name: "Emri i Bankës",
  account_number: "Numri i Llogarisë",
  iban: "IBAN",
  
  // Push Notifications
  push_notifications: "Njoftimet Push",
  enable_notifications: "Aktivizo Njoftimet",
  notifications_enabled: "Njoftimet u aktivizuan",
  
  // Google Calendar
  google_calendar: "Google Calendar",
  connect_google: "Lidhu me Google",
  disconnect_google: "Shkëputu nga Google",
  sync_calendar: "Sinkronizo Kalendarin",
  
  // Monthly Report
  monthly_report: "Raporti Mujor",
  revenue: "Të Ardhurat",
  vs_previous: "vs muaji i kaluar",
  most_profitable: "Më Fitimprurës",
  least_profitable: "Më Pak Fitimprurës",
  top_worker: "Punëtori Top",
  unpaid_invoices: "Faturat e Papaguara",
  cash_balance: "Bilanci i Arkës",
  ai_tips: "Këshilla IA",
  
  // Dashboard extra
  cassa_title: "ARKA",
  stock_value: "Vlera e Stoqeve",
  sales_6m: "Shitjet 6M",
  purchases_6m: "Blerjet 6M",
  margin_6m: "Marzhi 6M",
  quick_actions: "Veprime të Shpejta",
  stock_per_warehouse: "Stoku sipas Magazinës",
  purchases_per_supplier: "Blerjet sipas Furnitorit",
  sales_vs_purchases: "Shitjet vs Blerjet",
  active_sites: "Kantieret Aktive",
  active_workers: "Punëtorët Aktivë",
  missing_materials: "Materialet që Mungojnë",
  feedbacks: "Përshtypjet",
  site_progress: "Progresi i Kantiereve",
  no_sites: "Asnjë kantier",
  no_stock: "Asnjë stok",
  no_feedback: "Asnjë përshtypje",
  no_missing_materials: "Asnjë material i munguar",
  ai_suggestions: "Sugjerime IA",
  chat_with_ai: "Bisedo me IA",
  new_cantiere: "Kantier i Ri",
  new_user: "Përdorues i Ri",
  recent_feedback: "Përshtypjet e Fundit",
  active_status: "Aktiv",
  paused_status: "Pushim",
  completed_status: "Përfunduar",
  urgent: "Urgjent",
  normal: "Normal",
  
  // Cassa extra
  data_movimento: "Data e Lëvizjes",
  client_name: "Emri i Klientit",
  mq: "m²",
  prezzo_mq: "Çmimi/m²",
  prezzo_vendita: "Çmimi i Shitjes",
  valore_totale: "Vlera Totale",
  nuova_permuta: "Përmutat e Re",
  proprieta: "Prona",
  venduto: "Shitur",
  non_venduto: "Pa Shitur",
  registra_vendita: "Regjistro Shitjen",
  numero_rate: "Numri i Kësteve",
  nuovo_pagamento: "Pagesë e Re",
  data_pagamento: "Data e Pagesës",
  importo_contanti: "Shuma Cash",
  importo_banca: "Shuma Bankë",
  metodo_pagamento: "Metoda e Pagesës",
  select_bank: "Zgjidh Bankën",
  currency: "Valuta",
  total: "Totali",
  delete_confirm: "Je i sigurt që dëshiron të fshish?",
  deleted: "U fshi",
  saved_successfully: "U ruajt me sukses",
  sales: "Shitjet",
  purchases: "Blerjet",
  status: "Statusi",
  
  // Months
  january: "Janar",
  february: "Shkurt",
  march: "Mars",
  april: "Prill",
  may: "Maj",
  june: "Qershor",
  july: "Korrik",
  august: "Gusht",
  september: "Shtator",
  october: "Tetor",
  november: "Nëntor",
  december: "Dhjetor",
  
  // Error messages
  error_generic: "Gabim",
  error_loading: "Gabim në ngarkimin e të dhënave",
  error_saving: "Gabim në ruajtje",
  error_deleting: "Gabim në fshirje",
  error_connection: "Gabim në lidhje",
  error_gps: "Gabim GPS",
  error_upload: "Gabim në ngarkim",
  error_export_pdf: "Gabim në eksportimin PDF",
  error_export_excel: "Gabim në eksportimin Excel",
  
  // Success messages
  success_saved: "U ruajt me sukses",
  success_deleted: "U fshi me sukses",
  success_created: "U krijua me sukses",
  success_updated: "U përditësua me sukses",
  
  // Alerts
  no_active_alerts: "Asnjë alert aktiv - Gjithçka në rregull!",
  no_resolved_alerts: "Asnjë alert i zgjidhur",
  total_alerts: "Totali i Alerteve",
  
  // Reports
  ai_tips_title: "Këshilla IA",
  generate_report: "Gjenero Raportin",
  generating_report: "Duke gjeneruar raportin me analizë IA...",
  click_to_generate: "Kliko 'Rifresko' për të gjeneruar raportin mujor me analizë IA",
  monthly_report: "Raporti Mujor",
  refresh: "Rifresko",
  
  // Notifications
  mark_all_read: "Shëno të gjitha si të lexuara",
  
  // Cantiere statuses
  active: "Aktiv",
  closed: "Mbyllur",
  paused: "Pushim",
  completed: "Përfunduar",
  in_progress: "Në Progres",
  
  // Invoice/Materials
  no_materials_to_invoice: "Asnjë material për të faturuar",
  add_from_purchase_invoices: "Shto materiale nga faturat e blerjes",
  invoice_notes_placeholder: "Shënime shtesë...",
  
  // Misc UI
  send_all_to: "Dërgo të gjitha te...",
  clear_history: "Pastro",
  file_upload_error: "Gabim gjatë ngarkimit të skedarit",
  no_cantiere_assigned: "Asnjë kantier i caktuar",
  workers: "Punëtorët",
  articles: "Artikuj",
  others: "të tjera",
  deposit: "Akonto",
  
  // Payment
  rata_paid: "Rata u shënua si e paguar dhe u regjistrua në arkë",
  
  // Cantiere Form
  cantiere_name: "Emri i Kantierit",
  address: "Adresa",
  client_name: "Emri i Klientit",
  client_phone: "Telefoni i Klientit",
  capo_cantiere: "Shefi i Kantierit",
  start_date: "Data e Fillimit",
  end_date: "Data e Përfundimit të Parashikuar",
  budget: "Buxheti",
  description: "Përshkrimi",
  saving: "Duke ruajtur...",
  select_product: "Zgjidh produktin",
  notes_placeholder: "Shto shënime opsionale...",
  paused: "Në Pushim",
  
  // CassaPage
  buyer_name: "Emri i Blerësit",
  deposit_amount: "Shuma e Akontit",
  installment_amount: "Shuma e Këstit",
  select_bank: "Zgjidh Bankën",
  
  // Run check
  run_check: "Ekzekuto Kontrollin",
};

const LanguageContext = createContext();

export const LanguageProvider = ({ children }) => {
  const t = (key) => {
    return translations[key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language: 'al', setLanguage: () => {}, t }}>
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
