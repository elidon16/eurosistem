import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Textarea } from '../components/ui/textarea';
import { toast } from 'sonner';
import { 
  Plus, Search, Edit, Trash2, Wrench, MapPin, Euro,
  AlertTriangle, CheckCircle, Package, Building2
} from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const EQUIPMENT_CATEGORIES = [
  'Vegla Elektrike',
  'Vegla Manuale',
  'Matës & Diagnostikë',
  'Shkallë & Platformë',
  'Siguria',
  'Pajisje të Tjera'
];

const EQUIPMENT_STATUS = {
  disponibile: { label: 'I Disponueshëm', color: 'bg-green-100 text-green-700' },
  in_uso: { label: 'Në Përdorim', color: 'bg-blue-100 text-blue-700' },
  manutenzione: { label: 'Në Mirëmbajtje', color: 'bg-amber-100 text-amber-700' },
  riparazione: { label: 'Në Riparim', color: 'bg-red-100 text-red-700' },
  fuori_uso: { label: 'Jashtë Përdorimit', color: 'bg-slate-100 text-slate-500' }
};

const EquipmentPage = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [equipment, setEquipment] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [showDialog, setShowDialog] = useState(false);
  const [editingEquipment, setEditingEquipment] = useState(null);
  const [form, setForm] = useState({
    nome: '',
    categoria: '',
    marca: '',
    modello: '',
    numero_serie: '',
    data_acquisto: '',
    costo_acquisto: '',
    prossima_manutenzione: '',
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
        ...form,
        costo_acquisto: form.costo_acquisto ? parseFloat(form.costo_acquisto) : null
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
      toast.error(err.response?.data?.detail || 'Gabim');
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
      categoria: eq.categoria || '',
      marca: eq.marca || '',
      modello: eq.modello || '',
      numero_serie: eq.numero_serie || '',
      data_acquisto: eq.data_acquisto || '',
      costo_acquisto: eq.costo_acquisto || '',
      prossima_manutenzione: eq.prossima_manutenzione || '',
      note: eq.note || ''
    });
    setShowDialog(true);
  };

  const resetForm = () => {
    setEditingEquipment(null);
    setForm({
      nome: '',
      categoria: '',
      marca: '',
      modello: '',
      numero_serie: '',
      data_acquisto: '',
      costo_acquisto: '',
      prossima_manutenzione: '',
      note: ''
    });
  };

  const filteredEquipment = equipment.filter(eq => {
    const matchesSearch = eq.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (eq.marca && eq.marca.toLowerCase().includes(searchTerm.toLowerCase())) ||
                         (eq.numero_serie && eq.numero_serie.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesCategory = filterCategory === 'all' || eq.categoria === filterCategory;
    const matchesStatus = filterStatus === 'all' || eq.status === filterStatus;
    return matchesSearch && matchesCategory && matchesStatus;
  });

  const getMaintenanceStatus = (eq) => {
    if (!eq.prossima_manutenzione) return null;
    const today = new Date();
    const maint = new Date(eq.prossima_manutenzione);
    const days = Math.ceil((maint - today) / (1000 * 60 * 60 * 24));
    
    if (days <= 0) return { severity: 'critical', days };
    if (days <= 7) return { severity: 'high', days };
    if (days <= 30) return { severity: 'warning', days };
    return null;
  };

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
                  <Label>Kategoria</Label>
                  <Select value={form.categoria || 'none'} onValueChange={(v) => setForm(prev => ({ ...prev, categoria: v === 'none' ? '' : v }))}>
                    <SelectTrigger>
                      <SelectValue placeholder="Zgjidh..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Pa kategori</SelectItem>
                      {EQUIPMENT_CATEGORIES.map(cat => (
                        <SelectItem key={cat} value={cat}>{cat}</SelectItem>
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
                    value={form.numero_serie}
                    onChange={(e) => setForm(prev => ({ ...prev, numero_serie: e.target.value }))}
                    placeholder="SN123456"
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Data e Blerjes</Label>
                  <Input
                    type="date"
                    value={form.data_acquisto}
                    onChange={(e) => setForm(prev => ({ ...prev, data_acquisto: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Çmimi i Blerjes (€)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={form.costo_acquisto}
                    onChange={(e) => setForm(prev => ({ ...prev, costo_acquisto: e.target.value }))}
                    placeholder="150.00"
                  />
                </div>
              </div>
              
              <div>
                <Label>Mirëmbajtja e Ardhshme</Label>
                <Input
                  type="date"
                  value={form.prossima_manutenzione}
                  onChange={(e) => setForm(prev => ({ ...prev, prossima_manutenzione: e.target.value }))}
                />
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
        <Select value={filterCategory} onValueChange={setFilterCategory}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Kategoria" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Të gjitha</SelectItem>
            {EQUIPMENT_CATEGORIES.map(cat => (
              <SelectItem key={cat} value={cat}>{cat}</SelectItem>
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
          const maintStatus = getMaintenanceStatus(eq);
          const statusInfo = EQUIPMENT_STATUS[eq.status] || EQUIPMENT_STATUS.disponibile;
          
          return (
            <Card 
              key={eq.id} 
              className={`cursor-pointer hover:shadow-lg transition-shadow ${
                maintStatus?.severity === 'critical' ? 'border-red-500 border-2' : 
                maintStatus?.severity === 'high' ? 'border-orange-400 border' : 
                maintStatus?.severity === 'warning' ? 'border-amber-400 border' : ''
              }`}
              onClick={() => navigate(`/equipment/${eq.id}`)}
              data-testid={`equipment-card-${eq.id}`}
            >
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${
                      eq.status === 'disponibile' ? 'bg-green-100' : 
                      eq.status === 'in_uso' ? 'bg-blue-100' : 
                      eq.status === 'manutenzione' ? 'bg-amber-100' :
                      eq.status === 'riparazione' ? 'bg-red-100' : 'bg-slate-100'
                    }`}>
                      <Package className={`w-6 h-6 ${
                        eq.status === 'disponibile' ? 'text-green-600' : 
                        eq.status === 'in_uso' ? 'text-blue-600' : 
                        eq.status === 'manutenzione' ? 'text-amber-600' :
                        eq.status === 'riparazione' ? 'text-red-600' : 'text-slate-400'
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
                
                {/* Category */}
                {eq.categoria && (
                  <div className="mt-2">
                    <Badge variant="outline" className="text-xs">
                      {eq.categoria}
                    </Badge>
                  </div>
                )}
                
                {/* Maintenance Warning */}
                {maintStatus && (
                  <div className={`mt-3 flex items-center gap-2 text-xs ${
                    maintStatus.severity === 'critical' ? 'text-red-600' : 
                    maintStatus.severity === 'high' ? 'text-orange-600' : 'text-amber-600'
                  }`}>
                    <AlertTriangle className="w-3 h-3" />
                    <span>
                      {maintStatus.days <= 0 
                        ? `Mirëmbajtja e vonuar ${Math.abs(maintStatus.days)} ditë`
                        : `Mirëmbajtja për ${maintStatus.days} ditë`
                      }
                    </span>
                  </div>
                )}
                
                {/* Location & Cost Info */}
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between text-sm text-slate-500">
                  <div className="flex items-center gap-1">
                    {eq.cantiere_nome ? (
                      <>
                        <Building2 className="w-3 h-3" />
                        <span className="truncate max-w-[120px]">{eq.cantiere_nome}</span>
                      </>
                    ) : (
                      <>
                        <MapPin className="w-3 h-3" />
                        <span>Magazinë</span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <Euro className="w-3 h-3" />
                    <span>€{(eq.totale_costi || 0).toLocaleString()}</span>
                  </div>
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
