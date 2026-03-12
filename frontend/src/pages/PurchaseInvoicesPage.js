import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { ScrollArea } from '../components/ui/scroll-area';
import { Select as ShadcnSelect, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import ReactSelect from 'react-select';
import { 
  FileText, Plus, Search, Eye, Trash2, Upload, Building2, Warehouse, 
  Euro, Calendar, CheckCircle, Clock, XCircle, Send, Split, Copy, Download
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const PurchaseInvoicesPage = () => {
  const { t } = useLanguage();
  const fileInputRef = useRef(null);
  const [fatture, setFatture] = useState([]);
  const [fornitori, setFornitori] = useState([]);
  const [cantieri, setCantieri] = useState([]);
  const [magazzini, setMagazzini] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [showViewDialog, setShowViewDialog] = useState(false);
  const [showUploadDialog, setShowUploadDialog] = useState(false);
  const [showSendAllDialog, setShowSendAllDialog] = useState(false);
  const [showPaymentDialog, setShowPaymentDialog] = useState(false);
  const [selectedFattura, setSelectedFattura] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [uploadFornitoreId, setUploadFornitoreId] = useState('');
  const [parsedItems, setParsedItems] = useState([]);
  
  // Lista banche
  const BANCHE = [
    "OTP Bank",
    "Raiffeisen Bank",
    "BKT",
    "Union Bank",
    "Credins Bank",
    "Intesa San Paolo"
  ];
  
  // Payment form
  const [paymentForm, setPaymentForm] = useState({
    metodo_pagamento: 'contanti',
    valuta: 'EUR',
    importo_pagato: '',
    banca_nome: '',
    data_pagamento: new Date().toISOString().split('T')[0],
    notes: ''
  });
  // For "Send All" feature
  const [sendAllType, setSendAllType] = useState('cantiere');
  const [sendAllDestination, setSendAllDestination] = useState('');
  
  const [formData, setFormData] = useState({
    fornitore_id: '',
    serial_number: '',      // Nr. Serial (es. 4256)
    invoice_number: '',     // Nr. i Faturës (es. 193383)
    invoice_date: '',
    due_date: '',
    currency: 'EUR',
    vat_rate: 20,
    notes: '',
    items: [{ 
      code: '',
      description: '', 
      quantity: 1, 
      unit_price: 0, 
      unit: 'pz', 
      original_quantity: 1, // Track original quantity for splitting
      destinations: [{ type: 'cantiere', id: '', quantity: 1 }] // Multiple destinations per item
    }]
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [fattureRes, fornitoriRes, cantieriRes, magazziniRes] = await Promise.all([
        axios.get(`${API}/fatture-acquisto`),
        axios.get(`${API}/fornitori`),
        axios.get(`${API}/cantieri`),
        axios.get(`${API}/magazzini`)
      ]);
      setFatture(fattureRes.data);
      setFornitori(fornitoriRes.data);
      setCantieri(cantieriRes.data.filter(c => c.status === 'attivo'));
      setMagazzini(magazziniRes.data);
    } catch (err) {
      console.error('Error:', err);
      toast.error(t('error'));
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({
      fornitore_id: '',
      serial_number: '',
      invoice_number: '',
      invoice_date: '',
      due_date: '',
      currency: 'EUR',
      vat_rate: 20,
      notes: '',
      items: [{ 
        code: '',
        description: '', 
        quantity: 1, 
        unit_price: 0, 
        unit: 'pz',
        original_quantity: 1,
        destinations: [{ type: 'cantiere', id: '', quantity: 1 }]
      }]
    });
  };

  const addItem = () => {
    setFormData({
      ...formData,
      items: [...formData.items, { 
        code: '',
        description: '', 
        quantity: 1, 
        unit_price: 0, 
        unit: 'pz',
        original_quantity: 1,
        destinations: [{ type: 'cantiere', id: '', quantity: 1 }]
      }]
    });
  };

  const removeItem = (index) => {
    if (formData.items.length === 1) return;
    setFormData({
      ...formData,
      items: formData.items.filter((_, i) => i !== index)
    });
  };

  const exportPDFAlbanese = async (fatturaId, numero) => {
    try {
      const response = await axios.get(`${API}/fatture-acquisto/${fatturaId}/export/pdf-albanese`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Fatura_Blerje_${numero || fatturaId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Fatura Blerje PDF scaricata');
    } catch (err) {
      console.error('PDF Albanian export error:', err);
      toast.error(t('error_export_pdf') || 'Gabim në eksportimin PDF');
    }
  };

  const updateItem = (index, field, value) => {
    const newItems = [...formData.items];
    newItems[index][field] = value;
    
    // When quantity changes, update original_quantity and reset destinations
    if (field === 'quantity') {
      newItems[index].original_quantity = value;
      newItems[index].destinations = [{ type: 'cantiere', id: '', quantity: value }];
    }
    
    setFormData({ ...formData, items: newItems });
  };

  // Add a new destination to an item (for splitting)
  const addDestination = (itemIndex) => {
    const newItems = [...formData.items];
    const item = newItems[itemIndex];
    const usedQty = item.destinations.reduce((sum, d) => sum + (d.quantity || 0), 0);
    const remaining = item.original_quantity - usedQty;
    
    if (remaining <= 0) {
      toast.error(t('no_quantity_remaining') || 'Nessuna quantità rimanente da assegnare');
      return;
    }
    
    item.destinations.push({ type: 'cantiere', id: '', quantity: remaining });
    setFormData({ ...formData, items: newItems });
  };

  // Remove a destination from an item
  const removeDestination = (itemIndex, destIndex) => {
    const newItems = [...formData.items];
    if (newItems[itemIndex].destinations.length <= 1) return;
    newItems[itemIndex].destinations.splice(destIndex, 1);
    setFormData({ ...formData, items: newItems });
  };

  // Update a destination
  const updateDestination = (itemIndex, destIndex, field, value) => {
    const newItems = [...formData.items];
    newItems[itemIndex].destinations[destIndex][field] = value;
    
    // Reset id when type changes
    if (field === 'type') {
      newItems[itemIndex].destinations[destIndex].id = '';
    }
    
    setFormData({ ...formData, items: newItems });
  };

  // Calculate remaining quantity for an item
  const getRemainingQuantity = (item) => {
    const usedQty = item.destinations.reduce((sum, d) => sum + (d.quantity || 0), 0);
    return item.original_quantity - usedQty;
  };

  // Send all items to a single destination
  const handleSendAll = () => {
    if (!sendAllDestination) {
      toast.error(t('select_destination') || 'Seleziona una destinazione');
      return;
    }
    
    const newItems = formData.items.map(item => ({
      ...item,
      destinations: [{ type: sendAllType, id: sendAllDestination, quantity: item.original_quantity }]
    }));
    
    setFormData({ ...formData, items: newItems });
    setShowSendAllDialog(false);
    toast.success(t('all_items_assigned') || 'Tutti gli articoli assegnati');
  };

  const calculateTotal = () => {
    return formData.items.reduce((sum, item) => sum + (item.original_quantity * item.unit_price), 0);
  };

  const calculateVat = () => {
    const subtotal = calculateTotal();
    return subtotal * (formData.vat_rate / 100);
  };

  const calculateTotalWithVat = () => {
    return calculateTotal() + calculateVat();
  };

  // Flatten items with multiple destinations into separate items for API
  const prepareItemsForSubmit = () => {
    const flatItems = [];
    formData.items.forEach(item => {
      item.destinations.forEach(dest => {
        if (dest.id && dest.quantity > 0) {
          flatItems.push({
            code: item.code,
            description: item.description,
            quantity: dest.quantity,
            unit_price: item.unit_price,
            unit: item.unit,
            destination_type: dest.type,
            destination_id: dest.id
          });
        }
      });
    });
    return flatItems;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.fornitore_id) {
      toast.error(t('select_supplier') || 'Seleziona un fornitore');
      return;
    }
    
    // Validate all items have complete destinations
    let hasError = false;
    formData.items.forEach((item, idx) => {
      if (!item.description) {
        toast.error(`${t('item') || 'Articolo'} ${idx + 1}: ${t('description_required') || 'Descrizione richiesta'}`);
        hasError = true;
        return;
      }
      
      const totalAssigned = item.destinations.reduce((sum, d) => sum + (d.quantity || 0), 0);
      if (Math.abs(totalAssigned - item.original_quantity) > 0.01) {
        toast.error(`${item.description}: ${t('quantity_mismatch') || 'La quantità assegnata non corrisponde al totale'}`);
        hasError = true;
        return;
      }
      
      item.destinations.forEach((dest, dIdx) => {
        if (!dest.id) {
          toast.error(`${item.description}: ${t('select_destination') || 'Seleziona destinazione'} ${dIdx + 1}`);
          hasError = true;
        }
      });
    });
    
    if (hasError) return;
    
    try {
      const submitData = {
        ...formData,
        items: prepareItemsForSubmit()
      };
      
      await axios.post(`${API}/fatture-acquisto`, submitData);
      toast.success(t('invoice_created') || 'Fattura acquisto creata');
      fetchData();
      setShowNewDialog(false);
      resetForm();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const handleViewFattura = async (fattura) => {
    try {
      const res = await axios.get(`${API}/fatture-acquisto/${fattura.id}`);
      setSelectedFattura(res.data);
      setShowViewDialog(true);
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const handleStatusChange = async (fattura, newStatus) => {
    if (newStatus === 'paid') {
      // Open payment dialog instead of direct status change
      openPaymentDialog(fattura);
      return;
    }
    
    try {
      await axios.put(`${API}/fatture-acquisto/${fattura.id}/status?status=${newStatus}`);
      toast.success(t('status_updated') || 'Stato aggiornato');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const openPaymentDialog = (fattura) => {
    setSelectedFattura(fattura);
    setPaymentForm({
      metodo_pagamento: 'contanti',
      valuta: fattura.currency || 'EUR',
      importo_pagato: (fattura.total || fattura.totale || 0).toString(),
      banca_nome: '',
      data_pagamento: new Date().toISOString().split('T')[0],
      notes: ''
    });
    setShowPaymentDialog(true);
  };

  const handleRegisterPayment = async (e) => {
    e.preventDefault();
    if (!selectedFattura) return;
    
    if (paymentForm.metodo_pagamento === 'banca' && !paymentForm.banca_nome) {
      toast.error('Seleziona una banca');
      return;
    }
    
    try {
      await axios.post(`${API}/fatture-acquisto/${selectedFattura.id}/registra-pagamento`, {
        metodo_pagamento: paymentForm.metodo_pagamento,
        valuta: paymentForm.valuta,
        importo_pagato: parseFloat(paymentForm.importo_pagato),
        banca_nome: paymentForm.metodo_pagamento === 'banca' ? paymentForm.banca_nome : null,
        data_pagamento: paymentForm.data_pagamento,
        notes: paymentForm.notes
      });
      
      toast.success('Pagamento registrato e uscita in Cassa');
      setShowPaymentDialog(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const handleDelete = async (fattura) => {
    if (!window.confirm(t('confirm_delete') || 'Confermi l\'eliminazione?')) return;
    
    try {
      await axios.delete(`${API}/fatture-acquisto/${fattura.id}`);
      toast.success(t('invoice_deleted') || 'Fattura eliminata');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    if (!uploadFornitoreId) {
      toast.error(t('select_supplier_first') || 'Seleziona prima un fornitore');
      return;
    }
    
    const formDataUpload = new FormData();
    formDataUpload.append('file', file);
    formDataUpload.append('fornitore_id', uploadFornitoreId);
    
    try {
      const res = await axios.post(`${API}/fatture-acquisto/upload`, formDataUpload, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      
      toast.success(`${res.data.message}`);
      
      // Pre-fill form with parsed data
      if (res.data.parsed_items && res.data.parsed_items.length > 0) {
        setParsedItems(res.data.parsed_items);
        setFormData({
          ...formData,
          fornitore_id: uploadFornitoreId,
          invoice_number: res.data.invoice_number || '',
          invoice_date: res.data.invoice_date || '',
          vat_rate: res.data.vat_rate || 20,
          items: res.data.parsed_items.map(item => ({
            code: item.code || '',
            description: item.description,
            quantity: item.quantity,
            unit_price: item.unit_price,
            unit: item.unit || 'pz',
            original_quantity: item.quantity,
            destinations: [{ type: 'cantiere', id: '', quantity: item.quantity }]
          }))
        });
        setShowUploadDialog(false);
        setShowNewDialog(true);
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || t('upload_error') || 'Gabim në ngarkim');
    }
    
    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const getStatusBadge = (status) => {
    const config = {
      pending: { color: 'bg-yellow-100 text-yellow-800', icon: Clock, label: 'In Attesa' },
      paid: { color: 'bg-green-100 text-green-800', icon: CheckCircle, label: 'Pagata' },
      cancelled: { color: 'bg-red-100 text-red-800', icon: XCircle, label: 'Annullata' }
    };
    const c = config[status] || config.pending;
    return (
      <Badge className={`${c.color} flex items-center gap-1`}>
        <c.icon className="w-3 h-3" />
        {t(status) || c.label}
      </Badge>
    );
  };

  const filteredFatture = fatture.filter(f => {
    const matchesSearch = f.fornitore_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      f.invoice_number?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || f.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const fornitoreOptions = fornitori.map(f => ({ value: f.id, label: f.name }));
  const cantiereOptions = cantieri.map(c => ({ value: c.id, label: c.name }));
  const magazzinoOptions = magazzini.map(m => ({ value: m.id, label: m.name }));

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {t('purchase_invoices') || 'Fatture Acquisto'}
          </h1>
          <p className="text-slate-600 dark:text-slate-400">
            {t('manage_purchase_invoices') || 'Gestisci le fatture di acquisto dai fornitori'}
          </p>
        </div>
        
        <div className="flex gap-2">
          {/* Upload Button */}
          <Dialog open={showUploadDialog} onOpenChange={setShowUploadDialog}>
            <DialogTrigger asChild>
              <Button variant="outline" data-testid="upload-invoice-btn">
                <Upload className="w-4 h-4 mr-2" />
                {t('upload') || 'Upload'}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t('upload_invoice') || 'Carica Fattura'}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label>{t('supplier') || 'Fornitore'} *</Label>
                  <ReactSelect
                    options={fornitoreOptions}
                    value={fornitoreOptions.find(o => o.value === uploadFornitoreId)}
                    onChange={(selected) => setUploadFornitoreId(selected?.value || '')}
                    placeholder={t('select_supplier') || 'Seleziona fornitore...'}
                    className="react-select-container"
                    classNamePrefix="react-select"
                  />
                </div>
                <div>
                  <Label>{t('file') || 'File'} (PDF/XML)</Label>
                  <Input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.xml"
                    onChange={handleUpload}
                    data-testid="upload-file-input"
                  />
                </div>
                <p className="text-sm text-slate-500">
                  {t('upload_hint') || 'Carica un file PDF o XML. Il sistema estrarrà automaticamente gli articoli.'}
                </p>
              </div>
            </DialogContent>
          </Dialog>
          
          {/* New Invoice Button */}
          <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
            <DialogTrigger asChild>
              <Button onClick={() => { resetForm(); }} data-testid="add-purchase-invoice-btn">
                <Plus className="w-4 h-4 mr-2" />
                {t('new_invoice') || 'Faturë e Re'}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{t('new_purchase_invoice') || 'Faturë e Re Blerjeje'}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Header Fields */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="col-span-2">
                    <Label>{t('supplier') || 'Furnitori'} *</Label>
                    <ReactSelect
                      options={fornitoreOptions}
                      value={fornitoreOptions.find(o => o.value === formData.fornitore_id)}
                      onChange={(selected) => setFormData({...formData, fornitore_id: selected?.value || ''})}
                      placeholder={t('select_supplier') || 'Zgjidh...'}
                      className="react-select-container"
                      classNamePrefix="react-select"
                    />
                  </div>
                  <div>
                    <Label>Nr. Serial</Label>
                    <Input
                      value={formData.serial_number}
                      onChange={(e) => setFormData({...formData, serial_number: e.target.value})}
                      placeholder="4256"
                    />
                  </div>
                  <div>
                    <Label>Numri i Faturës</Label>
                    <Input
                      value={formData.invoice_number}
                      onChange={(e) => setFormData({...formData, invoice_number: e.target.value})}
                      placeholder="193383"
                    />
                  </div>
                  <div>
                    <Label>{t('currency') || 'Monedha'}</Label>
                    <ShadcnSelect 
                      value={formData.currency} 
                      onValueChange={(v) => setFormData({...formData, currency: v})}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="EUR">EUR (€)</SelectItem>
                        <SelectItem value="ALL">ALL (Lek)</SelectItem>
                      </SelectContent>
                    </ShadcnSelect>
                  </div>
                  <div>
                    <Label>{t('invoice_date') || 'Data e Faturës'}</Label>
                    <Input
                      type="date"
                      value={formData.invoice_date}
                      onChange={(e) => setFormData({...formData, invoice_date: e.target.value})}
                    />
                  </div>
                  <div>
                    <Label>{t('due_date') || 'Data e Pagesës'}</Label>
                    <Input
                      type="date"
                      value={formData.due_date}
                      onChange={(e) => setFormData({...formData, due_date: e.target.value})}
                    />
                  </div>
                </div>
                
                {/* Items */}
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <Label className="text-base font-semibold">{t('items') || 'Artikujt'} ({formData.items.length})</Label>
                    <div className="flex gap-2">
                      {/* Send All Button */}
                      <Button 
                        type="button" 
                        variant="outline" 
                        size="sm"
                        onClick={() => setShowSendAllDialog(true)}
                        className="bg-green-50 border-green-200 text-green-700 hover:bg-green-100"
                      >
                        <Send className="w-4 h-4 mr-1" />
                        {t('send_all_to') || 'Invia tutto a...'}
                      </Button>
                      <Button type="button" variant="outline" size="sm" onClick={addItem}>
                        <Plus className="w-4 h-4 mr-1" />
                        {t('add_item') || 'Shto Artikull'}
                      </Button>
                    </div>
                  </div>
                  
                  <div className="space-y-3 max-h-[45vh] overflow-y-auto pr-2">
                    {formData.items.map((item, index) => (
                      <div key={index} className="p-3 border rounded-lg bg-slate-50 dark:bg-slate-800 space-y-3">
                        {/* Item Header - Responsive layout */}
                        {/* Mobile: Stack vertically, Desktop: Grid */}
                        <div className="space-y-2">
                          {/* Row 1: Code + Description + Delete */}
                          <div className="flex gap-2 items-end">
                            <div className="w-20 flex-shrink-0">
                              <Label className="text-xs">{t('code') || 'Kodi'}</Label>
                              <Input
                                value={item.code || ''}
                                onChange={(e) => updateItem(index, 'code', e.target.value)}
                                placeholder="COD"
                                className="text-xs"
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <Label className="text-xs">{t('description') || 'Përshkrimi'}</Label>
                              <Input
                                value={item.description}
                                onChange={(e) => updateItem(index, 'description', e.target.value)}
                                placeholder="Nome articolo"
                              />
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => removeItem(index)}
                              className="text-red-500 h-9 w-9 p-0 flex-shrink-0"
                              disabled={formData.items.length === 1}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                          
                          {/* Row 2: Qty, Unit, Price, Total */}
                          <div className="grid grid-cols-4 gap-2">
                            <div>
                              <Label className="text-xs">{t('quantity') || 'Sasia'}</Label>
                              <Input
                                type="text"
                                inputMode="decimal"
                                value={item.original_quantity}
                                onChange={(e) => {
                                  const val = e.target.value.replace(',', '.');
                                  updateItem(index, 'quantity', parseFloat(val) || 0);
                                }}
                                className="text-center"
                              />
                            </div>
                            <div>
                              <Label className="text-xs">{t('unit') || 'Njësia'}</Label>
                              <Input
                                value={item.unit || 'pz'}
                                onChange={(e) => updateItem(index, 'unit', e.target.value)}
                                placeholder="pz"
                                className="text-center text-xs"
                              />
                            </div>
                            <div>
                              <Label className="text-xs">{t('unit_price') || 'Çmimi'}</Label>
                              <Input
                                type="text"
                                inputMode="decimal"
                                value={item.unit_price}
                                onChange={(e) => {
                                  const val = e.target.value.replace(',', '.');
                                  updateItem(index, 'unit_price', parseFloat(val) || 0);
                                }}
                                className="text-center"
                              />
                            </div>
                            <div>
                              <Label className="text-xs">{t('total') || 'Totali'}</Label>
                              <div className="h-9 px-2 flex items-center justify-center bg-slate-100 dark:bg-slate-700 rounded-md text-sm font-semibold text-emerald-600">
                                {formData.currency === 'EUR' ? '€' : 'L'}{(item.original_quantity * item.unit_price).toFixed(2)}
                              </div>
                            </div>
                          </div>
                        </div>
                        
                        {/* Destinations */}
                        <div className="border-t pt-2 mt-2">
                          <div className="flex justify-between items-center mb-2">
                            <Label className="text-xs font-medium text-slate-600">
                              {t('destinations') || 'Destinacionet'} 
                              {getRemainingQuantity(item) !== 0 && (
                                <span className={`ml-2 ${getRemainingQuantity(item) > 0 ? 'text-orange-500' : 'text-red-500'}`}>
                                  ({getRemainingQuantity(item) > 0 ? '+' : ''}{getRemainingQuantity(item).toFixed(2)})
                                </span>
                              )}
                            </Label>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => addDestination(index)}
                              className="text-blue-600 h-6 px-2"
                            >
                              <Split className="w-3 h-3 mr-1" />
                              {t('split') || 'Ndaj'}
                            </Button>
                          </div>
                          
                          {item.destinations.map((dest, destIndex) => (
                            <div key={destIndex} className="flex flex-wrap gap-2 items-center mb-2">
                              {/* Quantity */}
                              <div className="w-16 flex-shrink-0">
                                <Input
                                  type="text"
                                  inputMode="decimal"
                                  value={dest.quantity}
                                  onChange={(e) => {
                                    const val = e.target.value.replace(',', '.');
                                    updateDestination(index, destIndex, 'quantity', parseFloat(val) || 0);
                                  }}
                                  className="text-sm text-center"
                                  placeholder="Qtà"
                                />
                              </div>
                              {/* Type buttons */}
                              <div className="flex gap-1 flex-shrink-0">
                                <Button
                                  type="button"
                                  variant={dest.type === 'cantiere' ? 'default' : 'outline'}
                                  size="sm"
                                  className="h-9 w-9 p-0"
                                  onClick={() => updateDestination(index, destIndex, 'type', 'cantiere')}
                                >
                                  <Building2 className="w-4 h-4" />
                                </Button>
                                <Button
                                  type="button"
                                  variant={dest.type === 'magazzino' ? 'default' : 'outline'}
                                  size="sm"
                                  className="h-9 w-9 p-0"
                                  onClick={() => updateDestination(index, destIndex, 'type', 'magazzino')}
                                >
                                  <Warehouse className="w-4 h-4" />
                                </Button>
                              </div>
                              {/* Select destination */}
                              <div className="flex-1 min-w-[120px]">
                                <ReactSelect
                                  options={dest.type === 'cantiere' ? cantiereOptions : magazzinoOptions}
                                  value={(dest.type === 'cantiere' ? cantiereOptions : magazzinoOptions)
                                    .find(o => o.value === dest.id)}
                                  onChange={(selected) => updateDestination(index, destIndex, 'id', selected?.value || '')}
                                  placeholder={dest.type === 'cantiere' ? 'Zgjidh Kantierin' : 'Zgjidh Magazinën'}
                                  className="react-select-container text-sm"
                                  classNamePrefix="react-select"
                                  menuPortalTarget={document.body}
                                  styles={{ menuPortal: base => ({ ...base, zIndex: 9999 }) }}
                                />
                              </div>
                              {/* Remove button */}
                              {item.destinations.length > 1 && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => removeDestination(index, destIndex)}
                                  className="text-red-500 h-9 w-9 p-0 flex-shrink-0"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </Button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                
                {/* Invoice Totals Summary */}
                <div className="p-4 bg-slate-100 dark:bg-slate-800 rounded-lg space-y-3">
                  {/* VAT Rate Selector */}
                  <div className="flex items-center justify-between">
                    <Label className="text-sm">{t('vat_rate') || 'Norma TVSH'} (%)</Label>
                    <div className="w-24">
                      <Input
                        type="text"
                        inputMode="decimal"
                        value={formData.vat_rate}
                        onChange={(e) => {
                          const val = e.target.value.replace(',', '.');
                          setFormData({...formData, vat_rate: parseFloat(val) || 0});
                        }}
                        className="text-right"
                      />
                    </div>
                  </div>
                  
                  {/* Subtotal */}
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-slate-600 dark:text-slate-400">{t('subtotal') || 'Nëntotali'}</span>
                    <span className="font-medium">
                      {formData.currency === 'EUR' ? '€' : 'L'} {calculateTotal().toFixed(2)}
                    </span>
                  </div>
                  
                  {/* VAT Amount */}
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-slate-600 dark:text-slate-400">
                      TVSH ({formData.vat_rate}%)
                    </span>
                    <span className="font-medium">
                      {formData.currency === 'EUR' ? '€' : 'L'} {calculateVat().toFixed(2)}
                    </span>
                  </div>
                  
                  {/* Divider */}
                  <div className="border-t border-slate-300 dark:border-slate-600"></div>
                  
                  {/* Total with VAT */}
                  <div className="flex justify-between items-center">
                    <span className="font-semibold">{t('total_with_vat') || 'Totali me TVSH'}</span>
                    <span className="font-bold text-xl text-emerald-600">
                      {formData.currency === 'EUR' ? '€' : 'L'} {calculateTotalWithVat().toFixed(2)}
                    </span>
                  </div>
                </div>
                
                {/* Notes */}
                <div>
                  <Label>{t('notes') || 'Note'}</Label>
                  <Textarea
                    value={formData.notes}
                    onChange={(e) => setFormData({...formData, notes: e.target.value})}
                    rows={2}
                  />
                </div>
                
                <div className="flex justify-end gap-2 pt-4">
                  <Button type="button" variant="outline" onClick={() => setShowNewDialog(false)}>
                    {t('cancel') || 'Annulla'}
                  </Button>
                  <Button type="submit" data-testid="save-purchase-invoice-btn">
                    {t('save') || 'Salva'}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Send All Dialog */}
      <Dialog open={showSendAllDialog} onOpenChange={setShowSendAllDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Send className="w-5 h-5 text-green-600" />
              {t('send_all_to') || 'Invia tutto a...'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <p className="text-sm text-slate-500">
              {t('send_all_description') || 'Assegna tutti gli articoli a un\'unica destinazione'}
            </p>
            
            <div>
              <Label>{t('destination_type') || 'Tipo Destinazione'}</Label>
              <div className="flex gap-2 mt-2">
                <Button
                  type="button"
                  variant={sendAllType === 'cantiere' ? 'default' : 'outline'}
                  className="flex-1"
                  onClick={() => { setSendAllType('cantiere'); setSendAllDestination(''); }}
                >
                  <Building2 className="w-4 h-4 mr-2" />
                  {t('site') || 'Cantiere'}
                </Button>
                <Button
                  type="button"
                  variant={sendAllType === 'magazzino' ? 'default' : 'outline'}
                  className="flex-1"
                  onClick={() => { setSendAllType('magazzino'); setSendAllDestination(''); }}
                >
                  <Warehouse className="w-4 h-4 mr-2" />
                  {t('warehouse') || 'Magazzino'}
                </Button>
              </div>
            </div>
            
            <div>
              <Label>{sendAllType === 'cantiere' ? (t('select_site') || 'Seleziona Cantiere') : (t('select_warehouse') || 'Seleziona Magazzino')}</Label>
              <ReactSelect
                options={sendAllType === 'cantiere' ? cantiereOptions : magazzinoOptions}
                value={(sendAllType === 'cantiere' ? cantiereOptions : magazzinoOptions).find(o => o.value === sendAllDestination)}
                onChange={(selected) => setSendAllDestination(selected?.value || '')}
                placeholder={t('select') || 'Seleziona...'}
                className="react-select-container mt-1"
                classNamePrefix="react-select"
              />
            </div>
            
            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => setShowSendAllDialog(false)}>
                {t('cancel') || 'Annulla'}
              </Button>
              <Button 
                type="button" 
                onClick={handleSendAll}
                className="bg-green-600 hover:bg-green-700"
              >
                <Send className="w-4 h-4 mr-2" />
                {t('confirm') || 'Conferma'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder={t('search') || 'Cerca...'}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        <ShadcnSelect value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('all') || 'Tutti'}</SelectItem>
            <SelectItem value="pending">{t('pending') || 'In Attesa'}</SelectItem>
            <SelectItem value="paid">{t('paid') || 'Pagata'}</SelectItem>
            <SelectItem value="cancelled">{t('cancelled') || 'Annullata'}</SelectItem>
          </SelectContent>
        </ShadcnSelect>
      </div>

      {/* Invoices List */}
      {filteredFatture.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <FileText className="w-12 h-12 mx-auto text-slate-300 mb-4" />
            <p className="text-slate-500">{t('no_invoices') || 'Nessuna fattura trovata'}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredFatture.map((fattura) => (
            <Card key={fattura.id} className="hover:shadow-md transition-shadow" data-testid={`invoice-card-${fattura.id}`}>
              <CardContent className="p-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-semibold">{fattura.fornitore_name}</h3>
                      {getStatusBadge(fattura.status)}
                    </div>
                    <div className="flex flex-wrap gap-4 text-sm text-slate-500">
                      {(fattura.serial_number || fattura.invoice_number) && (
                        <span className="flex items-center gap-1">
                          <FileText className="w-3 h-3" />
                          {fattura.serial_number && <span className="font-medium">S:{fattura.serial_number}</span>}
                          {fattura.serial_number && fattura.invoice_number && ' / '}
                          {fattura.invoice_number && <span>Nr:{fattura.invoice_number}</span>}
                        </span>
                      )}
                      {fattura.invoice_date && (
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {new Date(fattura.invoice_date).toLocaleDateString()}
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Euro className="w-3 h-3" />
                        {fattura.currency} {fattura.subtotal?.toFixed(2)}
                      </span>
                    </div>
                  </div>
                  
                  <div className="flex gap-2">
                    {fattura.status === 'pending' && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleStatusChange(fattura, 'paid')}
                      >
                        <CheckCircle className="w-4 h-4 mr-1" />
                        {t('mark_paid') || 'Segna Pagata'}
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleViewFattura(fattura)}
                    >
                      <Eye className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => exportPDFAlbanese(fattura.id, fattura.numero_fattura)}
                      title="Fatura Blerje PDF"
                      className="text-blue-500 hover:text-blue-600"
                    >
                      <Download className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(fattura)}
                      className="text-red-500 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* View Invoice Dialog */}
      <Dialog open={showViewDialog} onOpenChange={setShowViewDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5" />
              {t('invoice_details') || 'Dettagli Fattura'}
            </DialogTitle>
          </DialogHeader>
          {selectedFattura && (
            <div className="space-y-4">
              {/* Header */}
              <div className="grid grid-cols-2 gap-4 p-4 bg-slate-50 dark:bg-slate-800 rounded-lg">
                <div>
                  <p className="text-sm text-slate-500">{t('supplier') || 'Fornitore'}</p>
                  <p className="font-semibold">{selectedFattura.fornitore?.name}</p>
                  {selectedFattura.fornitore?.nipt && (
                    <p className="text-sm">NIPT: {selectedFattura.fornitore.nipt}</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-sm text-slate-500">{t('invoice_number') || 'N. Fattura'}</p>
                  <p className="font-semibold">{selectedFattura.invoice_number || '-'}</p>
                  <p className="text-sm">
                    {selectedFattura.invoice_date 
                      ? new Date(selectedFattura.invoice_date).toLocaleDateString() 
                      : '-'}
                  </p>
                </div>
              </div>
              
              {/* Items */}
              <ScrollArea className="max-h-[40vh]">
                <div className="space-y-2">
                  {selectedFattura.items?.map((item, index) => (
                    <div 
                      key={index}
                      className="flex justify-between items-center p-3 border rounded-lg"
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          {item.code && (
                            <span className="text-xs bg-slate-200 dark:bg-slate-700 px-2 py-0.5 rounded">
                              {item.code}
                            </span>
                          )}
                          <p className="font-medium">{item.description}</p>
                        </div>
                        <p className="text-sm text-slate-500">
                          {item.quantity} {item.unit} × {selectedFattura.currency === 'EUR' ? '€' : 'L'}{item.unit_price?.toFixed(2)}
                        </p>
                        <div className="flex items-center gap-1 mt-1 text-xs text-slate-400">
                          {item.destination_type === 'cantiere' 
                            ? <Building2 className="w-3 h-3" />
                            : <Warehouse className="w-3 h-3" />}
                          {item.destination_name}
                        </div>
                      </div>
                      <p className="font-semibold">{selectedFattura.currency === 'EUR' ? '€' : 'L'}{item.total?.toFixed(2)}</p>
                    </div>
                  ))}
                </div>
              </ScrollArea>
              
              {/* Totals Summary */}
              <div className="p-4 bg-slate-100 dark:bg-slate-800 rounded-lg space-y-2">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-slate-600 dark:text-slate-400">{t('subtotal') || 'Totale senza IVA'}</span>
                  <span className="font-medium">
                    {selectedFattura.currency} {selectedFattura.subtotal?.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-slate-600 dark:text-slate-400">
                    {t('vat') || 'IVA'} ({selectedFattura.vat_rate || 20}%)
                  </span>
                  <span className="font-medium">
                    {selectedFattura.currency} {selectedFattura.vat_amount?.toFixed(2) || '0.00'}
                  </span>
                </div>
                <div className="border-t border-slate-300 dark:border-slate-600 pt-2 mt-2"></div>
                <div className="flex justify-between items-center">
                  <span className="font-semibold">{t('total_with_vat') || 'Totale con IVA'}</span>
                  <span className="font-bold text-xl text-brand-blue">
                    {selectedFattura.currency} {selectedFattura.total_with_vat?.toFixed(2) || selectedFattura.subtotal?.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Payment Dialog */}
      <Dialog open={showPaymentDialog} onOpenChange={setShowPaymentDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-barlow uppercase">Registra Pagamento Fornitore</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRegisterPayment} className="space-y-4 pt-4">
            {selectedFattura && (
              <div className="p-3 bg-red-50 dark:bg-red-900/20 rounded-lg mb-4">
                <p className="font-semibold">{selectedFattura.invoice_number || selectedFattura.numero}</p>
                <p className="text-sm text-slate-500">{selectedFattura.supplier_name || selectedFattura.fornitore}</p>
                <p className="font-barlow text-xl font-bold text-red-600">
                  €{(selectedFattura.total || selectedFattura.totale || 0).toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </p>
                <p className="text-xs text-red-500 mt-1">Questo pagamento creerà un'USCITA in Cassa</p>
              </div>
            )}

            <div>
              <Label>{t('metodo_pagamento') || 'Metodo Pagamento'}</Label>
              <ShadcnSelect 
                value={paymentForm.metodo_pagamento} 
                onValueChange={(v) => setPaymentForm(prev => ({ ...prev, metodo_pagamento: v, banca_nome: '' }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="contanti">{t('contanti') || 'Contanti'}</SelectItem>
                  <SelectItem value="banca">{t('banca') || 'Banca'}</SelectItem>
                </SelectContent>
              </ShadcnSelect>
            </div>

            {paymentForm.metodo_pagamento === 'banca' && (
              <div>
                <Label>Seleziona Banca *</Label>
                <ShadcnSelect 
                  value={paymentForm.banca_nome} 
                  onValueChange={(v) => setPaymentForm(prev => ({ ...prev, banca_nome: v }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleziona banca..." />
                  </SelectTrigger>
                  <SelectContent>
                    {BANCHE.map(banca => (
                      <SelectItem key={banca} value={banca}>{banca}</SelectItem>
                    ))}
                  </SelectContent>
                </ShadcnSelect>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>{t('currency') || 'Valuta'}</Label>
                <ShadcnSelect 
                  value={paymentForm.valuta} 
                  onValueChange={(v) => setPaymentForm(prev => ({ ...prev, valuta: v }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EUR">EUR (€)</SelectItem>
                    <SelectItem value="LEK">LEK (L)</SelectItem>
                  </SelectContent>
                </ShadcnSelect>
              </div>
              <div>
                <Label>{t('importo') || 'Importo'} *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={paymentForm.importo_pagato}
                  onChange={(e) => setPaymentForm(prev => ({ ...prev, importo_pagato: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div>
              <Label>{t('data_pagamento') || 'Data Pagamento'}</Label>
              <Input
                type="date"
                value={paymentForm.data_pagamento}
                onChange={(e) => setPaymentForm(prev => ({ ...prev, data_pagamento: e.target.value }))}
              />
            </div>

            <div>
              <Label>{t('notes') || 'Note'}</Label>
              <Input
                value={paymentForm.notes}
                onChange={(e) => setPaymentForm(prev => ({ ...prev, notes: e.target.value }))}
                placeholder="Note opzionali..."
              />
            </div>

            <div className="p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
              <p className="text-sm text-amber-700 dark:text-amber-400">
                Il pagamento verrà registrato come <strong>USCITA</strong> dalla Cassa
                {paymentForm.metodo_pagamento === 'banca' && paymentForm.banca_nome && 
                  ` (${paymentForm.banca_nome})`
                }
                {paymentForm.metodo_pagamento === 'contanti' && ' (Contanti)'}
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-4">
              <Button type="button" variant="outline" onClick={() => setShowPaymentDialog(false)}>
                {t('cancel') || 'Annulla'}
              </Button>
              <Button type="submit" className="bg-red-600 hover:bg-red-700">
                Registra Pagamento
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PurchaseInvoicesPage;
