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
import { toast } from 'sonner';
import { 
  Plus, Search, Car, Truck, Edit, Trash2, User, Calendar,
  AlertTriangle, CheckCircle, Euro, Camera, FileText
} from 'lucide-react';
import { PhotoUploader, DocumentUploader, PhotoGallery, DocumentList } from '../components/CloudinaryUpload';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const VehiclesPage = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [showDialog, setShowDialog] = useState(false);
  const [users, setUsers] = useState([]);
  const [editingVehicle, setEditingVehicle] = useState(null);
  const [form, setForm] = useState({
    marka: '',
    modello: '',
    targa: '',
    anno: '',
    colore: '',
    conducente_id: '',
    attivo: true
  });

  useEffect(() => {
    fetchVehicles();
    fetchUsers();
  }, []);

  const fetchVehicles = async () => {
    try {
      const res = await axios.get(`${API}/vehicles`);
      setVehicles(res.data);
    } catch (err) {
      toast.error('Gabim në ngarkimin e automjeteve');
    } finally {
      setLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      const res = await axios.get(`${API}/users`);
      setUsers(res.data.filter(u => ['operaio', 'capo_cantiere', 'supervisor'].includes(u.role)));
    } catch (err) {
      console.error('Error fetching users:', err);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        anno: form.anno ? parseInt(form.anno) : null,
        conducente_id: form.conducente_id || null
      };

      if (editingVehicle) {
        await axios.put(`${API}/vehicles/${editingVehicle.id}`, payload);
        toast.success('Automjeti u përditësua');
      } else {
        await axios.post(`${API}/vehicles`, payload);
        toast.success('Automjeti u shtua');
      }
      
      setShowDialog(false);
      resetForm();
      fetchVehicles();
    } catch (err) {
      toast.error(err.response?.data?.detail);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Je i sigurt që dëshiron të fshish këtë automjet?')) return;
    try {
      await axios.delete(`${API}/vehicles/${id}`);
      toast.success('Automjeti u fshi');
      fetchVehicles();
    } catch (err) {
      toast.error('Gabim në fshirje');
    }
  };

  const openEdit = (vehicle) => {
    setEditingVehicle(vehicle);
    setForm({
      marka: vehicle.marka,
      modello: vehicle.modello,
      targa: vehicle.targa,
      anno: vehicle.anno,
      colore: vehicle.colore,
      conducente_id: vehicle.conducente_id,
      attivo: vehicle.attivo
    });
    setShowDialog(true);
  };

  const resetForm = () => {
    setEditingVehicle(null);
    setForm({
      marka: '',
      modello: '',
      targa: '',
      anno: '',
      colore: '',
      conducente_id: '',
      attivo: true
    });
  };

  const filteredVehicles = vehicles.filter(v => 
    v.marka.toLowerCase().includes(searchTerm.toLowerCase()) ||
    v.modello.toLowerCase().includes(searchTerm.toLowerCase()) ||
    v.targa.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getExpiryStatus = (vehicle) => {
    const today = new Date();
    const warnings = [];
    
    // Check Sigurim
    if (vehicle.sigurim?.data_scadenza) {
      const expiry = new Date(vehicle.sigurim.data_scadenza);
      const days = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
      if (days <= 0) {
        warnings.push({ type: 'sigurim', severity: 'critical', days });
      } else if (days <= 30) {
        warnings.push({ type: 'sigurim', severity: days <= 7 ? 'high' : 'warning', days });
      }
    }
    
    // Check Kolaudim
    if (vehicle.kolaudim?.data_scadenza) {
      const expiry = new Date(vehicle.kolaudim.data_scadenza);
      const days = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
      if (days <= 0) {
        warnings.push({ type: 'kolaudim', severity: 'critical', days });
      } else if (days <= 30) {
        warnings.push({ type: 'kolaudim', severity: days <= 7 ? 'high' : 'warning', days });
      }
    }
    
    // Check Tagliando km
    if (vehicle.tagliando?.km_attuali && vehicle.tagliando?.prossimo_km) {
      const remaining = vehicle.tagliando.prossimo_km - vehicle.tagliando.km_attuali;
      if (remaining <= 0) {
        warnings.push({ type: 'tagliando', severity: 'critical', km: remaining });
      } else if (remaining <= 1000) {
        warnings.push({ type: 'tagliando', severity: 'warning', km: remaining });
      }
    }
    
    return warnings;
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
            Automjetet
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            {vehicles.length} automjete në total
          </p>
        </div>
        
        <Dialog open={showDialog} onOpenChange={(open) => { setShowDialog(open); if (!open) resetForm(); }}>
          <DialogTrigger asChild>
            <Button className="bg-brand-blue hover:bg-brand-blue/90">
              <Plus className="w-4 h-4 mr-2" />
              Shto Automjet
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="font-barlow uppercase">
                {editingVehicle ? 'Ndrysho Automjetin' : 'Shto Automjet të Ri'}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4 pt-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Marka *</Label>
                  <Input
                    value={form.marka}
                    onChange={(e) => setForm(prev => ({ ...prev, marka: e.target.value }))}
                    placeholder="Mercedes"
                    required
                  />
                </div>
                <div>
                  <Label>Modeli *</Label>
                  <Input
                    value={form.modello}
                    onChange={(e) => setForm(prev => ({ ...prev, modello: e.target.value }))}
                    placeholder="Sprinter"
                    required
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Targa *</Label>
                  <Input
                    value={form.targa}
                    onChange={(e) => setForm(prev => ({ ...prev, targa: e.target.value.toUpperCase() }))}
                    placeholder="AA 123 BB"
                    required
                  />
                </div>
                <div>
                  <Label>Viti</Label>
                  <Input
                    type="number"
                    value={form.anno}
                    onChange={(e) => setForm(prev => ({ ...prev, anno: e.target.value }))}
                    placeholder="2020"
                    min="1990"
                    max="2030"
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Ngjyra</Label>
                  <Input
                    value={form.colore}
                    onChange={(e) => setForm(prev => ({ ...prev, colore: e.target.value }))}
                    placeholder="E bardhë"
                  />
                </div>
                <div>
                  <Label>Shoferi</Label>
                  <Select value={form.conducente_id || "none"} onValueChange={(v) => setForm(prev => ({ ...prev, conducente_id: v === "none" ? "" : v }))}>
                    <SelectTrigger>
                      <SelectValue placeholder="Zgjidh..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Pa caktuar</SelectItem>
                      {users.map((u) => (
                        <SelectItem key={u.id} value={u.id}>{u.full_name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="attivo"
                  checked={form.attivo}
                  onChange={(e) => setForm(prev => ({ ...prev, attivo: e.target.checked }))}
                  className="rounded"
                />
                <Label htmlFor="attivo">Aktiv</Label>
              </div>
              
              <div className="flex justify-end gap-2 pt-4">
                <Button type="button" variant="outline" onClick={() => { setShowDialog(false); resetForm(); }}>
                  Anulo
                </Button>
                <Button type="submit" className="bg-brand-blue hover:bg-brand-blue/90">
                  {editingVehicle ? 'Ruaj' : 'Shto'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
        <Input
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Kërko për markë, model ose targë..."
          className="pl-10"
        />
      </div>

      {/* Vehicle Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredVehicles.map((vehicle) => {
          const warnings = getExpiryStatus(vehicle);
          const hasWarnings = warnings.length > 0;
          const hasCritical = warnings.some(w => w.severity === 'critical');
          
          return (
            <Card 
              key={vehicle.id} 
              className={`cursor-pointer hover:shadow-lg transition-shadow ${
                hasCritical ? 'border-red-500 border-2' : hasWarnings ? 'border-amber-400 border' : ''
              }`}
              onClick={() => navigate(`/vehicles/${vehicle.id}`)}
              data-testid={`vehicle-card-${vehicle.targa}`}
            >
              <CardContent className="p-4">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    {/* Vehicle Photo */}
                    {vehicle.photo ? (
                      <div className="w-14 h-14 rounded-lg overflow-hidden">
                        <img src={vehicle.photo} alt={vehicle.targa} className="w-full h-full object-cover" />
                      </div>
                    ) : (
                      <div className={`w-14 h-14 rounded-lg flex items-center justify-center ${
                        vehicle.attivo ? 'bg-brand-blue/10' : 'bg-slate-200'
                      }`}>
                        <Truck className={`w-7 h-7 ${vehicle.attivo ? 'text-brand-blue' : 'text-slate-400'}`} />
                      </div>
                    )}
                    <div>
                      <h3 className="font-semibold text-slate-800 dark:text-white">
                        {vehicle.marka} {vehicle.modello}
                      </h3>
                      <p className="text-lg font-mono font-bold text-brand-blue">{vehicle.targa}</p>
                    </div>
                  </div>
                  
                  <Badge className={vehicle.attivo ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}>
                    {vehicle.attivo ? 'Aktiv' : 'Joaktiv'}
                  </Badge>
                </div>
                
                {/* Warnings */}
                {hasWarnings && (
                  <div className="mt-3 space-y-1">
                    {warnings.map((w, idx) => (
                      <div key={idx} className={`flex items-center gap-2 text-xs ${
                        w.severity === 'critical' ? 'text-red-600' : 
                        w.severity === 'high' ? 'text-orange-600' : 'text-amber-600'
                      }`}>
                        <AlertTriangle className="w-3 h-3" />
                        <span>
                          {w.type === 'sigurim' && 'Sigurimi'}
                          {w.type === 'kolaudim' && 'Kolaudimi'}
                          {w.type === 'tagliando' && 'Tagliandi'}
                          {' - '}
                          {w.days !== undefined && (
                            w.days <= 0 ? `i skaduar ${Math.abs(w.days)} ditë` : `${w.days} ditë`
                          )}
                          {w.km !== undefined && (
                            w.km <= 0 ? 'i vonuar!' : `${w.km} km`
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                
                {/* Info */}
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between text-sm text-slate-500">
                  <div className="flex items-center gap-1">
                    {vehicle.conducente_name && (
                      <>
                        <User className="w-3 h-3" />
                        <span>{vehicle.conducente_name}</span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <Euro className="w-3 h-3" />
                    <span>€{(vehicle.totale_costi || 0).toLocaleString()}</span>
                  </div>
                </div>
                
                {/* Actions */}
                <div className="mt-3 flex justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={(e) => { e.stopPropagation(); openEdit(vehicle); }}
                  >
                    <Edit className="w-4 h-4" />
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="text-red-500 hover:text-red-600"
                    onClick={(e) => { e.stopPropagation(); handleDelete(vehicle.id); }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {filteredVehicles.length === 0 && (
        <Card className="p-12 text-center">
          <Truck className="w-16 h-16 mx-auto text-slate-300 mb-4" />
          <p className="text-slate-500">
            {searchTerm ? 'Asnjë automjet nuk u gjet' : 'Asnjë automjet i regjistruar'}
          </p>
        </Card>
      )}
    </div>
  );
};

export default VehiclesPage;
