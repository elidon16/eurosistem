import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { ScrollArea } from '../components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { 
  FileText, Plus, Search, Eye, Trash2, CheckCircle, XCircle, Clock,
  Building2, User, Euro, Calendar, Download, Printer, UserPlus,
  ArrowRight, Check, X, Sparkles, Bot, Send, RefreshCw, Wand2
} from 'lucide-react';
import { toast } from 'sonner';
import { downloadInvoicePDF, previewInvoicePDF } from '../components/InvoicePDF';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const PreventiviPage = () => {
  const { t } = useLanguage();
  const { canEditFinances, isDirigente, isFinanze } = useAuth();
  const navigate = useNavigate();
  
  const [preventivi, setPreventivi] = useState([]);
  const [clienti, setClienti] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [showViewDialog, setShowViewDialog] = useState(false);
  const [showNewClientDialog, setShowNewClientDialog] = useState(false);
  const [showAIDialog, setShowAIDialog] = useState(false);
  const [selectedPreventivo, setSelectedPreventivo] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [exchangeRate, setExchangeRate] = useState(97.38);
  
  // AI Generation state
  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiGeneratedPreventivo, setAiGeneratedPreventivo] = useState(null);
  const [aiMessages, setAiMessages] = useState([]);

  // Form state
  const [formData, setFormData] = useState({
    client_id: '',
    client_name: '',
    client_address: '',
    client_vat: '',
    client_phone: '',
    client_email: '',
    title: '',
    description: '',
    validity_days: 30,
    tax_rate: 20,  // IVA 20% default
    notes: '',
    items: [{ description: '', quantity: 1, unit_price: 0, unit: 'pz', code: '', item_type: 'FV' }]
  });

  // New client form
  const [newClientData, setNewClientData] = useState({
    name: '',
    address: '',
    city: '',
    vat: '',
    phone: '',
    email: '',
    contact_person: ''
  });

  useEffect(() => {
    fetchData();
    fetchExchangeRate();
  }, []);

  const fetchExchangeRate = async () => {
    try {
      const res = await axios.get(`${API}/exchange-rate/current`);
      if (res.data?.rate) {
        setExchangeRate(res.data.rate);
      }
    } catch (err) {
      console.log('Using default exchange rate');
    }
  };

  const fetchData = async () => {
    try {
      const [preventiviRes, clientiRes] = await Promise.all([
        axios.get(`${API}/preventivi`),
        axios.get(`${API}/clienti`)
      ]);
      setPreventivi(preventiviRes.data);
      setClienti(clientiRes.data);
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({
      client_id: '',
      client_name: '',
      client_address: '',
      client_vat: '',
      client_phone: '',
      client_email: '',
      title: '',
      description: '',
      validity_days: 30,
      notes: '',
      items: [{ description: '', quantity: 1, unit_price: 0, unit: 'pz', code: '', item_type: 'FV' }]
    });
  };

  const handleClientSelect = (clientId) => {
    if (clientId === 'new') {
      setShowNewClientDialog(true);
      return;
    }
    
    const client = clienti.find(c => c.id === clientId);
    if (client) {
      setFormData({
        ...formData,
        client_id: client.id,
        client_name: client.name,
        client_address: client.address,
        client_vat: client.vat,
        client_phone: client.phone,
        client_email: client.email
      });
    }
  };

  const createNewClient = async () => {
    if (!newClientData.name) {
      toast.error(t('client_name_required'));
      return;
    }

    try {
      const res = await axios.post(`${API}/clienti`, newClientData);
      const newClient = res.data;
      setClienti([...clienti, newClient]);
      
      // Select the new client
      setFormData({
        ...formData,
        client_id: newClient.id,
        client_name: newClient.name,
        client_address: newClient.address,
        client_vat: newClient.vat,
        client_phone: newClient.phone,
        client_email: newClient.email
      });
      
      setShowNewClientDialog(false);
      setNewClientData({ name: '', address: '', city: '', vat: '', phone: '', email: '', contact_person: '' });
      toast.success(t('client_created'));
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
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

  const calculateTotals = () => {
    const subtotal = formData.items.reduce((sum, item) => sum + (item.quantity * item.unit_price), 0);
    const taxRate = formData.tax_rate || 20;
    const iva = subtotal * (taxRate / 100);
    const total = subtotal + iva;
    return { subtotal, iva, total, taxRate };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.client_name) {
      toast.error(t('select_client'));
      return;
    }

    if (!formData.title) {
      toast.error(t('title_required'));
      return;
    }

    try {
      const totals = calculateTotals();
      const payload = {
        ...formData,
        subtotal: totals.subtotal,
        tax_amount: totals.iva,
        total: totals.total,
        tax_rate: formData.tax_rate || 20
      };

      await axios.post(`${API}/preventivi`, payload);
      toast.success(t('preventivo_created'));
      setShowNewDialog(false);
      resetForm();
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const handleApprove = async (preventivo) => {
    if (!window.confirm(t('confirm_approve_preventivo'))) {
      return;
    }

    try {
      const res = await axios.put(`${API}/preventivi/${preventivo.id}/approve`);
      toast.success(`${t('preventivo_approved')}! ${t('cantiere_created')}: ${res.data.cantiere_name}`);
      fetchData();
      
      // Navigate to the new cantiere
      if (res.data.cantiere_id) {
        navigate(`/cantieri/${res.data.cantiere_id}`);
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const handleReject = async (preventivo) => {
    if (!window.confirm(t('confirm_reject_preventivo'))) {
      return;
    }

    try {
      await axios.put(`${API}/preventivi/${preventivo.id}/reject`);
      toast.success(t('preventivo_rejected'));
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm(t('confirm_delete'))) return;
    
    try {
      await axios.delete(`${API}/preventivi/${id}`);
      toast.success(t('deleted'));
      fetchData();
      setShowViewDialog(false);
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'approved':
        return <Badge className="bg-green-500"><CheckCircle className="w-3 h-3 mr-1" />{t('approved')}</Badge>;
      case 'rejected':
        return <Badge className="bg-red-500"><XCircle className="w-3 h-3 mr-1" />{t('rejected')}</Badge>;
      default:
        return <Badge className="bg-amber-500"><Clock className="w-3 h-3 mr-1" />{t('pending')}</Badge>;
    }
  };

  // AI Preventivo Generation
  const handleAIGenerate = async () => {
    if (!aiInput.trim() || aiLoading) return;
    
    const userMessage = aiInput.trim();
    setAiInput('');
    setAiMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setAiLoading(true);
    
    try {
      const payload = {
        message: userMessage,
        context: aiGeneratedPreventivo ? { items: aiGeneratedPreventivo.items } : null
      };
      
      const res = await axios.post(`${API}/ai/generate-preventivo`, payload);
      
      if (res.data.success) {
        setAiGeneratedPreventivo(res.data.preventivo);
        setAiMessages(prev => [...prev, { 
          role: 'assistant', 
          content: `✅ Preventivi u gjenerua!\n\n**${res.data.preventivo.title}**\n${res.data.preventivo.items?.length || 0} zëra • Totali: €${res.data.preventivo.total?.toFixed(2)}\n\n${res.data.preventivo.ai_reasoning}\n\nMund ta modifikoni preventivin ose të më kërkoni të ndryshoj diçka.`
        }]);
      } else {
        setAiMessages(prev => [...prev, { 
          role: 'assistant', 
          content: `❌ ${res.data.error}`
        }]);
      }
    } catch (err) {
      console.error('AI Error:', err);
      setAiMessages(prev => [...prev, { 
        role: 'assistant', 
        content: `❌ Gabim: ${err.response?.data?.detail}`
      }]);
    } finally {
      setAiLoading(false);
    }
  };

  const applyAIPreventivo = () => {
    if (!aiGeneratedPreventivo) return;
    
    setFormData({
      ...formData,
      title: aiGeneratedPreventivo.title,
      description: aiGeneratedPreventivo.description,
      notes: aiGeneratedPreventivo.notes,
      items: aiGeneratedPreventivo.items?.map(item => ({
        description: item.description,
        quantity: item.quantity || 1,
        unit_price: item.unit_price || 0,
        unit: item.unit,
        code: item.code,
        item_type: item.item_type
      })) || [{ description: '', quantity: 1, unit_price: 0, unit: 'pz', code: '', item_type: 'FV' }]
    });
    
    setShowAIDialog(false);
    setShowNewDialog(true);
    toast.success('Preventivi IA u aplikua! Mund ta modifikoni para se ta ruani.');
  };

  const resetAIDialog = () => {
    setAiInput('');
    setAiMessages([{
      role: 'assistant',
      content: `👋 Përshëndetje! Jam asistenti për gjenerimin e preventivave.\n\nMë përshkruani punën për të preventivuar në shqip. Shembull:\n\n• "Impianti elektrik apartamenti 80m² në Tiranë"\n• "Ristrukturim banjo komplet"\n• "Shtrimi dyshemesë me gres 120m²"\n\nDo të analizoj preventivet e mëparshme dhe katalogun e produkteve për të gjeneruar një preventiv të saktë.`
    }]);
    setAiGeneratedPreventivo(null);
  };

  const filteredPreventivi = preventivi.filter(p => {
    const matchesSearch = p.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         p.client_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         p.number?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const totals = calculateTotals();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-orange border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 overflow-x-hidden" data-testid="preventivi-page">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-manrope font-bold text-slate-900 dark:text-white">
            {t('preventivi')}
          </h1>
          <p className="text-slate-500">{preventivi.length} {t('total')}</p>
        </div>
        {canEditFinances && (
          <div className="flex gap-2 w-full sm:w-auto">
            <Button 
              onClick={() => { resetAIDialog(); setShowAIDialog(true); }} 
              className="bg-gradient-to-r from-purple-500 to-blue-600 hover:from-purple-600 hover:to-blue-700 flex-1 sm:flex-none"
              data-testid="ai-generate-btn"
            >
              <Sparkles className="w-4 h-4 mr-2" />
              {t('generate_with_ai')}
            </Button>
            <Button onClick={() => setShowNewDialog(true)} className="bg-brand-orange hover:bg-brand-orange/90 flex-1 sm:flex-none" data-testid="new-preventivo-btn">
              <Plus className="w-4 h-4 mr-2" />
            </Button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder={t('search')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder={t('status')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('all')}</SelectItem>
            <SelectItem value="pending">{t('pending')}</SelectItem>
            <SelectItem value="approved">{t('approved')}</SelectItem>
            <SelectItem value="rejected">{t('rejected')}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-800/20 border-blue-200">
          <CardContent className="p-4 text-center">
            <p className="text-sm text-blue-600">{t('total_preventivi')}</p>
            <p className="text-3xl font-bold text-blue-700">{preventivi.length}</p>
          </CardContent>
        </Card>
        <Card className="bg-gradient-to-br from-amber-50 to-amber-100 dark:from-amber-900/20 dark:to-amber-800/20 border-amber-200">
          <CardContent className="p-4 text-center">
            <p className="text-sm text-amber-600">{t('pending')}</p>
            <p className="text-3xl font-bold text-amber-700">{preventivi.filter(p => p.status === 'pending').length}</p>
          </CardContent>
        </Card>
        <Card className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-900/20 dark:to-green-800/20 border-green-200">
          <CardContent className="p-4 text-center">
            <p className="text-sm text-green-600">{t('approved')}</p>
            <p className="text-3xl font-bold text-green-700">{preventivi.filter(p => p.status === 'approved').length}</p>
          </CardContent>
        </Card>
        <Card className="bg-gradient-to-br from-red-50 to-red-100 dark:from-red-900/20 dark:to-red-800/20 border-red-200">
          <CardContent className="p-4 text-center">
            <p className="text-sm text-red-600">{t('rejected')}</p>
            <p className="text-3xl font-bold text-red-700">{preventivi.filter(p => p.status === 'rejected').length}</p>
          </CardContent>
        </Card>
      </div>

      {/* Preventivi List */}
      <div className="space-y-3">
        {filteredPreventivi.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center">
              <FileText className="w-16 h-16 mx-auto text-slate-300 mb-4" />
              <p className="text-slate-500">{t('no_preventivi')}</p>
            </CardContent>
          </Card>
        ) : (
          filteredPreventivi.map((preventivo) => (
            <Card 
              key={preventivo.id} 
              className={`hover:shadow-md transition-shadow cursor-pointer ${
                preventivo.status === 'approved' ? 'border-l-4 border-l-green-500' :
                preventivo.status === 'rejected' ? 'border-l-4 border-l-red-500' :
                'border-l-4 border-l-amber-500'
              }`}
              onClick={() => {
                setSelectedPreventivo(preventivo);
                setShowViewDialog(true);
              }}
            >
              <CardContent className="p-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0 flex-1">
                    <div className="w-12 h-12 bg-brand-orange/10 rounded-lg flex items-center justify-center flex-shrink-0">
                      <FileText className="w-6 h-6 text-brand-orange" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-manrope font-bold text-slate-800 dark:text-white">
                          {preventivo.number}
                        </h3>
                        {getStatusBadge(preventivo.status)}
                      </div>
                      <p className="text-sm text-slate-500 truncate">{preventivo.title}</p>
                      <p className="text-sm text-slate-400 flex items-center gap-2 flex-wrap">
                        <User className="w-3 h-3 flex-shrink-0" />
                        <span className="truncate">{preventivo.client_name}</span>
                        <span className="mx-1">•</span>
                        <Calendar className="w-3 h-3 flex-shrink-0" />
                        {new Date(preventivo.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between md:justify-end gap-4">
                    <div className="text-left md:text-right">
                      <p className="text-xl md:text-2xl font-bold text-brand-orange">
                        €{preventivo.total?.toFixed(2)}
                      </p>
                      <p className="text-xs text-slate-400">
                        {t('valid_until')}: {new Date(new Date(preventivo.created_at).getTime() + (preventivo.validity_days || 30) * 24 * 60 * 60 * 1000).toLocaleDateString()}
                      </p>
                    </div>
                    
                    {/* Quick Actions */}
                    {preventivo.status === 'pending' && canEditFinances && (
                      <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                        <Button 
                          size="sm" 
                          className="bg-green-500 hover:bg-green-600"
                          onClick={() => handleApprove(preventivo)}
                          data-testid={`approve-btn-${preventivo.id}`}
                        >
                          <Check className="w-4 h-4" />
                        </Button>
                        <Button 
                          size="sm" 
                          variant="destructive"
                          onClick={() => handleReject(preventivo)}
                          data-testid={`reject-btn-${preventivo.id}`}
                        >
                          <X className="w-4 h-4" />
                        </Button>
                      </div>
                    )}
                    
                    {preventivo.status === 'approved' && preventivo.cantiere_id && (
                      <Button 
                        size="sm" 
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/cantieri/${preventivo.cantiere_id}`);
                        }}
                      >
                        <Building2 className="w-4 h-4 mr-1" />
                        {t('view_cantiere')}
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* New Preventivo Dialog */}
      <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-brand-orange" />
              {t('new_preventivo')}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Client Selection */}
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <Label>{t('select_client')} *</Label>
                <Select 
                  value={formData.client_id} 
                  onValueChange={handleClientSelect}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t('select_client')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="new">
                      <div className="flex items-center gap-2 text-brand-orange">
                        <UserPlus className="w-4 h-4" />
                        {t('new_client')}
                      </div>
                    </SelectItem>
                    {clienti.map(client => (
                      <SelectItem key={client.id} value={client.id}>
                        {client.name} {client.vat && `(${client.vat})`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Client Info (read-only if selected) */}
              {formData.client_name && (
                <div className="col-span-2 p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                  <p className="font-semibold">{formData.client_name}</p>
                  {formData.client_address && <p className="text-sm text-slate-500">{formData.client_address}</p>}
                  {formData.client_vat && <p className="text-sm text-slate-500">P.IVA: {formData.client_vat}</p>}
                </div>
              )}
            </div>

            {/* Preventivo Details */}
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <Label>{t('title')} *</Label>
                <Input
                  value={formData.title}
                  onChange={(e) => setFormData({...formData, title: e.target.value})}
                  placeholder={t('preventivo_title_placeholder')}
                  required
                />
              </div>
              <div className="col-span-2">
                <Label>{t('description')}</Label>
                <Textarea
                  value={formData.description}
                  onChange={(e) => setFormData({...formData, description: e.target.value})}
                  placeholder={t('preventivo_description_placeholder')}
                  rows={2}
                />
              </div>
              <div>
                <Label>{t('validity_days')}</Label>
                <Input
                  type="number"
                  value={formData.validity_days}
                  onChange={(e) => setFormData({...formData, validity_days: parseInt(e.target.value) || 30})}
                />
              </div>
              <div>
                <Label>{t('iva_rate')}</Label>
                <Select
                  value={String(formData.tax_rate || 20)}
                  onValueChange={(value) => setFormData({...formData, tax_rate: parseInt(value)})}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">0%</SelectItem>
                    <SelectItem value="4">4%</SelectItem>
                    <SelectItem value="10">10%</SelectItem>
                    <SelectItem value="20">20%</SelectItem>
                    <SelectItem value="22">22%</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Items */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-lg">{t('items')}</Label>
                <Button type="button" variant="outline" size="sm" onClick={addItem}>
                  <Plus className="w-4 h-4 mr-1" />
                  {t('add_item')}
                </Button>
              </div>

              {formData.items.map((item, index) => (
                <div key={index} className="grid grid-cols-12 gap-2 items-end p-3 bg-slate-50 dark:bg-slate-800 rounded-sm">
                  {/* FV/V */}
                  <div className="col-span-1">
                    <Label className="text-xs">FV/V</Label>
                    <Select
                      value={item.item_type}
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
                    <Label className="text-xs">{t('code')}</Label>
                    <Input
                      value={item.code}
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
                    <Label className="text-xs">{t('unit_price')}</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={item.unit_price}
                      onChange={(e) => updateItem(index, 'unit_price', parseFloat(e.target.value) || 0)}
                    />
                  </div>
                  {/* Total */}
                  <div className="col-span-1">
                    <Label className="text-xs">{t('total')}</Label>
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
            <div className="border-t pt-4 space-y-2">
              <div className="flex justify-between">
                <span>{t('subtotal')}</span>
                <span className="font-mono">€{totals.subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span>{t('iva')} ({totals.taxRate}%)</span>
                <span className="font-mono">€{totals.iva.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-xl font-bold border-t pt-2">
                <span>{t('total')}</span>
                <span className="font-mono text-brand-orange">€{totals.total.toFixed(2)}</span>
              </div>
            </div>

            {/* Notes */}
            <div>
              <Label>{t('notes')}</Label>
              <Textarea
                value={formData.notes}
                onChange={(e) => setFormData({...formData, notes: e.target.value})}
                placeholder={t('preventivo_notes_placeholder')}
                rows={2}
              />
            </div>

            {/* Actions */}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowNewDialog(false)}>
                {t('cancel')}
              </Button>
              <Button type="submit" className="bg-brand-orange hover:bg-brand-orange/90">
                <FileText className="w-4 h-4 mr-2" />
                {t('create_preventivo')}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* New Client Dialog */}
      <Dialog open={showNewClientDialog} onOpenChange={setShowNewClientDialog}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-brand-orange" />
              {t('new_client')}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label>{t('name')} *</Label>
              <Input
                value={newClientData.name}
                onChange={(e) => setNewClientData({...newClientData, name: e.target.value})}
                placeholder={t('client_name_placeholder')}
              />
            </div>
            <div>
              <Label>{t('address')}</Label>
              <Input
                value={newClientData.address}
                onChange={(e) => setNewClientData({...newClientData, address: e.target.value})}
              />
            </div>
            <div>
              <Label>{t('city')}</Label>
              <Input
                value={newClientData.city}
                onChange={(e) => setNewClientData({...newClientData, city: e.target.value})}
              />
            </div>
            <div>
              <Label>{t('vat')}</Label>
              <Input
                value={newClientData.vat}
                onChange={(e) => setNewClientData({...newClientData, vat: e.target.value})}
              />
            </div>
            <div>
              <Label>{t('phone')}</Label>
              <Input
                value={newClientData.phone}
                onChange={(e) => setNewClientData({...newClientData, phone: e.target.value})}
              />
            </div>
            <div>
              <Label>{t('email')}</Label>
              <Input
                type="email"
                value={newClientData.email}
                onChange={(e) => setNewClientData({...newClientData, email: e.target.value})}
              />
            </div>
            <div>
              <Label>{t('contact_person')}</Label>
              <Input
                value={newClientData.contact_person}
                onChange={(e) => setNewClientData({...newClientData, contact_person: e.target.value})}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setShowNewClientDialog(false)}>
                {t('cancel')}
              </Button>
              <Button onClick={createNewClient} className="bg-brand-orange hover:bg-brand-orange/90">
                <UserPlus className="w-4 h-4 mr-2" />
                {t('create')}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* View Preventivo Dialog */}
      <Dialog open={showViewDialog} onOpenChange={setShowViewDialog}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-brand-orange" />
              {selectedPreventivo?.number}
              {selectedPreventivo && getStatusBadge(selectedPreventivo.status)}
            </DialogTitle>
          </DialogHeader>

          {selectedPreventivo && (
            <div className="space-y-6">
              {/* Client Info */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-slate-500">{t('client')}</p>
                  <p className="font-semibold">{selectedPreventivo.client_name}</p>
                  {selectedPreventivo.client_address && <p className="text-sm">{selectedPreventivo.client_address}</p>}
                  {selectedPreventivo.client_vat && <p className="text-sm">P.IVA: {selectedPreventivo.client_vat}</p>}
                </div>
                <div className="text-right">
                  <p className="text-sm text-slate-500">{t('date')}</p>
                  <p className="font-semibold">{new Date(selectedPreventivo.created_at).toLocaleDateString()}</p>
                  <p className="text-sm text-slate-500 mt-2">{t('validity')}</p>
                  <p>{selectedPreventivo.validity_days} {t('days')}</p>
                </div>
              </div>

              {/* Title & Description */}
              <div>
                <h3 className="font-bold text-lg">{selectedPreventivo.title}</h3>
                {selectedPreventivo.description && (
                  <p className="text-slate-600 dark:text-slate-400 mt-1">{selectedPreventivo.description}</p>
                )}
              </div>

              {/* Items Table */}
              <div className="border rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-slate-100 dark:bg-slate-800">
                    <tr>
                      <th className="p-2 text-left">Nr</th>
                      <th className="p-2 text-left">FV/V</th>
                      <th className="p-2 text-left">{t('code')}</th>
                      <th className="p-2 text-left">{t('description')}</th>
                      <th className="p-2 text-right">{t('quantity')}</th>
                      <th className="p-2 text-right">{t('price')}</th>
                      <th className="p-2 text-right">{t('total')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedPreventivo.items?.map((item, idx) => (
                      <tr key={idx} className="border-t">
                        <td className="p-2">{idx + 1}</td>
                        <td className="p-2">{item.item_type}</td>
                        <td className="p-2">{item.code}</td>
                        <td className="p-2">{item.description}</td>
                        <td className="p-2 text-right">{item.quantity} {item.unit}</td>
                        <td className="p-2 text-right">€{item.unit_price?.toFixed(2)}</td>
                        <td className="p-2 text-right font-medium">€{(item.quantity * item.unit_price).toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals */}
              <div className="space-y-2 text-right">
                <div className="flex justify-between">
                  <span>{t('subtotal')}</span>
                  <span className="font-mono">€{selectedPreventivo.subtotal?.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>{t('iva')} ({selectedPreventivo.tax_rate || 20}%)</span>
                  <span className="font-mono">€{selectedPreventivo.tax_amount?.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-xl font-bold border-t pt-2">
                  <span>{t('total')}</span>
                  <span className="font-mono text-brand-orange">€{selectedPreventivo.total?.toFixed(2)}</span>
                </div>
              </div>

              {/* Notes */}
              {selectedPreventivo.notes && (
                <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                  <p className="text-sm text-slate-500">{t('notes')}</p>
                  <p>{selectedPreventivo.notes}</p>
                </div>
              )}

              {/* Actions */}
              <div className="flex justify-between pt-4 border-t">
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => {
                    const pdfData = {
                      number: selectedPreventivo.number,
                      date: new Date(selectedPreventivo.created_at).toLocaleDateString('sq-AL'),
                      client_name: selectedPreventivo.client_name,
                      client_address: selectedPreventivo.client_address,
                      client_vat: selectedPreventivo.client_vat,
                      items: selectedPreventivo.items,
                      subtotal: selectedPreventivo.subtotal,
                      tax_rate: selectedPreventivo.tax_rate,
                      tax_amount: selectedPreventivo.tax_amount,
                      total: selectedPreventivo.total,
                      notes: selectedPreventivo.notes
                    };
                    downloadInvoicePDF(pdfData, 'preventivo');
                  }}>
                    <Download className="w-4 h-4 mr-2" />
                    PDF
                  </Button>
                  <Button variant="outline" onClick={() => {
                    const pdfData = {
                      number: selectedPreventivo.number,
                      date: new Date(selectedPreventivo.created_at).toLocaleDateString('sq-AL'),
                      client_name: selectedPreventivo.client_name,
                      client_address: selectedPreventivo.client_address,
                      client_vat: selectedPreventivo.client_vat,
                      items: selectedPreventivo.items,
                      subtotal: selectedPreventivo.subtotal,
                      tax_rate: selectedPreventivo.tax_rate,
                      tax_amount: selectedPreventivo.tax_amount,
                      total: selectedPreventivo.total,
                      notes: selectedPreventivo.notes
                    };
                    previewInvoicePDF(pdfData, 'preventivo');
                  }}>
                    <Printer className="w-4 h-4 mr-2" />
                    {t('preview')}
                  </Button>
                  {canEditFinances && (
                    <Button variant="destructive" onClick={() => handleDelete(selectedPreventivo.id)}>
                      <Trash2 className="w-4 h-4 mr-2" />
                      {t('delete')}
                    </Button>
                  )}
                </div>

                {selectedPreventivo.status === 'pending' && canEditFinances && (
                  <div className="flex gap-2">
                    <Button 
                      className="bg-green-500 hover:bg-green-600"
                      onClick={() => handleApprove(selectedPreventivo)}
                    >
                      <CheckCircle className="w-4 h-4 mr-2" />
                      {t('approve')}
                    </Button>
                    <Button 
                      variant="destructive"
                      onClick={() => handleReject(selectedPreventivo)}
                    >
                      <XCircle className="w-4 h-4 mr-2" />
                      {t('reject')}
                    </Button>
                  </div>
                )}

                {selectedPreventivo.status === 'approved' && selectedPreventivo.cantiere_id && (
                  <Button onClick={() => navigate(`/cantieri/${selectedPreventivo.cantiere_id}`)}>
                    <Building2 className="w-4 h-4 mr-2" />
                    {t('view_cantiere')}
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* AI Generate Preventivo Dialog */}
      <Dialog open={showAIDialog} onOpenChange={setShowAIDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <div className="p-2 bg-gradient-to-br from-purple-500 to-blue-600 rounded-lg">
                <Wand2 className="w-5 h-5 text-white" />
              </div>
              {t('generate_preventivo_ai')}
            </DialogTitle>
          </DialogHeader>

          <div className="flex gap-4 flex-1 min-h-0">
            {/* Chat Section */}
            <div className="flex-1 flex flex-col border rounded-lg overflow-hidden">
              {/* Messages */}
              <ScrollArea className="flex-1 p-4">
                <div className="space-y-4">
                  {aiMessages.map((msg, idx) => (
                    <div key={idx} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      {msg.role === 'assistant' && (
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-blue-600 flex items-center justify-center flex-shrink-0">
                          <Bot className="w-4 h-4 text-white" />
                        </div>
                      )}
                      <div className={`max-w-[85%] p-3 rounded-2xl ${
                        msg.role === 'user'
                          ? 'bg-brand-blue text-white rounded-br-md'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white rounded-bl-md'
                      }`}>
                        <div className="whitespace-pre-wrap text-sm leading-relaxed">
                          {msg.content.split('\n').map((line, i) => {
                            let formatted = line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
                            return (
                              <span key={i}>
                                <span dangerouslySetInnerHTML={{ __html: formatted }} />
                                {i < msg.content.split('\n').length - 1 && <br />}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                      {msg.role === 'user' && (
                        <div className="w-8 h-8 rounded-full bg-slate-300 dark:bg-slate-600 flex items-center justify-center flex-shrink-0">
                          <User className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                        </div>
                      )}
                    </div>
                  ))}
                  
                  {aiLoading && (
                    <div className="flex gap-3">
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-blue-600 flex items-center justify-center">
                        <Bot className="w-4 h-4 text-white" />
                      </div>
                      <div className="bg-slate-100 dark:bg-slate-800 p-3 rounded-2xl rounded-bl-md">
                        <div className="flex items-center gap-2 text-slate-500">
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span className="text-sm">Sto generando il preventivo...</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </ScrollArea>

              {/* Input */}
              <div className="p-3 border-t">
                <div className="flex gap-2">
                  <Input
                    value={aiInput}
                    onChange={(e) => setAiInput(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && !e.shiftKey && handleAIGenerate()}
                    placeholder="Përshkruaj punën për të preventivuar..."
                    disabled={aiLoading}
                    className="flex-1"
                    data-testid="ai-preventivo-input"
                  />
                  <Button 
                    onClick={handleAIGenerate}
                    disabled={!aiInput.trim() || aiLoading}
                    className="bg-gradient-to-r from-purple-500 to-blue-600"
                    data-testid="ai-preventivo-send"
                  >
                    <Send className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Preview Section */}
            {aiGeneratedPreventivo && (
              <div className="w-80 border rounded-lg p-4 flex flex-col">
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-brand-orange" />
                  Anteprima Preventivo
                </h3>
                
                <div className="flex-1 overflow-auto space-y-3 text-sm">
                  <div className="p-2 bg-slate-50 dark:bg-slate-800 rounded">
                    <p className="font-medium">{aiGeneratedPreventivo.title}</p>
                    {aiGeneratedPreventivo.description && (
                      <p className="text-slate-500 text-xs mt-1">{aiGeneratedPreventivo.description}</p>
                    )}
                  </div>
                  
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-slate-500">Voci ({aiGeneratedPreventivo.items?.length || 0})</p>
                    {aiGeneratedPreventivo.items?.slice(0, 5).map((item, idx) => (
                      <div key={idx} className="flex justify-between text-xs p-1.5 bg-slate-50 dark:bg-slate-800 rounded">
                        <span className="truncate flex-1">{item.description}</span>
                        <span className="font-mono ml-2">€{(item.quantity * item.unit_price).toFixed(0)}</span>
                      </div>
                    ))}
                    {(aiGeneratedPreventivo.items?.length || 0) > 5 && (
                      <p className="text-xs text-slate-400 text-center">...e altre {aiGeneratedPreventivo.items.length - 5} voci</p>
                    )}
                  </div>
                  
                  <div className="border-t pt-2 space-y-1">
                    <div className="flex justify-between text-xs">
                      <span>Imponibile</span>
                      <span>€{aiGeneratedPreventivo.subtotal?.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-xs">
                      <span>IVA 20%</span>
                      <span>€{aiGeneratedPreventivo.tax_amount?.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-brand-orange">
                      <span>Totali</span>
                      <span>€{aiGeneratedPreventivo.total?.toFixed(2)}</span>
                    </div>
                  </div>
                  
                  {aiGeneratedPreventivo.estimated_days && (
                    <p className="text-xs text-slate-500">
                      ⏱️ Kohëzgjatja e parashikuar: {aiGeneratedPreventivo.estimated_days} ditë
                    </p>
                  )}
                </div>
                
                <Button 
                  onClick={applyAIPreventivo}
                  className="w-full mt-3 bg-brand-orange hover:bg-brand-orange/90"
                  data-testid="apply-ai-preventivo"
                >
                  <Check className="w-4 h-4 mr-2" />
                  Usa questo Preventivo
                </Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PreventiviPage;
