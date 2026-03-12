import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Textarea } from '../components/ui/textarea';
import { toast } from 'sonner';
import { 
  Plus, Search, Edit, Trash2, MapPin, Euro, Package, Building2
} from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const EQUIPMENT_TYPES = [
  { value: 'utensile_elettrico', label: 'Vegël Elektrike' },
  { value: 'strumento_misura', label: 'Instrument Matjeje' },
  { value: 'scala_ponteggio', label: 'Shkallë/Skelë' },
  { value: 'generatore', label: 'Gjenerator' },
  { value: 'utensile_manuale', label: 'Vegël Dore' },
  { value: 'altro', label: 'Tjetër' }
];

const EQUIPMENT_STATUS = {
  disponibile: { label: 'I Disponueshëm', color: 'bg-green-100 text-green-700' },
  in_cantiere: { label: 'Në Kantier', color: 'bg-blue-100 text-blue-700' },
  in_riparazione: { label: 'Në Riparim', color: 'bg-amber-100 text-amber-700' },
  fuori_servizio: { label: 'Jashtë Shërbimit', color: 'bg-slate-100 text-slate-500' }
};

const EquipmentPage = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [equipment, setEquipment] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [showDialog, setShowDialog] = useState(false);
  const [editingEquipment, setEditingEquipment] = useState(null);
  const [form, setForm] = useState({
    nome: '',
    tipo: '',
    marca: '',
    modello: '',
    numero_seriale: '',
    anno_acquisto: '',
    valore_acquisto: '',
    note: ''
  });

  useEffect(() => {
    fetchEquipment();
  }, []);

  const fetchEquipment = async () => {
    try {
      const res = await axios.get(`${API}/equipment`);
      setEquipment(res.data);
    } catch (err) {
      toast.error('Gabim në ngarkimin e pajisjeve');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        nome: form.nome,
        tipo: form.tipo,
        marca: form.marca || null,
        modello: form.modello || null,
        numero_seriale: form.numero_seriale || null,
        anno_acquisto: form.anno_acquisto ? parseInt(form.anno_acquisto) : null,
        valore_acquisto: form.valore_acquisto ? parseFloat(form.valore_acquisto) : null,
        note: form.note || null
      };

      if (editingEquipment) {
        await axios.put(`${API}/equipment/${editingEquipment.id}`, payload);
        toast.success('Pajisja u përditësua');
      } else {
        await axios.post(`${API}/equipment`, payload);
        toast.success('Pajisja u shtua');
      }
      
      setShowDialog(false);
      resetForm();
      fetchEquipment();
    } catch (err) {
      const detail = err.response?.data?.detail;
      if (Array.isArray(detail)) {
        toast.error(detail.map(d => d.msg).join(', '));
      } else if (typeof detail === 'string') {
        toast.error(detail);
      } else {
        toast.error('Gabim në ruajtje');
      }
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Je i sigurt që dëshiron të fshish këtë pajisje?')) return;
    try {
      await axios.delete(`${API}/equipment/${id}`);
      toast.success('Pajisja u fshi');
      fetchEquipment();
    } catch (err) {
      toast.error('Gabim në fshirje');
    }
  };

  const openEdit = (eq) => {
    setEditingEquipment(eq);
    setForm({
      nome: eq.nome,
      tipo: eq.tipo || '',
      marca: eq.marca || '',
      modello: eq.modello || '',
      numero_seriale: eq.numero_seriale || '',
      anno_acquisto: eq.anno_acquisto || '',
      valore_acquisto: eq.valore_acquisto || '',
      note: eq.note || ''
    });
    setShowDialog(true);
  };

  const resetForm = () => {
    setEditingEquipment(null);
    setForm({
      nome: '',
      tipo: '',
      marca: '',
      modello: '',
      numero_seriale: '',
      anno_acquisto: '',
      valore_acquisto: '',
      note: ''
    });
  };

  const filteredEquipment = equipment.filter(eq => {
    const matchesSearch = eq.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (eq.marca && eq.marca.toLowerCase().includes(searchTerm.toLowerCase())) ||
                         (eq.numero_seriale && eq.numero_seriale.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesType = filterType === 'all' || eq.tipo === filterType;
    const matchesStatus = filterStatus === 'all' || eq.status === filterStatus;
    return matchesSearch && matchesType && matchesStatus;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-blue"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-barlow font-bold text-slate-800 dark:text-white uppercase tracking-wide">
            Pajisjet
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            {equipment.length} pajisje në total
          </p>
        </div>
        
        <Dialog open={showDialog} onOpenChange={(open) => { setShowDialog(open); if (!open) resetForm(); }}>
          <DialogTrigger asChild>
            <Button className="bg-brand-blue hover:bg-brand-blue/90" data-testid="add-equipment-btn">
              <Plus className="w-4 h-4 mr-2" />
              Shto Pajisje
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-barlow uppercase">
                {editingEquipment ? 'Ndrysho Pajisjen' : 'Shto Pajisje të Re'}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4 pt-4">
              <div>
                <Label>Emri i Pajisjes *</Label>
                <Input
                  value={form.nome}
                  onChange={(e) => setForm(prev => ({ ...prev, nome: e.target.value }))}
                  placeholder="Trapan Bosch"
                  required
                  data-testid="equipment-name-input"
                />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Lloji *</Label>
                  <Select value={form.tipo || 'none'} onValueChange={(v) => setForm(prev => ({ ...prev, tipo: v === 'none' ? '' : v }))}>
                    <SelectTrigger>
                      <SelectValue placeholder="Zgjidh llojin..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Zgjidh...</SelectItem>
                      {EQUIPMENT_TYPES.map(t => (
                        <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Marka</Label>
                  <Input
                    value={form.marca}
                    onChange={(e) => setForm(prev => ({ ...prev, marca: e.target.value }))}
                    placeholder="Bosch, Makita..."
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Modeli</Label>
                  <Input
                    value={form.modello}
                    onChange={(e) => setForm(prev => ({ ...prev, modello: e.target.value }))}
                    placeholder="GSB 18V-55"
                  />
                </div>
                <div>
                  <Label>Nr. Serik</Label>
                  <Input
                    value={form.numero_seriale}
                    onChange={(e) => setForm(prev => ({ ...prev, numero_seriale: e.target.value }))}
                    placeholder="SN123456"
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Viti i Blerjes</Label>
                  <Input
                    type="number"
                    min="1990"
                    max="2030"
                    value={form.anno_acquisto}
                    onChange={(e) => setForm(prev => ({ ...prev, anno_acquisto: e.target.value }))}
                    placeholder="2023"
                  />
                </div>
                <div>
                  <Label>Vlera e Blerjes (€)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={form.valore_acquisto}
                    onChange={(e) => setForm(prev => ({ ...prev, valore_acquisto: e.target.value }))}
                    placeholder="150.00"
                  />
                </div>
              </div>
              
              <div>
                <Label>Shënime</Label>
                <Textarea
                  value={form.note}
                  onChange={(e) => setForm(prev => ({ ...prev, note: e.target.value }))}
                  placeholder="Shënime shtesë..."
                  rows={2}
                />
              </div>
              
              <div className="flex justify-end gap-2 pt-4">
                <Button type="button" variant="outline" onClick={() => { setShowDialog(false); resetForm(); }}>
                  Anulo
                </Button>
                <Button type="submit" className="bg-brand-blue hover:bg-brand-blue/90" data-testid="save-equipment-btn">
                  {editingEquipment ? 'Ruaj' : 'Shto'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Kërko për emër, markë ose nr. serik..."
            className="pl-10"
            data-testid="equipment-search"
          />
        </div>
        <Select value={filterType} onValueChange={setFilterType}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Lloji" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Të gjitha</SelectItem>
            {EQUIPMENT_TYPES.map(t => (
              <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Statusi" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Të gjitha</SelectItem>
            {Object.entries(EQUIPMENT_STATUS).map(([key, val]) => (
              <SelectItem key={key} value={key}>{val.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Equipment Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredEquipment.map((eq) => {
          const statusInfo = EQUIPMENT_STATUS[eq.status] || EQUIPMENT_STATUS.disponibile;
          const typeInfo = EQUIPMENT_TYPES.find(t => t.value === eq.tipo);
          
          return (
            <Card 
              key={eq.id} 
              className="cursor-pointer hover:shadow-lg transition-shadow"
              onClick={() => navigate(`/equipment/${eq.id}`)}
              data-testid={`equipment-card-${eq.id}`}
            >
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${
                      eq.status === 'disponibile' ? 'bg-green-100' : 
                      eq.status === 'in_cantiere' ? 'bg-blue-100' : 
                      eq.status === 'in_riparazione' ? 'bg-amber-100' : 'bg-slate-100'
                    }`}>
                      <Package className={`w-6 h-6 ${
                        eq.status === 'disponibile' ? 'text-green-600' : 
                        eq.status === 'in_cantiere' ? 'text-blue-600' : 
                        eq.status === 'in_riparazione' ? 'text-amber-600' : 'text-slate-400'
                      }`} />
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-800 dark:text-white">
                        {eq.nome}
                      </h3>
                      {eq.marca && (
                        <p className="text-sm text-slate-500">{eq.marca} {eq.modello}</p>
                      )}
                    </div>
                  </div>
                  
                  <Badge className={statusInfo.color}>
                    {statusInfo.label}
                  </Badge>
                </div>
                
                {/* Type Badge */}
                {typeInfo && (
                  <div className="mt-2">
                    <Badge variant="outline" className="text-xs">
                      {typeInfo.label}
                    </Badge>
                  </div>
                )}
                
                {/* Location Info */}
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between text-sm text-slate-500">
                  <div className="flex items-center gap-1">
                    {eq.cantiere_attuale ? (
                      <>
                        <Building2 className="w-3 h-3" />
                        <span className="truncate max-w-[120px]">Në Kantier</span>
                      </>
                    ) : (
                      <>
                        <MapPin className="w-3 h-3" />
                        <span>Magazinë</span>
                      </>
                    )}
                  </div>
                  {eq.valore_acquisto && (
                    <div className="flex items-center gap-1">
                      <Euro className="w-3 h-3" />
                      <span>€{eq.valore_acquisto.toLocaleString()}</span>
                    </div>
                  )}
                </div>
                
                {/* Actions */}
                <div className="mt-3 flex justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={(e) => { e.stopPropagation(); openEdit(eq); }}
                    data-testid={`edit-equipment-${eq.id}`}
                  >
                    <Edit className="w-4 h-4" />
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="text-red-500 hover:text-red-600"
                    onClick={(e) => { e.stopPropagation(); handleDelete(eq.id); }}
                    data-testid={`delete-equipment-${eq.id}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {filteredEquipment.length === 0 && (
        <Card className="p-12 text-center">
          <Package className="w-16 h-16 mx-auto text-slate-300 mb-4" />
          <p className="text-slate-500">
            {searchTerm || filterCategory !== 'all' || filterStatus !== 'all' 
              ? 'Asnjë pajisje nuk u gjet me këto filtra' 
              : 'Asnjë pajisje e regjistruar'}
          </p>
        </Card>
      )}
    </div>
  );
};

export default EquipmentPage;
