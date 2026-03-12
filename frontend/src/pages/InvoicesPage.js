import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { ScrollArea } from '../components/ui/scroll-area';
import { 
  FileText, Plus, Building2, Euro, Calendar, Download,
  Send, CheckCircle, Clock, Trash2, RefreshCw, AlertCircle,
  Eye, Edit, X, FileSpreadsheet, Printer
} from 'lucide-react';
import { toast } from 'sonner';
import { downloadInvoicePDF, previewInvoicePDF } from '../components/InvoicePDF';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const InvoicesPage = () => {
  const { t } = useLanguage();
  const { canEditFinances, isDirigente, isFinanze } = useAuth();
  const [fatture, setFatture] = useState([]);
  const [cantieri, setCantieri] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [showViewDialog, setShowViewDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showPaymentDialog, setShowPaymentDialog] = useState(false);
  const [selectedFattura, setSelectedFattura] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [exchangeRate, setExchangeRate] = useState(100);
  
  // Lista banche supportate
  const BANCHE = [
    "OTP Bank",
    "Raiffeisen Bank",
    "BKT",
    "Union Bank",
    "Credins Bank",
    "Intesa San Paolo"
  ];
  
  // Payment form state
  const [paymentForm, setPaymentForm] = useState({
    metodo_pagamento: 'contanti',
    valuta: 'EUR',
    importo_pagato: '',
    banca_nome: '',
    data_pagamento: new Date().toISOString().split('T')[0],
    notes: ''
  });
  
  // Form state
  const [formData, setFormData] = useState({
    cantiere_id: '',
    client_name: '',
    client_address: '',
    client_vat: '',
    due_date: '',
    notes: '',
    iva_rate: 20,
    admin_costs_enabled: false,
    admin_costs_rate: 5,
    currency: 'EUR',
    invoice_type: 'F', // F = Fornitura, FV = Fornitura + Manodopera
    labor_hours: 0,
    labor_rate: 25,
    is_situazione: false, // SAL - Stato Avanzamento Lavori
    payment_method: 'contanti', // 'contanti' o 'banca'
    items: [{ description: '', quantity: 1, unit_price: 0, unit: 'pz', code: '', item_type: 'FV' }]
  });

  useEffect(() => {
    fetchData();
    fetchExchangeRate();
  }, []);

  const fetchData = async () => {
    try {
      const [fattureRes, cantieriRes] = await Promise.all([
        axios.get(`${API}/fatture`),
        axios.get(`${API}/cantieri`)
      ]);
      setFatture(fattureRes.data);
      setCantieri(cantieriRes.data);
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchExchangeRate = async () => {
    try {
      const res = await axios.get(`${API}/config/exchange-rate`);
      if (res.data.rate) {
        setExchangeRate(res.data.rate);
      }
    } catch (err) {
      console.log('Using default exchange rate');
    }
  };

  const calculateTotal = () => {
    const subtotal = formData.items.reduce((sum, item) => 
      sum + (item.quantity * item.unit_price), 0
    );
    const laborTotal = formData.invoice_type === 'FV' 
      ? (formData.labor_hours || 0) * (formData.labor_rate || 0)
      : 0;
    const baseTotal = subtotal + laborTotal;
    const ivaRate = formData.iva_rate || 20;
    const tax = baseTotal * (ivaRate / 100);
    const adminCosts = formData.admin_costs_enabled 
      ? baseTotal * ((formData.admin_costs_rate || 0) / 100)
      : 0;
    return { subtotal, laborTotal, tax, adminCosts, total: baseTotal + tax + adminCosts, ivaRate };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const totals = calculateTotal();
    
    try {
      await axios.post(`${API}/fatture`, {
        ...formData,
        subtotal: totals.subtotal,
        labor_hours: formData.invoice_type === 'FV' ? formData.labor_hours : null,
        labor_rate: formData.invoice_type === 'FV' ? formData.labor_rate : null,
        labor_total: totals.laborTotal || null,
        tax_rate: totals.ivaRate,
        tax_amount: totals.tax,
        admin_costs_amount: totals.adminCosts,
        total: totals.total
      });
      toast.success(t('saved_successfully'));
      setShowNewDialog(false);
      resetForm();
      fetchData();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const handleUpdateFattura = async () => {
    if (!selectedFattura) return;
    const totals = calculateTotal();
    
    try {
      await axios.put(`${API}/fatture/${selectedFattura.id}`, {
        ...formData,
        subtotal: totals.subtotal,
        tax_rate: totals.ivaRate,
        tax_amount: totals.tax,
        admin_costs_amount: totals.adminCosts,
        total: totals.total
      });
      toast.success(t('saved_successfully'));
      setShowEditDialog(false);
      setSelectedFattura(null);
      resetForm();
      fetchData();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const resetForm = () => {
    setFormData({
      cantiere_id: '',
      client_name: '',
      client_address: '',
      client_vat: '',
      due_date: '',
      notes: '',
      iva_rate: 20,
      admin_costs_enabled: false,
      admin_costs_rate: 5,
      currency: 'EUR',
      is_situazione: false,
      payment_method: 'contanti',
      items: [{ description: '', quantity: 1, unit_price: 0, unit: 'pz' }]
    });
  };

  const openEditDialog = (fattura) => {
    setSelectedFattura(fattura);
    setFormData({
      cantiere_id: fattura.cantiere_id || '',
      client_name: fattura.client_name || '',
      client_address: fattura.client_address || '',
      client_vat: fattura.client_vat || '',
      due_date: fattura.due_date || '',
      notes: fattura.notes || '',
      iva_rate: fattura.tax_rate || 20,
      admin_costs_enabled: fattura.admin_costs_amount > 0,
      admin_costs_rate: fattura.admin_costs_rate || 5,
      currency: fattura.currency || 'EUR',
      items: fattura.items || [{ description: '', quantity: 1, unit_price: 0, unit: 'pz' }]
    });
    setShowEditDialog(true);
  };

  const openViewDialog = (fattura) => {
    setSelectedFattura(fattura);
    setShowViewDialog(true);
  };

  const addItem = () => {
    setFormData({
      ...formData,
      items: [...formData.items, { description: '', quantity: 1, unit_price: 0, unit: 'pz', code: '', item_type: 'FV' }]
    });
  };

  const removeItem = (index) => {
    if (formData.items.length > 1) {
      setFormData({
        ...formData,
        items: formData.items.filter((_, i) => i !== index)
      });
    }
  };

  const updateItem = (index, field, value) => {
    const newItems = [...formData.items];
    newItems[index][field] = value;
    setFormData({ ...formData, items: newItems });
  };

  const updateStatus = async (id, status) => {
    if ((status === 'paid' || status === 'klering') && !isDirigente) {
      if (isFinanze) {
        try {
          await axios.post(`${API}/fatture/${id}/request-status-change`, { requested_status: status });
          toast.success(t('status_change_requested'));
          fetchData();
        } catch (err) {
          toast.error(t('error'));
        }
      } else {
        toast.error('Non autorizzato');
      }
      return;
    }
    
    try {
      await axios.put(`${API}/fatture/${id}/status?status=${status}`);
      toast.success(t('saved_successfully'));
      fetchData();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const openPaymentDialog = (fattura, metodo) => {
    setSelectedFattura(fattura);
    setPaymentForm({
      metodo_pagamento: metodo === 'klering' ? 'klering' : 'contanti',
      valuta: 'EUR',
      importo_pagato: fattura.total?.toString() || '',
      banca_nome: '',
      data_pagamento: new Date().toISOString().split('T')[0],
      notes: ''
    });
    setShowPaymentDialog(true);
  };

  const handleRegisterPayment = async (e) => {
    e.preventDefault();
    if (!selectedFattura) return;
    
    // Validation
    if (paymentForm.metodo_pagamento === 'banca' && !paymentForm.banca_nome) {
      toast.error('Seleziona una banca');
      return;
    }
    
    try {
      await axios.post(`${API}/fatture/${selectedFattura.id}/registra-pagamento`, {
        metodo_pagamento: paymentForm.metodo_pagamento,
        valuta: paymentForm.valuta,
        importo_pagato: parseFloat(paymentForm.importo_pagato),
        banca_nome: paymentForm.metodo_pagamento === 'banca' ? paymentForm.banca_nome : null,
        data_pagamento: paymentForm.data_pagamento,
        notes: paymentForm.notes
      });
      
      toast.success(paymentForm.metodo_pagamento === 'klering' 
        ? 'Registrato come Klering' 
        : 'Pagamento registrato e aggiunto in Cassa');
      setShowPaymentDialog(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const deleteFattura = async (id) => {
    if (!window.confirm(t('delete_confirm'))) return;
    try {
      await axios.delete(`${API}/fatture/${id}`);
      toast.success(t('deleted'));
      fetchData();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const approveStatusChange = async (id) => {
    try {
      await axios.post(`${API}/fatture/${id}/approve-status-change`);
      toast.success(t('saved_successfully'));
      fetchData();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const generateMonthlyDraft = async (cantiereId) => {
    try {
      const res = await axios.post(`${API}/fatture/generate-monthly-draft`, { cantiere_id: cantiereId });
      if (res.data.items_count > 0) {
        toast.success(t('draft_generated'));
        fetchData();
      } else if (res.data.already_exists) {
        toast.warning('Bozza già esistente per questo mese. Elimina prima quella esistente.');
      } else {
        toast.info(t('no_materials_this_month'));
      }
    } catch (err) {
      if (err.response?.data?.detail?.includes('già esiste')) {
        toast.warning('Bozza già esistente per questo mese');
      } else {
        toast.error(t('error'));
      }
    }
  };

  const exportPDF = async (fatturaId) => {
    try {
      const response = await axios.get(`${API}/fatture/${fatturaId}/export/pdf`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Fattura_${fatturaId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('PDF scaricato');
    } catch (err) {
      console.error('PDF export error:', err);
      toast.error(t('error_export_pdf') || 'Gabim në eksportimin PDF');
    }
  };

  const exportPDFAlbanese = async (fatturaId, numero) => {
    try {
      const response = await axios.get(`${API}/fatture/${fatturaId}/export/pdf-albanese`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Fatura_Tatimore_${numero || fatturaId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Fatura Tatimore PDF scaricata');
    } catch (err) {
      console.error('PDF Albanian export error:', err);
      toast.error(t('error_export_pdf') || 'Gabim në eksportimin PDF');
    }
  };

  const exportExcel = async (fatturaId) => {
    try {
      const response = await axios.get(`${API}/fatture/${fatturaId}/export/excel`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Fattura_${fatturaId}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Excel scaricato');
    } catch (err) {
      console.error('Excel export error:', err);
      toast.error(t('error_export_excel') || 'Gabim në eksportimin Excel');
    }
  };

  const formatCurrency = (value, currency = 'EUR') => {
    if (currency === 'ALL') {
      return `${(value * exchangeRate).toLocaleString('it-IT')} Lek`;
    }
    return new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(value || 0);
  };

  const getStatusBadge = (status, pendingApproval = false) => {
    if (pendingApproval) {
      return <Badge className="bg-amber-500">{t('pending_approval')}</Badge>;
    }
    switch (status) {
      case 'draft': return <Badge variant="secondary">{t('draft')}</Badge>;
      case 'sent': return <Badge className="bg-brand-orange">{t('sent')}</Badge>;
      case 'paid': return <Badge className="bg-emerald-500">{t('paid')}</Badge>;
      case 'klering': return <Badge className="bg-purple-500">{t('klering')}</Badge>;
      default: return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const filteredFatture = statusFilter === 'all' 
    ? fatture 
    : fatture.filter(f => f.status === statusFilter);

  const totals = calculateTotal();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-orange border-t-transparent rounded-full"></div>
      </div>
    );
  }

  // Form Component (reused for create and edit)
  const InvoiceForm = ({ isEdit = false }) => (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <Label>{t('cantieri')} *</Label>
          <Select value={formData.cantiere_id} onValueChange={(v) => {
            const cantiere = cantieri.find(c => c.id === v);
            setFormData({
              ...formData, 
              cantiere_id: v,
              client_name: cantiere?.client_name || formData.client_name
            });
          }}>
            <SelectTrigger>
              <SelectValue placeholder={t('select_cantiere')} />
            </SelectTrigger>
            <SelectContent>
              {cantieri.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>{t('client')}</Label>
          <Input
            value={formData.client_name}
            onChange={(e) => setFormData({...formData, client_name: e.target.value})}
          />
        </div>
        <div>
          <Label>{t('address')}</Label>
          <Input
            value={formData.client_address}
            onChange={(e) => setFormData({...formData, client_address: e.target.value})}
          />
        </div>
        <div>
          <Label>P.IVA</Label>
          <Input
            value={formData.client_vat}
            onChange={(e) => setFormData({...formData, client_vat: e.target.value})}
          />
        </div>
        <div>
          <Label>{t('due_date')}</Label>
          <Input
            type="date"
            value={formData.due_date}
            onChange={(e) => setFormData({...formData, due_date: e.target.value})}
          />
        </div>
        <div>
          <Label>{t('currency')}</Label>
          <Select value={formData.currency} onValueChange={(v) => setFormData({...formData, currency: v})}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="EUR">{t('euro')}</SelectItem>
              <SelectItem value="ALL">{t('lek')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>{t('invoice_type')}</Label>
          <Select value={formData.invoice_type} onValueChange={(v) => setFormData({...formData, invoice_type: v})}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="F">{t('supply_only')}</SelectItem>
              <SelectItem value="FV">{t('supply_and_labor')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Situazione (SAL) Option */}
      <div className="flex items-center gap-3 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
        <input
          type="checkbox"
          id="is_situazione"
          checked={formData.is_situazione}
          onChange={(e) => setFormData({...formData, is_situazione: e.target.checked})}
          className="w-5 h-5 rounded border-amber-300 text-amber-600 focus:ring-amber-500"
          data-testid="is-situazione-checkbox"
        />
        <div>
          <Label htmlFor="is_situazione" className="font-semibold text-amber-700 dark:text-amber-400 cursor-pointer">
            {t('situazione_sal') || 'Situazione (SAL)'}
          </Label>
          <p className="text-sm text-amber-600 dark:text-amber-500">
            {t('situazione_description') || 'Attiva per generare un numero progressivo separato per questo cantiere (es. SAL 1, SAL 2...)'}
          </p>
        </div>
      </div>

      {/* Payment Method */}
      <div>
        <Label>{t('payment_method')}</Label>
        <Select value={formData.payment_method} onValueChange={(v) => setFormData({...formData, payment_method: v})}>
          <SelectTrigger data-testid="payment-method-select">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="contanti">{t('cash_payment') || 'Pagamento Contanti'}</SelectItem>
            <SelectItem value="banca">{t('bank_payment') || 'Bonifico Bancario'}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Labor Section (only for FV type) */}
      {formData.invoice_type === 'FV' && (
        <div className="p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-sm">
          <h3 className="font-semibold text-blue-700 dark:text-blue-400 mb-3">{t('labor_total')}</h3>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <Label>{t('labor_hours')}</Label>
              <Input
                type="number"
                min="0"
                step="0.5"
                value={formData.labor_hours}
                onChange={(e) => setFormData({...formData, labor_hours: parseFloat(e.target.value) || 0})}
              />
            </div>
            <div>
              <Label>{t('labor_rate')} (€/h)</Label>
              <Input
                type="number"
                min="0"
                step="0.5"
                value={formData.labor_rate}
                onChange={(e) => setFormData({...formData, labor_rate: parseFloat(e.target.value) || 0})}
              />
            </div>
            <div>
              <Label>{t('labor_total')}</Label>
              <div className="h-10 flex items-center font-mono font-bold text-blue-600">
                €{(formData.labor_hours * formData.labor_rate).toFixed(2)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Items */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Label className="text-lg">{t('invoice_items')}</Label>
          <Button type="button" variant="outline" size="sm" onClick={addItem}>
            <Plus className="w-4 h-4 mr-1" /> {t('add_invoice_item')}
          </Button>
        </div>
        
        {formData.items.map((item, index) => (
          <div key={index} className="grid grid-cols-12 gap-2 items-end p-3 bg-slate-50 dark:bg-slate-800 rounded-sm">
            {/* FV/V Type */}
            <div className="col-span-1">
              <Label className="text-xs">FV/V</Label>
              <Select
                value={item.item_type || 'FV'}
                onValueChange={(value) => updateItem(index, 'item_type', value)}
              >
                <SelectTrigger className="h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="FV">FV</SelectItem>
                  <SelectItem value="V">V</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {/* Code */}
            <div className="col-span-2">
              <Label className="text-xs">{t('code') || 'Codice'}</Label>
              <Input
                value={item.code || ''}
                onChange={(e) => updateItem(index, 'code', e.target.value)}
                placeholder="Cod."
              />
            </div>
            {/* Description */}
            <div className="col-span-3">
              <Label className="text-xs">{t('description')}</Label>
              <Input
                value={item.description}
                onChange={(e) => updateItem(index, 'description', e.target.value)}
                placeholder={t('description')}
              />
            </div>
            {/* Quantity */}
            <div className="col-span-2">
              <Label className="text-xs">{t('quantity')}</Label>
              <Input
                type="number"
                value={item.quantity}
                onChange={(e) => updateItem(index, 'quantity', parseFloat(e.target.value) || 0)}
              />
            </div>
            {/* Unit Price */}
            <div className="col-span-2">
              <Label className="text-xs">{t('unit_price_short')}</Label>
              <Input
                type="number"
                step="0.01"
                value={item.unit_price}
                onChange={(e) => updateItem(index, 'unit_price', parseFloat(e.target.value) || 0)}
              />
            </div>
            {/* Total */}
            <div className="col-span-1">
              <Label className="text-xs">{t('total_line')}</Label>
              <div className="h-10 flex items-center font-mono text-sm">
                €{(item.quantity * item.unit_price).toFixed(2)}
              </div>
            </div>
            {/* Delete */}
            <div className="col-span-1">
              <Button type="button" variant="ghost" size="sm" onClick={() => removeItem(index)} className="text-red-500">
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      {/* Totals */}
      <div className="border-t pt-4 space-y-3">
        <div className="flex justify-between text-sm">
          <span>{t('subtotal')} ({t('materials')})</span>
          <span className="font-mono">{formatCurrency(totals.subtotal)}</span>
        </div>
        {formData.invoice_type === 'FV' && totals.laborTotal > 0 && (
          <div className="flex justify-between text-sm text-blue-600">
            <span>{t('labor_total')} ({formData.labor_hours}h x €{formData.labor_rate})</span>
            <span className="font-mono">{formatCurrency(totals.laborTotal)}</span>
          </div>
        )}
        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center gap-2">
            <span>{t('iva_percentage')}</span>
            <Input
              type="number"
              min="0"
              max="100"
              step="0.5"
              value={formData.iva_rate}
              onChange={(e) => setFormData({...formData, iva_rate: parseFloat(e.target.value) || 0})}
              className="w-20 h-8 text-center"
            />
            <span className="text-slate-500">%</span>
          </div>
          <span className="font-mono">{formatCurrency(totals.tax)}</span>
        </div>
        
        {/* Admin Costs */}
        <div className="flex items-center justify-between text-sm py-2 border-t border-dashed">
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.admin_costs_enabled}
                onChange={(e) => setFormData({...formData, admin_costs_enabled: e.target.checked})}
                className="w-4 h-4 rounded border-slate-300"
              />
              <span className={formData.admin_costs_enabled ? 'text-slate-800 dark:text-white' : 'text-slate-400'}>
                {t('admin_costs')}
              </span>
            </label>
            {formData.admin_costs_enabled && (
              <div className="flex items-center gap-1">
                <Input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={formData.admin_costs_rate}
                  onChange={(e) => setFormData({...formData, admin_costs_rate: parseFloat(e.target.value) || 0})}
                  className="w-20 h-8 text-center"
                />
                <span className="text-slate-500">%</span>
              </div>
            )}
          </div>
          <span className={`font-mono ${formData.admin_costs_enabled ? '' : 'text-slate-400'}`}>
            {formatCurrency(totals.adminCosts)}
          </span>
        </div>
        
        <div className="flex justify-between text-lg font-bold border-t pt-2">
          <span>{t('total')}</span>
          <span className="font-mono text-brand-orange">{formatCurrency(totals.total)}</span>
        </div>
      </div>

      <div>
        <Label>{t('notes')}</Label>
        <Textarea
          value={formData.notes}
          onChange={(e) => setFormData({...formData, notes: e.target.value})}
          placeholder={t('additional_notes')}
          rows={2}
        />
      </div>

      <div className="flex justify-end gap-3 pt-4 border-t">
        <Button type="button" variant="outline" onClick={() => {
          if (isEdit) setShowEditDialog(false);
          else setShowNewDialog(false);
          resetForm();
        }}>
          {t('cancel')}
        </Button>
        <Button 
          type={isEdit ? 'button' : 'submit'}
          onClick={isEdit ? handleUpdateFattura : undefined}
          className="bg-brand-orange hover:bg-brand-orange/90"
        >
          {t('save')}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6" data-testid="invoices-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">
            {t('invoices')}
          </h1>
          <p className="font-manrope text-slate-500">{fatture.length} {t('total_invoices')}</p>
        </div>
        
        {canEditFinances && (
          <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
            <DialogTrigger asChild>
              <Button className="bg-brand-orange hover:bg-brand-orange/90 font-barlow uppercase tracking-wide" data-testid="new-invoice-btn">
                <Plus className="w-4 h-4 mr-2" />
                {t('new_invoice')}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-barlow uppercase">{t('new_invoice')}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit}>
                <InvoiceForm isEdit={false} />
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-4">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder={t('status')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('all')}</SelectItem>
            <SelectItem value="draft">{t('draft')}</SelectItem>
            <SelectItem value="sent">{t('sent')}</SelectItem>
            <SelectItem value="paid">{t('paid')}</SelectItem>
            <SelectItem value="klering">{t('klering')}</SelectItem>
          </SelectContent>
        </Select>
        
        {/* Generate Monthly Draft Button */}
        {canEditFinances && (
          <Select onValueChange={generateMonthlyDraft}>
            <SelectTrigger className="w-64">
              <RefreshCw className="w-4 h-4 mr-2" />
              <SelectValue placeholder={t('generate_monthly_draft')} />
            </SelectTrigger>
            <SelectContent>
              {cantieri.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {/* Invoice List */}
      <div className="space-y-4">
        {filteredFatture.length > 0 ? (
          filteredFatture.map((fattura) => (
            <Card key={fattura.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm hover:border-brand-orange/50 transition-colors cursor-pointer" onClick={() => openViewDialog(fattura)}>
              <CardContent className="p-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-brand-orange/10 rounded-sm flex items-center justify-center">
                      <FileText className="w-6 h-6 text-brand-orange" />
                    </div>
                    <div>
                      <h3 className="font-manrope font-bold text-slate-800 dark:text-white flex items-center gap-2">
                        {fattura.number}
                        {fattura.is_situazione && fattura.situazione_number && (
                          <Badge className="bg-amber-500 text-white text-xs">
                            SAL {fattura.situazione_number}
                          </Badge>
                        )}
                      </h3>
                      <p className="text-sm text-slate-500">{fattura.cantiere_name || fattura.client_name}</p>
                      <p className="text-xs text-slate-400">{new Date(fattura.created_at).toLocaleDateString()}</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-4 flex-wrap">
                    {getStatusBadge(fattura.status, fattura.pending_status_change)}
                    
                    <div className="text-right">
                      <p className="text-sm text-slate-500">{t('total')}</p>
                      <p className="font-mono text-xl font-bold text-brand-orange">
                        {formatCurrency(fattura.total, fattura.currency)}
                      </p>
                    </div>
                    
                    {/* Action Buttons */}
                    <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                      <Button size="sm" variant="outline" onClick={() => openViewDialog(fattura)} title="Visualizza">
                        <Eye className="w-4 h-4" />
                      </Button>
                      
                      {canEditFinances && (
                        <Button size="sm" variant="outline" onClick={() => openEditDialog(fattura)} title="Modifica">
                          <Edit className="w-4 h-4" />
                        </Button>
                      )}
                      
                      <Button size="sm" variant="outline" onClick={() => exportPDF(fattura.id)} title="PDF">
                        <Download className="w-4 h-4" />
                      </Button>
                      
                      <Button size="sm" variant="outline" onClick={() => exportPDFAlbanese(fattura.id, fattura.number)} title="Fatura Tatimore (AL)" className="text-blue-600 border-blue-300">
                        <FileText className="w-4 h-4" />
                      </Button>
                      
                      <Button size="sm" variant="outline" onClick={() => exportExcel(fattura.id)} title="Excel">
                        <FileSpreadsheet className="w-4 h-4" />
                      </Button>
                      
                      {canEditFinances && fattura.status === 'draft' && (
                        <Button size="sm" variant="ghost" className="text-red-500" onClick={() => deleteFattura(fattura.id)} title="Elimina">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
                
                {/* Quick Status Actions */}
                {canEditFinances && (
                  <div className="flex gap-2 mt-4 pt-4 border-t border-slate-100 dark:border-slate-800" onClick={(e) => e.stopPropagation()}>
                    {fattura.status === 'draft' && (
                      <Button size="sm" variant="outline" onClick={() => updateStatus(fattura.id, 'sent')}>
                        <Send className="w-4 h-4 mr-1" />
                        {t('send_invoice')}
                      </Button>
                    )}
                    {(fattura.status === 'sent' || fattura.status === 'paid' || fattura.status === 'klering') && (
                      <>
                        <Button 
                          size="sm" 
                          className={`${fattura.status === 'paid' ? 'bg-emerald-500' : ''}`} 
                          onClick={() => openPaymentDialog(fattura, 'paid')}
                        >
                          <CheckCircle className="w-4 h-4 mr-1" />
                          {t('paid')}
                        </Button>
                        <Button 
                          size="sm" 
                          className={`${fattura.status === 'klering' ? 'bg-purple-500' : ''}`} 
                          onClick={() => openPaymentDialog(fattura, 'klering')}
                        >
                          <RefreshCw className="w-4 h-4 mr-1" />
                          {t('klering')}
                        </Button>
                      </>
                    )}
                    {fattura.pending_status_change && isDirigente && (
                      <Button size="sm" className="bg-emerald-500" onClick={() => approveStatusChange(fattura.id)}>
                        {t('approve')} ({fattura.pending_status_change})
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))
        ) : (
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardContent className="p-12 text-center">
              <FileText className="w-16 h-16 mx-auto text-slate-300 dark:text-slate-600 mb-4" />
              <p className="text-slate-500">{t('no_invoices')}</p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* View Dialog */}
      <Dialog open={showViewDialog} onOpenChange={setShowViewDialog}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-barlow uppercase flex items-center gap-3">
              <FileText className="w-6 h-6 text-brand-orange" />
              {selectedFattura?.number}
            </DialogTitle>
          </DialogHeader>
          
          {selectedFattura && (
            <div className="space-y-6 pt-4">
              {/* Header Info */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-slate-500">{t('client')}</p>
                  <p className="font-medium">{selectedFattura.client_name}</p>
                  <p className="text-sm text-slate-500">{selectedFattura.client_address}</p>
                  <p className="text-sm text-slate-500">P.IVA: {selectedFattura.client_vat}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-slate-500">Data</p>
                  <p className="font-medium">{new Date(selectedFattura.created_at).toLocaleDateString()}</p>
                  <p className="text-sm text-slate-500 mt-2">{t('status')}</p>
                  {getStatusBadge(selectedFattura.status)}
                </div>
              </div>

              {/* Items Table */}
              <div className="border rounded-sm overflow-hidden">
                <table className="w-full">
                  <thead className="bg-brand-orange text-white">
                    <tr>
                      <th className="p-3 text-left">{t('description')}</th>
                      <th className="p-3 text-right">{t('quantity')}</th>
                      <th className="p-3 text-right">{t('unit_price_short')}</th>
                      <th className="p-3 text-right">{t('total')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedFattura.items?.map((item, idx) => (
                      <tr key={idx} className="border-b">
                        <td className="p-3">{item.description}</td>
                        <td className="p-3 text-right">{item.quantity} {item.unit}</td>
                        <td className="p-3 text-right font-mono">€{item.unit_price?.toFixed(2)}</td>
                        <td className="p-3 text-right font-mono">€{(item.quantity * item.unit_price).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals */}
              <div className="space-y-2 pt-4 border-t">
                <div className="flex justify-between">
                  <span>{t('subtotal')}</span>
                  <span className="font-mono">€{selectedFattura.subtotal?.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>{t('iva_percentage')} ({selectedFattura.tax_rate}%)</span>
                  <span className="font-mono">€{selectedFattura.tax_amount?.toFixed(2)}</span>
                </div>
                {selectedFattura.admin_costs_amount > 0 && (
                  <div className="flex justify-between">
                    <span>{t('admin_costs')}</span>
                    <span className="font-mono">€{selectedFattura.admin_costs_amount?.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-xl font-bold pt-2 border-t">
                  <span>{t('total')}</span>
                  <span className="font-mono text-brand-orange">€{selectedFattura.total?.toFixed(2)}</span>
                </div>
              </div>

              {/* Notes */}
              {selectedFattura.notes && (
                <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-sm">
                  <p className="text-sm text-slate-500">{t('notes')}</p>
                  <p>{selectedFattura.notes}</p>
                </div>
              )}

              {/* Actions */}
              <div className="flex justify-between pt-4 border-t">
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => {
                    const pdfData = {
                      number: selectedFattura.number,
                      date: new Date(selectedFattura.created_at).toLocaleDateString('it-IT'),
                      client_name: selectedFattura.client_name,
                      client_address: selectedFattura.client_address,
                      client_vat: selectedFattura.client_vat,
                      cantiere_name: selectedFattura.cantiere_name,
                      items: selectedFattura.items,
                      subtotal: selectedFattura.subtotal,
                      tax_rate: selectedFattura.tax_rate,
                      tax_amount: selectedFattura.tax_amount,
                      total: selectedFattura.total,
                      notes: selectedFattura.notes
                    };
                    const type = selectedFattura.status === 'draft' ? 'draft' : 'invoice';
                    downloadInvoicePDF(pdfData, type);
                  }}>
                    <Download className="w-4 h-4 mr-2" />
                    PDF
                  </Button>
                  <Button variant="outline" onClick={() => {
                    const pdfData = {
                      number: selectedFattura.number,
                      date: new Date(selectedFattura.created_at).toLocaleDateString('it-IT'),
                      client_name: selectedFattura.client_name,
                      client_address: selectedFattura.client_address,
                      client_vat: selectedFattura.client_vat,
                      cantiere_name: selectedFattura.cantiere_name,
                      items: selectedFattura.items,
                      subtotal: selectedFattura.subtotal,
                      tax_rate: selectedFattura.tax_rate,
                      tax_amount: selectedFattura.tax_amount,
                      total: selectedFattura.total,
                      notes: selectedFattura.notes
                    };
                    const type = selectedFattura.status === 'draft' ? 'draft' : 'invoice';
                    previewInvoicePDF(pdfData, type);
                  }}>
                    <Printer className="w-4 h-4 mr-2" />
                    {t('preview') || 'Anteprima'}
                  </Button>
                </div>
                {canEditFinances && (
                  <Button onClick={() => {
                    setShowViewDialog(false);
                    openEditDialog(selectedFattura);
                  }} className="bg-brand-orange hover:bg-brand-orange/90">
                    <Edit className="w-4 h-4 mr-2" />
                    {t('edit')}
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={showEditDialog} onOpenChange={(open) => {
        setShowEditDialog(open);
        if (!open) {
          setSelectedFattura(null);
          resetForm();
        }
      }}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-barlow uppercase">
              {t('edit')} {selectedFattura?.number}
            </DialogTitle>
          </DialogHeader>
          <InvoiceForm isEdit={true} />
        </DialogContent>
      </Dialog>

      {/* Payment Registration Dialog */}
      <Dialog open={showPaymentDialog} onOpenChange={setShowPaymentDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-barlow uppercase">
              {paymentForm.metodo_pagamento === 'klering' ? 'Registra Klering' : 'Registra Pagamento'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRegisterPayment} className="space-y-4 pt-4">
            {selectedFattura && (
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg mb-4">
                <p className="font-semibold">{selectedFattura.number}</p>
                <p className="text-sm text-slate-500">{selectedFattura.client_name}</p>
                <p className="font-barlow text-xl font-bold text-brand-blue">
                  €{selectedFattura.total?.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </p>
              </div>
            )}

            {paymentForm.metodo_pagamento !== 'klering' && (
              <>
                <div>
                  <Label>{t('metodo_pagamento')}</Label>
                  <Select 
                    value={paymentForm.metodo_pagamento} 
                    onValueChange={(v) => setPaymentForm(prev => ({ ...prev, metodo_pagamento: v, banca_nome: '' }))}
                  >
                    <SelectTrigger data-testid="payment-method-dialog-select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="contanti">{t('contanti')}</SelectItem>
                      <SelectItem value="banca">{t('banca')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {paymentForm.metodo_pagamento === 'banca' && (
                  <div>
                    <Label>Seleziona Banca *</Label>
                    <Select 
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
                    </Select>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>{t('currency')}</Label>
                    <Select 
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
                    </Select>
                  </div>
                  <div>
                    <Label>{t('importo')} *</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={paymentForm.importo_pagato}
                      onChange={(e) => setPaymentForm(prev => ({ ...prev, importo_pagato: e.target.value }))}
                      required
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <Label>{t('data_pagamento')}</Label>
              <Input
                type="date"
                value={paymentForm.data_pagamento}
                onChange={(e) => setPaymentForm(prev => ({ ...prev, data_pagamento: e.target.value }))}
              />
            </div>

            <div>
              <Label>{t('notes')}</Label>
              <Input
                value={paymentForm.notes}
                onChange={(e) => setPaymentForm(prev => ({ ...prev, notes: e.target.value }))}
                placeholder="Note opzionali..."
              />
            </div>

            {paymentForm.metodo_pagamento !== 'klering' && (
              <div className="p-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg">
                <p className="text-sm text-green-700 dark:text-green-400">
                  Il pagamento verrà automaticamente registrato nella <strong>Cassa</strong>
                  {paymentForm.metodo_pagamento === 'banca' && paymentForm.banca_nome && 
                    ` (${paymentForm.banca_nome})`
                  }
                  {paymentForm.metodo_pagamento === 'contanti' && ' (Contanti)'}
                </p>
              </div>
            )}

            {paymentForm.metodo_pagamento === 'klering' && (
              <div className="p-3 bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-lg">
                <p className="text-sm text-purple-700 dark:text-purple-400">
                  La fattura verrà segnata come <strong>Klering</strong> (pagamento in permuta/scambio).
                </p>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-4">
              <Button type="button" variant="outline" onClick={() => setShowPaymentDialog(false)}>
                {t('cancel')}
              </Button>
              <Button 
                type="submit" 
                className={paymentForm.metodo_pagamento === 'klering' ? 'bg-purple-600 hover:bg-purple-700' : 'bg-green-600 hover:bg-green-700'}
              >
                {paymentForm.metodo_pagamento === 'klering' ? 'Registra Klering' : 'Registra Pagamento'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default InvoicesPage;
