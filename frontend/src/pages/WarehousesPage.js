import React, { useState, useEffect } from 'react';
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
import Select from 'react-select';
import { 
  Warehouse, Plus, Search, Edit, Trash2, MapPin, Users, Package, ArrowRight, Building2
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const WarehousesPage = () => {
  const { t } = useLanguage();
  const [magazzini, setMagazzini] = useState([]);
  const [dipendenti, setDipendenti] = useState([]);
  const [cantieri, setCantieri] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [showStockDialog, setShowStockDialog] = useState(false);
  const [showTransferDialog, setShowTransferDialog] = useState(false);
  const [editingMagazzino, setEditingMagazzino] = useState(null);
  const [selectedMagazzino, setSelectedMagazzino] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  
  const [formData, setFormData] = useState({
    name: '',
    address: '',
    city: '',
    responsabili_ids: [],
    notes: ''
  });

  const [transferData, setTransferData] = useState({
    item_description: '',
    quantity: 0,
    unit: 'pz',
    unit_price: 0,
    source_type: 'magazzino',
    source_id: '',
    destination_type: 'cantiere',
    destination_id: ''
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [magazziniRes, usersRes, cantieriRes] = await Promise.all([
        axios.get(`${API}/magazzini`),
        axios.get(`${API}/users`),
        axios.get(`${API}/cantieri`)
      ]);
      setMagazzini(magazziniRes.data);
      setDipendenti(usersRes.data.filter(u => u.active));
      setCantieri(cantieriRes.data.filter(c => c.status === 'attivo'));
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
      address: '',
      city: '',
      responsabili_ids: [],
      notes: ''
    });
    setEditingMagazzino(null);
  };

  const handleOpenDialog = (magazzino = null) => {
    if (magazzino) {
      setEditingMagazzino(magazzino);
      setFormData({
        name: magazzino.name || '',
        address: magazzino.address || '',
        city: magazzino.city || '',
        responsabili_ids: magazzino.responsabili_ids || [],
        notes: magazzino.notes || ''
      });
    } else {
      resetForm();
    }
    setShowDialog(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.name.trim() || !formData.city.trim()) {
      toast.error(t('required_fields') || 'Compila i campi obbligatori');
      return;
    }
    
    try {
      if (editingMagazzino) {
        await axios.put(`${API}/magazzini/${editingMagazzino.id}`, formData);
        toast.success(t('warehouse_updated') || 'Magazzino aggiornato');
      } else {
        await axios.post(`${API}/magazzini`, formData);
        toast.success(t('warehouse_created') || 'Magazzino creato');
      }
      fetchData();
      setShowDialog(false);
      resetForm();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const handleDelete = async (magazzino) => {
    if (!window.confirm(t('confirm_delete') || 'Confermi l\'eliminazione?')) return;
    
    try {
      await axios.delete(`${API}/magazzini/${magazzino.id}`);
      toast.success(t('warehouse_deleted') || 'Magazzino eliminato');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const handleViewStock = async (magazzino) => {
    try {
      const res = await axios.get(`${API}/magazzini/${magazzino.id}`);
      setSelectedMagazzino(res.data);
      setShowStockDialog(true);
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const handleOpenTransfer = (magazzino, item) => {
    setTransferData({
      item_description: item.description,
      quantity: 1,
      unit: item.unit,
      unit_price: item.unit_price,
      source_type: 'magazzino',
      source_id: magazzino.id,
      destination_type: 'cantiere',
      destination_id: ''
    });
    setSelectedMagazzino(magazzino);
    setShowTransferDialog(true);
  };

  const handleTransfer = async (e) => {
    e.preventDefault();
    
    if (!transferData.destination_id || transferData.quantity <= 0) {
      toast.error(t('invalid_data') || 'Dati non validi');
      return;
    }
    
    try {
      await axios.post(`${API}/stock/transfer`, transferData);
      toast.success(t('transfer_completed') || 'Trasferimento completato');
      setShowTransferDialog(false);
      // Refresh stock
      handleViewStock(selectedMagazzino);
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const filteredMagazzini = magazzini.filter(m => 
    m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (m.city && m.city.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const responsabiliOptions = dipendenti.map(d => ({
    value: d.id,
    label: `${d.full_name} (${t(d.role)})`
  }));

  const destinationOptions = transferData.destination_type === 'cantiere' 
    ? cantieri.map(c => ({ value: c.id, label: c.name }))
    : magazzini.filter(m => m.id !== transferData.source_id).map(m => ({ value: m.id, label: m.name }));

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
            {t('warehouses') || 'Magazzini'}
          </h1>
          <p className="text-slate-600 dark:text-slate-400">
            {t('manage_warehouses') || 'Gestisci i magazzini e lo stock'}
          </p>
        </div>
        
        <Dialog open={showDialog} onOpenChange={setShowDialog}>
          <DialogTrigger asChild>
            <Button onClick={() => handleOpenDialog()} data-testid="add-warehouse-btn">
              <Plus className="w-4 h-4 mr-2" />
              {t('add_warehouse') || 'Nuovo Magazzino'}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>
                {editingMagazzino ? (t('edit_warehouse') || 'Modifica Magazzino') : (t('add_warehouse') || 'Nuovo Magazzino')}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label>{t('name') || 'Nome'} *</Label>
                <Input
                  value={formData.name}
                  onChange={(e) => setFormData({...formData, name: e.target.value})}
                  placeholder="Nome magazzino"
                  data-testid="warehouse-name-input"
                />
              </div>
              
              <div>
                <Label>{t('address') || 'Indirizzo'}</Label>
                <Input
                  value={formData.address}
                  onChange={(e) => setFormData({...formData, address: e.target.value})}
                  placeholder="Via, numero civico"
                />
              </div>
              
              <div>
                <Label>{t('city') || 'Città'} *</Label>
                <Input
                  value={formData.city}
                  onChange={(e) => setFormData({...formData, city: e.target.value})}
                  placeholder="Tirana"
                  data-testid="warehouse-city-input"
                />
              </div>
              
              <div>
                <Label>{t('responsabili') || 'Responsabili'}</Label>
                <Select
                  isMulti
                  options={responsabiliOptions}
                  value={responsabiliOptions.filter(o => formData.responsabili_ids.includes(o.value))}
                  onChange={(selected) => setFormData({
                    ...formData, 
                    responsabili_ids: selected ? selected.map(s => s.value) : []
                  })}
                  placeholder={t('select_responsabili') || 'Seleziona responsabili...'}
                  className="react-select-container"
                  classNamePrefix="react-select"
                />
              </div>
              
              <div>
                <Label>{t('notes') || 'Note'}</Label>
                <Textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({...formData, notes: e.target.value})}
                  placeholder="Note aggiuntive..."
                  rows={2}
                />
              </div>
              
              <div className="flex justify-end gap-2 pt-4">
                <Button type="button" variant="outline" onClick={() => setShowDialog(false)}>
                  {t('cancel') || 'Annulla'}
                </Button>
                <Button type="submit" data-testid="save-warehouse-btn">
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
          data-testid="warehouse-search-input"
        />
      </div>

      {/* Warehouses Grid */}
      {filteredMagazzini.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Warehouse className="w-12 h-12 mx-auto text-slate-300 mb-4" />
            <p className="text-slate-500">{t('no_warehouses') || 'Nessun magazzino trovato'}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredMagazzini.map((magazzino) => (
            <Card key={magazzino.id} className="hover:shadow-md transition-shadow" data-testid={`warehouse-card-${magazzino.id}`}>
              <CardHeader className="pb-2">
                <div className="flex justify-between items-start">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Warehouse className="w-5 h-5 text-brand-blue" />
                    {magazzino.name}
                  </CardTitle>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenDialog(magazzino)}
                      data-testid={`edit-warehouse-${magazzino.id}`}
                    >
                      <Edit className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(magazzino)}
                      className="text-red-500 hover:text-red-600"
                      data-testid={`delete-warehouse-${magazzino.id}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex items-center gap-2 text-slate-600">
                  <MapPin className="w-4 h-4" />
                  <span>{[magazzino.address, magazzino.city].filter(Boolean).join(', ')}</span>
                </div>
                
                {magazzino.responsabili_names && magazzino.responsabili_names.length > 0 && (
                  <div className="flex items-start gap-2 text-slate-600">
                    <Users className="w-4 h-4 mt-0.5" />
                    <div className="flex flex-wrap gap-1">
                      {magazzino.responsabili_names.map((name, i) => (
                        <Badge key={i} variant="secondary" className="text-xs">
                          {name}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
                
                <Button 
                  variant="outline" 
                  size="sm" 
                  className="w-full mt-2"
                  onClick={() => handleViewStock(magazzino)}
                  data-testid={`view-stock-${magazzino.id}`}
                >
                  <Package className="w-4 h-4 mr-2" />
                  {t('view_stock') || 'Visualizza Stock'}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Stock Dialog */}
      <Dialog open={showStockDialog} onOpenChange={setShowStockDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Package className="w-5 h-5" />
              Stock - {selectedMagazzino?.name}
            </DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[60vh]">
            {selectedMagazzino?.stock && selectedMagazzino.stock.length > 0 ? (
              <div className="space-y-2">
                {selectedMagazzino.stock.map((item, index) => (
                  <div 
                    key={index}
                    className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-lg"
                  >
                    <div>
                      <p className="font-medium">{item.description}</p>
                      <p className="text-sm text-slate-500">
                        {item.quantity} {item.unit} - €{item.unit_price?.toFixed(2)}/unità
                      </p>
                    </div>
                    <Button 
                      size="sm" 
                      variant="outline"
                      onClick={() => handleOpenTransfer(selectedMagazzino, item)}
                    >
                      <ArrowRight className="w-4 h-4 mr-1" />
                      {t('transfer') || 'Trasferisci'}
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-slate-500">
                <Package className="w-12 h-12 mx-auto mb-4 text-slate-300" />
                {t('no_stock') || 'Nessun articolo in stock'}
              </div>
            )}
          </ScrollArea>
        </DialogContent>
      </Dialog>

      {/* Transfer Dialog */}
      <Dialog open={showTransferDialog} onOpenChange={setShowTransferDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('transfer_stock') || 'Trasferisci Stock'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleTransfer} className="space-y-4">
            <div>
              <Label>{t('item') || 'Articolo'}</Label>
              <Input value={transferData.item_description} disabled />
            </div>
            
            <div>
              <Label>{t('quantity') || 'Quantità'}</Label>
              <Input
                type="number"
                min="1"
                value={transferData.quantity}
                onChange={(e) => setTransferData({...transferData, quantity: parseFloat(e.target.value)})}
                data-testid="transfer-quantity-input"
              />
            </div>
            
            <div>
              <Label>{t('destination_type') || 'Tipo Destinazione'}</Label>
              <div className="flex gap-2 mt-1">
                <Button
                  type="button"
                  variant={transferData.destination_type === 'cantiere' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setTransferData({...transferData, destination_type: 'cantiere', destination_id: ''})}
                >
                  <Building2 className="w-4 h-4 mr-1" />
                  {t('cantiere') || 'Cantiere'}
                </Button>
                <Button
                  type="button"
                  variant={transferData.destination_type === 'magazzino' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setTransferData({...transferData, destination_type: 'magazzino', destination_id: ''})}
                >
                  <Warehouse className="w-4 h-4 mr-1" />
                  {t('warehouse') || 'Magazzino'}
                </Button>
              </div>
            </div>
            
            <div>
              <Label>{t('destination') || 'Destinazione'}</Label>
              <Select
                options={destinationOptions}
                value={destinationOptions.find(o => o.value === transferData.destination_id)}
                onChange={(selected) => setTransferData({...transferData, destination_id: selected?.value || ''})}
                placeholder={t('select_destination') || 'Seleziona destinazione...'}
                className="react-select-container"
                classNamePrefix="react-select"
              />
            </div>
            
            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => setShowTransferDialog(false)}>
                {t('cancel') || 'Annulla'}
              </Button>
              <Button type="submit" data-testid="confirm-transfer-btn">
                {t('confirm_transfer') || 'Conferma Trasferimento'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default WarehousesPage;
