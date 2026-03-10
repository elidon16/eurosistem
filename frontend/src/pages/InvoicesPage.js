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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { 
  FileText, Plus, Building2, Euro, Calendar, Download,
  Send, CheckCircle, Clock, Trash2, RefreshCw, AlertCircle
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const InvoicesPage = () => {
  const { t } = useLanguage();
  const { canEditFinances, isDirigente, isFinanze } = useAuth();
  const [fatture, setFatture] = useState([]);
  const [cantieri, setCantieri] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [exchangeRate, setExchangeRate] = useState(100); // Default 1€ = 100 Lek
  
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
    items: [{ description: '', quantity: 1, unit_price: 0, unit: 'pz' }]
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

  const handleCantiereChange = (cantiereId) => {
    const cantiere = cantieri.find(c => c.id === cantiereId);
    if (cantiere) {
      setFormData({
        ...formData,
        cantiere_id: cantiereId,
        client_name: cantiere.client_name
      });
    }
  };

  const addItem = () => {
    setFormData({
      ...formData,
      items: [...formData.items, { description: '', quantity: 1, unit_price: 0, unit: 'pz' }]
    });
  };

  const removeItem = (index) => {
    const newItems = formData.items.filter((_, i) => i !== index);
    setFormData({ ...formData, items: newItems });
  };

  const updateItem = (index, field, value) => {
    const newItems = [...formData.items];
    newItems[index][field] = value;
    setFormData({ ...formData, items: newItems });
  };

  const calculateTotal = () => {
    const subtotal = formData.items.reduce((sum, item) => 
      sum + (item.quantity * item.unit_price), 0
    );
    const ivaRate = formData.iva_rate || 20;
    const tax = subtotal * (ivaRate / 100);
    const adminCosts = formData.admin_costs_enabled 
      ? subtotal * ((formData.admin_costs_rate || 0) / 100)
      : 0;
    return { subtotal, tax, adminCosts, total: subtotal + tax + adminCosts, ivaRate };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API}/fatture`, formData);
      toast.success(t('saved_successfully'));
      setShowNewDialog(false);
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
        items: [{ description: '', quantity: 1, unit_price: 0, unit: 'pz' }]
      });
      fetchData();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const updateStatus = async (id, status) => {
    // Solo Dirigente può cambiare direttamente lo status a paid/klering
    if ((status === 'paid' || status === 'klering') && !isDirigente) {
      // Finanze può richiedere ma non cambiare direttamente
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
      } else {
        toast.info(t('no_materials_this_month'));
      }
    } catch (err) {
      toast.error(t('error'));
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
      case 'sent': return <Badge className="bg-brand-blue">{t('sent')}</Badge>;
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
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }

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
              <Button className="bg-brand-blue hover:bg-brand-blue/90 font-barlow uppercase tracking-wide" data-testid="new-invoice-btn">
                <Plus className="w-4 h-4 mr-2" />
                {t('new_invoice')}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-barlow uppercase">{t('new_invoice')}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4 pt-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label>{t('cantieri')} *</Label>
                    <Select value={formData.cantiere_id} onValueChange={handleCantiereChange}>
                      <SelectTrigger data-testid="invoice-cantiere-select">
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
                    <Label>{t('client_name')} *</Label>
                    <Input
                      value={formData.client_name}
                      onChange={(e) => setFormData({...formData, client_name: e.target.value})}
                      required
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
                    <Label>{t('client_vat')}</Label>
                    <Input
                      value={formData.client_vat}
                      onChange={(e) => setFormData({...formData, client_vat: e.target.value})}
                      placeholder="IT12345678901"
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
                      <SelectTrigger data-testid="invoice-currency-select">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="EUR">{t('euro')}</SelectItem>
                        <SelectItem value="ALL">{t('lek')}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Items */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-lg">{t('invoice_items')}</Label>
                    <Button type="button" variant="outline" size="sm" onClick={addItem}>
                      <Plus className="w-4 h-4 mr-1" /> {t('add_invoice_item')}
                    </Button>
                  </div>
                  
                  {formData.items.map((item, index) => (
                    <div key={index} className="grid grid-cols-12 gap-2 items-end p-3 bg-slate-50 dark:bg-slate-800 rounded-sm">
                      <div className="col-span-5">
                        <Label className="text-xs">{t('description')}</Label>
                        <Input
                          value={item.description}
                          onChange={(e) => updateItem(index, 'description', e.target.value)}
                          placeholder={t('description')}
                        />
                      </div>
                      <div className="col-span-2">
                        <Label className="text-xs">{t('quantity')}</Label>
                        <Input
                          type="number"
                          value={item.quantity}
                          onChange={(e) => updateItem(index, 'quantity', parseFloat(e.target.value))}
                        />
                      </div>
                      <div className="col-span-2">
                        <Label className="text-xs">{t('unit_price_short')}</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={item.unit_price}
                          onChange={(e) => updateItem(index, 'unit_price', parseFloat(e.target.value))}
                        />
                      </div>
                      <div className="col-span-2">
                        <Label className="text-xs">{t('total_line')}</Label>
                        <div className="font-mono text-sm py-2">
                          {formatCurrency(item.quantity * item.unit_price)}
                        </div>
                      </div>
                      <div className="col-span-1">
                        {formData.items.length > 1 && (
                          <Button type="button" variant="ghost" size="sm" onClick={() => removeItem(index)}>
                            <Trash2 className="w-4 h-4 text-red-500" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Totals */}
                <div className="border-t pt-4 space-y-3">
                  <div className="flex justify-between text-sm">
                    <span>{t('subtotal')}</span>
                    <span className="font-mono">{formatCurrency(totals.subtotal)}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <span>{t('iva_percentage')}</span>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          step="0.5"
                          value={formData.iva_rate}
                          onChange={(e) => setFormData({...formData, iva_rate: parseFloat(e.target.value) || 0})}
                          className="w-20 h-8 text-center"
                          data-testid="iva-rate-input"
                        />
                        <span className="text-slate-500">%</span>
                      </div>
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
                          data-testid="admin-costs-checkbox"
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
                            data-testid="admin-costs-rate-input"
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
                    <span className="font-mono text-brand-blue">{formatCurrency(totals.total)}</span>
                  </div>
                </div>

                <div>
                  <Label>{t('notes')}</Label>
                  <Textarea
                    value={formData.notes}
                    onChange={(e) => setFormData({...formData, notes: e.target.value})}
                    placeholder={t('additional_notes')}
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4">
                  <Button type="button" variant="outline" onClick={() => setShowNewDialog(false)}>
                    {t('cancel')}
                  </Button>
                  <Button type="submit" className="bg-brand-blue hover:bg-brand-blue/90" data-testid="submit-invoice-btn">
                    {t('create')}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Filters */}
      <div className="flex gap-4">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-48">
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
            <SelectTrigger className="w-64" data-testid="generate-draft-select">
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

      {/* Invoices List */}
      <div className="space-y-4">
        {filteredFatture.length > 0 ? (
          filteredFatture.map((fattura) => (
            <Card key={fattura.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
              <CardContent className="p-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 bg-brand-blue/10 rounded-sm flex items-center justify-center">
                      <FileText className="w-6 h-6 text-brand-blue" />
                    </div>
                    <div>
                      <div className="flex items-center gap-3 mb-1">
                        <h3 className="font-barlow text-lg font-bold text-slate-800 dark:text-white uppercase">
                          {fattura.number}
                        </h3>
                        {getStatusBadge(fattura.status)}
                      </div>
                      <p className="text-sm text-slate-500">{fattura.client_name}</p>
                      <div className="flex items-center gap-4 mt-2 text-sm text-slate-400">
                        <span className="flex items-center gap-1">
                          <Building2 className="w-4 h-4" />
                          {fattura.cantiere_name}
                        </span>
                        <span className="flex items-center gap-1">
                          <Calendar className="w-4 h-4" />
                          {new Date(fattura.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-sm text-slate-500">{t('total')}</p>
                      <p className="font-mono text-2xl font-bold text-brand-blue">
                        {formatCurrency(fattura.total, fattura.currency)}
                      </p>
                      {fattura.currency === 'EUR' && (
                        <p className="text-xs text-slate-400">{formatCurrency(fattura.total, 'ALL')}</p>
                      )}
                    </div>
                    
                    {canEditFinances && fattura.status === 'draft' && (
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => updateStatus(fattura.id, 'sent')}>
                          <Send className="w-4 h-4 mr-1" />
                          {t('send_invoice')}
                        </Button>
                      </div>
                    )}
                    {canEditFinances && fattura.status === 'sent' && (
                      <div className="flex gap-2 flex-wrap">
                        <Button size="sm" className="bg-emerald-500" onClick={() => updateStatus(fattura.id, 'paid')}>
                          <CheckCircle className="w-4 h-4 mr-1" />
                          {t('paid')}
                        </Button>
                        <Button size="sm" className="bg-purple-500" onClick={() => updateStatus(fattura.id, 'klering')}>
                          <RefreshCw className="w-4 h-4 mr-1" />
                          {t('klering')}
                        </Button>
                      </div>
                    )}
                    {/* Pending approval indicator */}
                    {fattura.pending_status_change && isDirigente && (
                      <div className="flex gap-2">
                        <Button size="sm" className="bg-emerald-500" onClick={() => approveStatusChange(fattura.id)}>
                          {t('approve')} ({fattura.pending_status_change})
                        </Button>
                      </div>
                    )}
                    
                    {/* Export buttons */}
                    <div className="flex gap-1">
                      <Button 
                        size="sm" 
                        variant="outline"
                        onClick={() => window.open(`${API}/fatture/${fattura.id}/export/pdf`, '_blank')}
                        data-testid={`export-pdf-${fattura.id}`}
                      >
                        <Download className="w-4 h-4 mr-1" />
                        PDF
                      </Button>
                      <Button 
                        size="sm" 
                        variant="outline"
                        onClick={() => window.open(`${API}/fatture/${fattura.id}/export/excel`, '_blank')}
                        data-testid={`export-excel-${fattura.id}`}
                      >
                        <Download className="w-4 h-4 mr-1" />
                        Excel
                      </Button>
                    </div>
                  </div>
                </div>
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
    </div>
  );
};

export default InvoicesPage;
