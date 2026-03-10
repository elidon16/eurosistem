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
  Euro, Calendar, CheckCircle, Clock, XCircle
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
  const [selectedFattura, setSelectedFattura] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [uploadFornitoreId, setUploadFornitoreId] = useState('');
  const [parsedItems, setParsedItems] = useState([]);
  
  const [formData, setFormData] = useState({
    fornitore_id: '',
    invoice_number: '',
    invoice_date: '',
    due_date: '',
    currency: 'EUR',
    notes: '',
    items: [{ description: '', quantity: 1, unit_price: 0, unit: 'pz', destination_type: 'cantiere', destination_id: '' }]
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
      invoice_number: '',
      invoice_date: '',
      due_date: '',
      currency: 'EUR',
      notes: '',
      items: [{ description: '', quantity: 1, unit_price: 0, unit: 'pz', destination_type: 'cantiere', destination_id: '' }]
    });
  };

  const addItem = () => {
    setFormData({
      ...formData,
      items: [...formData.items, { description: '', quantity: 1, unit_price: 0, unit: 'pz', destination_type: 'cantiere', destination_id: '' }]
    });
  };

  const removeItem = (index) => {
    if (formData.items.length === 1) return;
    setFormData({
      ...formData,
      items: formData.items.filter((_, i) => i !== index)
    });
  };

  const updateItem = (index, field, value) => {
    const newItems = [...formData.items];
    newItems[index][field] = value;
    // Reset destination_id when changing destination_type
    if (field === 'destination_type') {
      newItems[index].destination_id = '';
    }
    setFormData({ ...formData, items: newItems });
  };

  const calculateTotal = () => {
    return formData.items.reduce((sum, item) => sum + (item.quantity * item.unit_price), 0);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.fornitore_id) {
      toast.error(t('select_supplier') || 'Seleziona un fornitore');
      return;
    }
    
    // Validate all items have destinations
    const invalidItems = formData.items.filter(item => !item.destination_id || !item.description);
    if (invalidItems.length > 0) {
      toast.error(t('complete_all_items') || 'Completa tutti gli articoli con descrizione e destinazione');
      return;
    }
    
    try {
      await axios.post(`${API}/fatture-acquisto`, formData);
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
    try {
      await axios.put(`${API}/fatture-acquisto/${fattura.id}/status?status=${newStatus}`);
      toast.success(t('status_updated') || 'Stato aggiornato');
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
          items: res.data.parsed_items.map(item => ({
            ...item,
            destination_type: 'cantiere',
            destination_id: ''
          }))
        });
        setShowUploadDialog(false);
        setShowNewDialog(true);
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || t('upload_error') || 'Errore upload');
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
                {t('new_invoice') || 'Nuova Fattura'}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{t('new_purchase_invoice') || 'Nuova Fattura Acquisto'}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Header Fields */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="col-span-2">
                    <Label>{t('supplier') || 'Fornitore'} *</Label>
                    <ReactSelect
                      options={fornitoreOptions}
                      value={fornitoreOptions.find(o => o.value === formData.fornitore_id)}
                      onChange={(selected) => setFormData({...formData, fornitore_id: selected?.value || ''})}
                      placeholder={t('select_supplier') || 'Seleziona...'}
                      className="react-select-container"
                      classNamePrefix="react-select"
                    />
                  </div>
                  <div>
                    <Label>{t('invoice_number') || 'N. Fattura'}</Label>
                    <Input
                      value={formData.invoice_number}
                      onChange={(e) => setFormData({...formData, invoice_number: e.target.value})}
                      placeholder="FAT-001"
                    />
                  </div>
                  <div>
                    <Label>{t('currency') || 'Valuta'}</Label>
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
                    <Label>{t('invoice_date') || 'Data Fattura'}</Label>
                    <Input
                      type="date"
                      value={formData.invoice_date}
                      onChange={(e) => setFormData({...formData, invoice_date: e.target.value})}
                    />
                  </div>
                  <div>
                    <Label>{t('due_date') || 'Scadenza'}</Label>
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
                    <Label className="text-base font-semibold">{t('items') || 'Articoli'}</Label>
                    <Button type="button" variant="outline" size="sm" onClick={addItem}>
                      <Plus className="w-4 h-4 mr-1" />
                      {t('add_item') || 'Aggiungi'}
                    </Button>
                  </div>
                  
                  <div className="space-y-3 max-h-[40vh] overflow-y-auto pr-2">
                    {formData.items.map((item, index) => (
                      <div key={index} className="p-3 border rounded-lg bg-slate-50 dark:bg-slate-800 space-y-3">
                        <div className="grid grid-cols-12 gap-2 items-end">
                          <div className="col-span-5">
                            <Label className="text-xs">{t('description') || 'Descrizione'}</Label>
                            <Input
                              value={item.description}
                              onChange={(e) => updateItem(index, 'description', e.target.value)}
                              placeholder="Nome articolo"
                            />
                          </div>
                          <div className="col-span-2">
                            <Label className="text-xs">{t('quantity') || 'Qtà'}</Label>
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              value={item.quantity}
                              onChange={(e) => updateItem(index, 'quantity', parseFloat(e.target.value) || 0)}
                            />
                          </div>
                          <div className="col-span-2">
                            <Label className="text-xs">{t('unit_price') || 'Prezzo'}</Label>
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              value={item.unit_price}
                              onChange={(e) => updateItem(index, 'unit_price', parseFloat(e.target.value) || 0)}
                            />
                          </div>
                          <div className="col-span-2">
                            <Label className="text-xs">{t('total') || 'Totale'}</Label>
                            <Input
                              value={`€ ${(item.quantity * item.unit_price).toFixed(2)}`}
                              disabled
                              className="bg-slate-100"
                            />
                          </div>
                          <div className="col-span-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => removeItem(index)}
                              className="text-red-500"
                              disabled={formData.items.length === 1}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                        
                        {/* Destination */}
                        <div className="grid grid-cols-12 gap-2 items-end">
                          <div className="col-span-3">
                            <Label className="text-xs">{t('destination') || 'Destinazione'}</Label>
                            <div className="flex gap-1">
                              <Button
                                type="button"
                                variant={item.destination_type === 'cantiere' ? 'default' : 'outline'}
                                size="sm"
                                className="flex-1"
                                onClick={() => updateItem(index, 'destination_type', 'cantiere')}
                              >
                                <Building2 className="w-3 h-3 mr-1" />
                                {t('site') || 'Cantiere'}
                              </Button>
                              <Button
                                type="button"
                                variant={item.destination_type === 'magazzino' ? 'default' : 'outline'}
                                size="sm"
                                className="flex-1"
                                onClick={() => updateItem(index, 'destination_type', 'magazzino')}
                              >
                                <Warehouse className="w-3 h-3 mr-1" />
                                {t('warehouse') || 'Magazzino'}
                              </Button>
                            </div>
                          </div>
                          <div className="col-span-9">
                            <Label className="text-xs">
                              {item.destination_type === 'cantiere' 
                                ? (t('select_site') || 'Seleziona Cantiere')
                                : (t('select_warehouse') || 'Seleziona Magazzino')}
                            </Label>
                            <ReactSelect
                              options={item.destination_type === 'cantiere' ? cantiereOptions : magazzinoOptions}
                              value={(item.destination_type === 'cantiere' ? cantiereOptions : magazzinoOptions)
                                .find(o => o.value === item.destination_id)}
                              onChange={(selected) => updateItem(index, 'destination_id', selected?.value || '')}
                              placeholder={t('select') || 'Seleziona...'}
                              className="react-select-container text-sm"
                              classNamePrefix="react-select"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                
                {/* Total */}
                <div className="flex justify-between items-center p-4 bg-brand-blue/10 rounded-lg">
                  <span className="font-semibold text-lg">{t('total') || 'Totale'}</span>
                  <span className="font-bold text-2xl text-brand-blue">
                    {formData.currency === 'EUR' ? '€' : 'L'} {calculateTotal().toFixed(2)}
                  </span>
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
                      {fattura.invoice_number && (
                        <span className="flex items-center gap-1">
                          <FileText className="w-3 h-3" />
                          {fattura.invoice_number}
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
                        <p className="font-medium">{item.description}</p>
                        <p className="text-sm text-slate-500">
                          {item.quantity} {item.unit} × €{item.unit_price?.toFixed(2)}
                        </p>
                        <div className="flex items-center gap-1 mt-1 text-xs text-slate-400">
                          {item.destination_type === 'cantiere' 
                            ? <Building2 className="w-3 h-3" />
                            : <Warehouse className="w-3 h-3" />}
                          {item.destination_name}
                        </div>
                      </div>
                      <p className="font-semibold">€{item.total?.toFixed(2)}</p>
                    </div>
                  ))}
                </div>
              </ScrollArea>
              
              {/* Total */}
              <div className="flex justify-between items-center p-4 bg-brand-blue/10 rounded-lg">
                <span className="font-semibold">{t('total') || 'Totale'}</span>
                <span className="font-bold text-xl">
                  {selectedFattura.currency} {selectedFattura.subtotal?.toFixed(2)}
                </span>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PurchaseInvoicesPage;
