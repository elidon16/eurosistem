import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { ScrollArea } from '../components/ui/scroll-area';
import { 
  Building2, Plus, Search, Edit, Trash2, Phone, Mail, MapPin, User, FileText, ChevronRight
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const SuppliersPage = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [fornitori, setFornitori] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [editingFornitore, setEditingFornitore] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  
  const [formData, setFormData] = useState({
    name: '',
    nipt: '',
    address: '',
    city: '',
    country: 'Albania',
    phone: '',
    email: '',
    contact_person: '',
    notes: ''
  });

  useEffect(() => {
    fetchFornitori();
  }, []);

  const fetchFornitori = async () => {
    try {
      const res = await axios.get(`${API}/fornitori`);
      setFornitori(res.data);
    } catch (err) {
      console.error('Error:', err);
      toast.error(t('error'));
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      nipt: '',
      address: '',
      city: '',
      country: 'Albania',
      phone: '',
      email: '',
      contact_person: '',
      notes: ''
    });
    setEditingFornitore(null);
  };

  const handleOpenDialog = (fornitore = null) => {
    if (fornitore) {
      setEditingFornitore(fornitore);
      setFormData({
        name: fornitore.name || '',
        nipt: fornitore.nipt || '',
        address: fornitore.address || '',
        city: fornitore.city || '',
        country: fornitore.country || 'Albania',
        phone: fornitore.phone || '',
        email: fornitore.email || '',
        contact_person: fornitore.contact_person || '',
        notes: fornitore.notes || ''
      });
    } else {
      resetForm();
    }
    setShowDialog(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.name.trim()) {
      toast.error(t('name_required') || 'Nome richiesto');
      return;
    }
    
    try {
      if (editingFornitore) {
        await axios.put(`${API}/fornitori/${editingFornitore.id}`, formData);
        toast.success(t('supplier_updated') || 'Fornitore aggiornato');
      } else {
        await axios.post(`${API}/fornitori`, formData);
        toast.success(t('supplier_created') || 'Fornitore creato');
      }
      fetchFornitori();
      setShowDialog(false);
      resetForm();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const handleDelete = async (fornitore) => {
    if (!window.confirm(t('confirm_delete') || 'Confermi l\'eliminazione?')) return;
    
    try {
      await axios.delete(`${API}/fornitori/${fornitore.id}`);
      toast.success(t('supplier_deleted') || 'Fornitore eliminato');
      fetchFornitori();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const filteredFornitori = fornitori.filter(f => 
    f.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (f.nipt && f.nipt.toLowerCase().includes(searchQuery.toLowerCase())) ||
    (f.city && f.city.toLowerCase().includes(searchQuery.toLowerCase()))
  );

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
            {t('suppliers') || 'Fornitori'}
          </h1>
          <p className="text-slate-600 dark:text-slate-400">
            {t('manage_suppliers') || 'Gestisci i fornitori aziendali'}
          </p>
        </div>
        
        <Dialog open={showDialog} onOpenChange={setShowDialog}>
          <DialogTrigger asChild>
            <Button onClick={() => handleOpenDialog()} data-testid="add-supplier-btn">
              <Plus className="w-4 h-4 mr-2" />
              {t('add_supplier') || 'Nuovo Fornitore'}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>
                {editingFornitore ? (t('edit_supplier') || 'Modifica Fornitore') : (t('add_supplier') || 'Nuovo Fornitore')}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <Label>{t('name') || 'Nome'} *</Label>
                  <Input
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                    placeholder="Nome fornitore"
                    data-testid="supplier-name-input"
                  />
                </div>
                
                <div>
                  <Label>NIPT / P.IVA</Label>
                  <Input
                    value={formData.nipt}
                    onChange={(e) => setFormData({...formData, nipt: e.target.value})}
                    placeholder="L12345678A"
                    data-testid="supplier-nipt-input"
                  />
                </div>
                
                <div>
                  <Label>{t('contact_person') || 'Persona di contatto'}</Label>
                  <Input
                    value={formData.contact_person}
                    onChange={(e) => setFormData({...formData, contact_person: e.target.value})}
                    placeholder="Nome referente"
                  />
                </div>
                
                <div className="col-span-2">
                  <Label>{t('address') || 'Indirizzo'}</Label>
                  <Input
                    value={formData.address}
                    onChange={(e) => setFormData({...formData, address: e.target.value})}
                    placeholder="Via, numero civico"
                  />
                </div>
                
                <div>
                  <Label>{t('city') || 'Città'}</Label>
                  <Input
                    value={formData.city}
                    onChange={(e) => setFormData({...formData, city: e.target.value})}
                    placeholder="Tirana"
                  />
                </div>
                
                <div>
                  <Label>{t('country') || 'Paese'}</Label>
                  <Input
                    value={formData.country}
                    onChange={(e) => setFormData({...formData, country: e.target.value})}
                    placeholder="Albania"
                  />
                </div>
                
                <div>
                  <Label>{t('phone') || 'Telefono'}</Label>
                  <Input
                    value={formData.phone}
                    onChange={(e) => setFormData({...formData, phone: e.target.value})}
                    placeholder="+355 69 123 4567"
                  />
                </div>
                
                <div>
                  <Label>Email</Label>
                  <Input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({...formData, email: e.target.value})}
                    placeholder="email@fornitore.al"
                  />
                </div>
                
                <div className="col-span-2">
                  <Label>{t('notes') || 'Note'}</Label>
                  <Textarea
                    value={formData.notes}
                    onChange={(e) => setFormData({...formData, notes: e.target.value})}
                    placeholder="Note aggiuntive..."
                    rows={2}
                  />
                </div>
              </div>
              
              <div className="flex justify-end gap-2 pt-4">
                <Button type="button" variant="outline" onClick={() => setShowDialog(false)}>
                  {t('cancel') || 'Annulla'}
                </Button>
                <Button type="submit" data-testid="save-supplier-btn">
                  {t('save') || 'Salva'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <Input
          placeholder={t('search') || 'Cerca...'}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10"
          data-testid="supplier-search-input"
        />
      </div>

      {/* Suppliers Grid */}
      {filteredFornitori.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Building2 className="w-12 h-12 mx-auto text-slate-300 mb-4" />
            <p className="text-slate-500">{t('no_suppliers') || 'Nessun fornitore trovato'}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredFornitori.map((fornitore) => (
            <Card 
              key={fornitore.id} 
              className="hover:shadow-md transition-shadow cursor-pointer" 
              onClick={() => navigate(`/suppliers/${fornitore.id}`)}
              data-testid={`supplier-card-${fornitore.id}`}
            >
              <CardHeader className="pb-2">
                <div className="flex justify-between items-start">
                  <CardTitle className="text-lg">{fornitore.name}</CardTitle>
                  <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenDialog(fornitore)}
                      data-testid={`edit-supplier-${fornitore.id}`}
                    >
                      <Edit className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(fornitore)}
                      className="text-red-500 hover:text-red-600"
                      data-testid={`delete-supplier-${fornitore.id}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {fornitore.nipt && (
                  <div className="flex items-center gap-2 text-slate-600">
                    <FileText className="w-4 h-4" />
                    <span>NIPT: {fornitore.nipt}</span>
                  </div>
                )}
                {(fornitore.city || fornitore.address) && (
                  <div className="flex items-center gap-2 text-slate-600">
                    <MapPin className="w-4 h-4" />
                    <span>{[fornitore.address, fornitore.city, fornitore.country].filter(Boolean).join(', ')}</span>
                  </div>
                )}
                {fornitore.phone && (
                  <div className="flex items-center gap-2 text-slate-600">
                    <Phone className="w-4 h-4" />
                    <span>{fornitore.phone}</span>
                  </div>
                )}
                {fornitore.email && (
                  <div className="flex items-center gap-2 text-slate-600">
                    <Mail className="w-4 h-4" />
                    <span>{fornitore.email}</span>
                  </div>
                )}
                {fornitore.contact_person && (
                  <div className="flex items-center gap-2 text-slate-600">
                    <User className="w-4 h-4" />
                    <span>{fornitore.contact_person}</span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-2 border-t">
                  <Badge variant="outline" className="text-xs">
                    {fornitore.invoice_count || 0} {t('invoices') || 'fatture'}
                  </Badge>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default SuppliersPage;
