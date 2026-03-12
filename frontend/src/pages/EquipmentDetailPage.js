import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Textarea } from '../components/ui/textarea';
import { toast } from 'sonner';
import { 
  ArrowLeft, Edit, Trash2, Plus, Package, Wrench, Building2, MapPin,
  AlertTriangle, CheckCircle, Euro, Calendar, User, Clock, Save, History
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

const EquipmentDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [equipment, setEquipment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cantieri, setCantieri] = useState([]);
  const [users, setUsers] = useState([]);
  const [activeTab, setActiveTab] = useState('info');
  const [saving, setSaving] = useState(false);
  
  // Form state
  const [infoForm, setInfoForm] = useState({});
  
  // Dialog states
  const [showAssignDialog, setShowAssignDialog] = useState(false);
  const [showRiparazioneDialog, setShowRiparazioneDialog] = useState(false);
  
  // New item forms
  const [assignForm, setAssignForm] = useState({ cantiere_id: '', operatore_id: '', note: '' });
  const [riparazioneForm, setRiparazioneForm] = useState({ 
    data_entrata: '', descrizione: '', costo: '', valuta: 'EUR', fornitore: '', data_uscita: '', note: '' 
  });

  useEffect(() => {
    fetchEquipment();
    fetchCantieri();
    fetchUsers();
  }, [id]);

  const fetchEquipment = async () => {
    try {
      const res = await axios.get(`${API}/equipment/${id}`);
      setEquipment(res.data);
      setInfoForm({
        nome: res.data.nome,
        categoria: res.data.categoria || '',
        marca: res.data.marca || '',
        modello: res.data.modello || '',
        numero_serie: res.data.numero_serie || '',
        data_acquisto: res.data.data_acquisto || '',
        costo_acquisto: res.data.costo_acquisto || '',
        prossima_manutenzione: res.data.prossima_manutenzione || '',
        note: res.data.note || ''
      });
    } catch (err) {
      toast.error('Gabim në ngarkimin e pajisjes');
      navigate('/equipment');
    } finally {
      setLoading(false);
    }
  };

  const fetchCantieri = async () => {
    try {
      const res = await axios.get(`${API}/cantieri`);
      setCantieri(res.data.filter(c => c.status === 'In Corso'));
    } catch (err) {
      console.error('Error fetching cantieri:', err);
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

  const saveEquipment = async () => {
    setSaving(true);
    try {
      await axios.put(`${API}/equipment/${id}`, {
        ...infoForm,
        costo_acquisto: infoForm.costo_acquisto ? parseFloat(infoForm.costo_acquisto) : null
      });
      toast.success('Pajisja u ruajt');
      fetchEquipment();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Gabim në ruajtje');
    } finally {
      setSaving(false);
    }
  };

  // Assign Equipment
  const assignEquipment = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API}/equipment/${id}/assignments`, {
        cantiere_id: assignForm.cantiere_id || null,
        operatore_id: assignForm.operatore_id || null,
        note: assignForm.note
      });
      toast.success(assignForm.cantiere_id ? 'Pajisja u caktua në kantier' : 'Pajisja u kthye në magazinë');
      setShowAssignDialog(false);
      setAssignForm({ cantiere_id: '', operatore_id: '', note: '' });
      fetchEquipment();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Gabim');
    }
  };

  // Add Riparazione
  const addRiparazione = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API}/equipment/${id}/riparazioni`, {
        ...riparazioneForm,
        costo: riparazioneForm.costo ? parseFloat(riparazioneForm.costo) : 0,
        valuta: riparazioneForm.valuta || 'EUR'
      });
      toast.success('Riparimi u shtua');
      setShowRiparazioneDialog(false);
      setRiparazioneForm({ data_entrata: '', descrizione: '', costo: '', valuta: 'EUR', fornitore: '', data_uscita: '', note: '' });
      fetchEquipment();
    } catch (err) {
      toast.error('Gabim');
    }
  };

  // Delete riparazione
  const deleteRiparazione = async (ripId) => {
    if (!window.confirm('Fshi riparimin?')) return;
    try {
      await axios.delete(`${API}/equipment/${id}/riparazioni/${ripId}`);
      toast.success('U fshi');
      fetchEquipment();
    } catch (err) {
      toast.error('Gabim');
    }
  };

  // Return to warehouse
  const returnToWarehouse = async () => {
    try {
      await axios.post(`${API}/equipment/${id}/assignments`, {
        cantiere_id: null,
        operatore_id: null,
        note: 'Kthim në magazinë'
      });
      toast.success('Pajisja u kthye në magazinë');
      fetchEquipment();
    } catch (err) {
      toast.error('Gabim');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-blue"></div>
      </div>
    );
  }

  if (!equipment) return null;

  const statusInfo = EQUIPMENT_STATUS[equipment.status] || EQUIPMENT_STATUS.disponibile;
  const totalCosts = equipment.totale_costi || 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => navigate('/equipment')}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Kthehu
          </Button>
          <div>
            <h1 className="text-2xl font-barlow font-bold text-slate-800 dark:text-white">
              {equipment.nome}
            </h1>
            {equipment.marca && (
              <p className="text-slate-500">{equipment.marca} {equipment.modello}</p>
            )}
          </div>
          <Badge className={statusInfo.color}>
            {statusInfo.label}
          </Badge>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-sm text-slate-500">Kostot Totale</p>
            <p className="text-2xl font-bold text-brand-blue">€{totalCosts.toLocaleString()}</p>
          </div>
          <Button onClick={saveEquipment} disabled={saving} className="bg-brand-blue hover:bg-brand-blue/90">
            <Save className="w-4 h-4 mr-2" />
            {saving ? 'Duke ruajtur...' : 'Ruaj'}
          </Button>
        </div>
      </div>

      {/* Current Location Card */}
      <Card className="bg-gradient-to-r from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-800/20">
        <CardContent className="p-4">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-3">
              {equipment.cantiere_nome ? (
                <>
                  <Building2 className="w-6 h-6 text-blue-600" />
                  <div>
                    <p className="text-sm text-slate-500">Vendndodhja Aktuale</p>
                    <p className="font-semibold text-slate-800 dark:text-white">{equipment.cantiere_nome}</p>
                    {equipment.operatore_nome && (
                      <p className="text-sm text-slate-600 flex items-center gap-1">
                        <User className="w-3 h-3" /> {equipment.operatore_nome}
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <MapPin className="w-6 h-6 text-green-600" />
                  <div>
                    <p className="text-sm text-slate-500">Vendndodhja Aktuale</p>
                    <p className="font-semibold text-slate-800 dark:text-white">Magazinë</p>
                  </div>
                </>
              )}
            </div>
            
            <div className="flex gap-2">
              {equipment.cantiere_nome && (
                <Button variant="outline" size="sm" onClick={returnToWarehouse}>
                  <MapPin className="w-4 h-4 mr-2" />
                  Kthe në Magazinë
                </Button>
              )}
              <Dialog open={showAssignDialog} onOpenChange={setShowAssignDialog}>
                <DialogTrigger asChild>
                  <Button size="sm" className="bg-brand-blue hover:bg-brand-blue/90">
                    <Building2 className="w-4 h-4 mr-2" />
                    Cakto në Kantier
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Cakto Pajisjen në Kantier</DialogTitle>
                  </DialogHeader>
                  <form onSubmit={assignEquipment} className="space-y-4 pt-4">
                    <div>
                      <Label>Kantieri</Label>
                      <Select value={assignForm.cantiere_id || 'none'} onValueChange={(v) => setAssignForm(p => ({ ...p, cantiere_id: v === 'none' ? '' : v }))}>
                        <SelectTrigger><SelectValue placeholder="Zgjidh kantierin..." /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Magazinë (pa kantier)</SelectItem>
                          {cantieri.map(c => (
                            <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Operatori Përgjegjës</Label>
                      <Select value={assignForm.operatore_id || 'none'} onValueChange={(v) => setAssignForm(p => ({ ...p, operatore_id: v === 'none' ? '' : v }))}>
                        <SelectTrigger><SelectValue placeholder="Zgjidh..." /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Pa caktuar</SelectItem>
                          {users.map(u => (
                            <SelectItem key={u.id} value={u.id}>{u.full_name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Shënime</Label>
                      <Textarea 
                        value={assignForm.note} 
                        onChange={(e) => setAssignForm(p => ({ ...p, note: e.target.value }))}
                        placeholder="Shënime shtesë..."
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="outline" onClick={() => setShowAssignDialog(false)}>Anulo</Button>
                      <Button type="submit" className="bg-brand-blue">Cakto</Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="w-full flex overflow-x-auto">
          <TabsTrigger value="info" className="flex-1 min-w-[100px]">
            <Package className="w-4 h-4 mr-2" />
            <span className="hidden sm:inline">Të Dhënat</span>
          </TabsTrigger>
          <TabsTrigger value="storik" className="flex-1 min-w-[100px]">
            <History className="w-4 h-4 mr-2" />
            <span className="hidden sm:inline">Storiku</span>
            {equipment.assignments?.length > 0 && <Badge className="ml-1">{equipment.assignments.length}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="riparazioni" className="flex-1 min-w-[100px]">
            <Wrench className="w-4 h-4 mr-2" />
            <span className="hidden sm:inline">Riparimet</span>
            {equipment.riparazioni?.length > 0 && <Badge className="ml-1">{equipment.riparazioni.length}</Badge>}
          </TabsTrigger>
        </TabsList>

        {/* Tab: Info */}
        <TabsContent value="info">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Package className="w-5 h-5" />
                Të Dhënat e Përgjithshme
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <Label>Emri i Pajisjes *</Label>
                  <Input 
                    value={infoForm.nome} 
                    onChange={(e) => setInfoForm(p => ({...p, nome: e.target.value}))} 
                    data-testid="eq-name-input"
                  />
                </div>
                <div>
                  <Label>Kategoria</Label>
                  <Select value={infoForm.categoria || 'none'} onValueChange={(v) => setInfoForm(p => ({...p, categoria: v === 'none' ? '' : v}))}>
                    <SelectTrigger><SelectValue placeholder="Zgjidh..." /></SelectTrigger>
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
                  <Input value={infoForm.marca} onChange={(e) => setInfoForm(p => ({...p, marca: e.target.value}))} />
                </div>
                <div>
                  <Label>Modeli</Label>
                  <Input value={infoForm.modello} onChange={(e) => setInfoForm(p => ({...p, modello: e.target.value}))} />
                </div>
                <div>
                  <Label>Nr. Serik</Label>
                  <Input value={infoForm.numero_serie} onChange={(e) => setInfoForm(p => ({...p, numero_serie: e.target.value}))} />
                </div>
                <div>
                  <Label>Data e Blerjes</Label>
                  <Input type="date" value={infoForm.data_acquisto} onChange={(e) => setInfoForm(p => ({...p, data_acquisto: e.target.value}))} />
                </div>
                <div>
                  <Label>Çmimi i Blerjes (€)</Label>
                  <Input type="number" step="0.01" value={infoForm.costo_acquisto} onChange={(e) => setInfoForm(p => ({...p, costo_acquisto: e.target.value}))} />
                </div>
                <div>
                  <Label>Mirëmbajtja e Ardhshme</Label>
                  <Input type="date" value={infoForm.prossima_manutenzione} onChange={(e) => setInfoForm(p => ({...p, prossima_manutenzione: e.target.value}))} />
                </div>
              </div>
              <div>
                <Label>Shënime</Label>
                <Textarea value={infoForm.note} onChange={(e) => setInfoForm(p => ({...p, note: e.target.value}))} rows={3} />
              </div>
              
              {/* Maintenance Status */}
              {infoForm.prossima_manutenzione && (
                <MaintenanceAlert date={infoForm.prossima_manutenzione} />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab: History (Storik) */}
        <TabsContent value="storik">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="w-5 h-5" />
                Storiku i Caktimeve
              </CardTitle>
            </CardHeader>
            <CardContent>
              {equipment.assignments?.length > 0 ? (
                <div className="space-y-3">
                  {equipment.assignments.map((a, idx) => (
                    <div key={a.id || idx} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                      <div>
                        <div className="flex items-center gap-2">
                          {a.cantiere_nome ? (
                            <Building2 className="w-4 h-4 text-blue-500" />
                          ) : (
                            <MapPin className="w-4 h-4 text-green-500" />
                          )}
                          <p className="font-medium">
                            {a.cantiere_nome || 'Magazinë'}
                          </p>
                        </div>
                        <p className="text-sm text-slate-500 flex items-center gap-2 mt-1">
                          <Calendar className="w-3 h-3" />
                          {a.data_assegnazione}
                          {a.data_restituzione && ` → ${a.data_restituzione}`}
                          {a.operatore_nome && (
                            <span className="flex items-center gap-1">
                              <User className="w-3 h-3" /> {a.operatore_nome}
                            </span>
                          )}
                        </p>
                        {a.note && <p className="text-sm text-slate-600 mt-1">{a.note}</p>}
                      </div>
                      <Badge className={a.data_restituzione ? 'bg-slate-100 text-slate-500' : 'bg-green-100 text-green-700'}>
                        {a.data_restituzione ? 'Përfunduar' : 'Aktiv'}
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-center text-slate-500 py-8">Asnjë caktim i regjistruar</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab: Riparazioni */}
        <TabsContent value="riparazioni">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Wrench className="w-5 h-5" />
                Riparimet
              </CardTitle>
              <Dialog open={showRiparazioneDialog} onOpenChange={setShowRiparazioneDialog}>
                <DialogTrigger asChild>
                  <Button size="sm" className="bg-brand-blue hover:bg-brand-blue/90">
                    <Plus className="w-4 h-4 mr-2" />
                    Shto Riparim
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Shto Riparim</DialogTitle></DialogHeader>
                  <form onSubmit={addRiparazione} className="space-y-4 pt-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>Data Hyrje *</Label>
                        <Input type="date" value={riparazioneForm.data_entrata} onChange={(e) => setRiparazioneForm(p => ({...p, data_entrata: e.target.value}))} required />
                      </div>
                      <div>
                        <Label>Data Dalje</Label>
                        <Input type="date" value={riparazioneForm.data_uscita} onChange={(e) => setRiparazioneForm(p => ({...p, data_uscita: e.target.value}))} />
                      </div>
                    </div>
                    <div>
                      <Label>Përshkrimi *</Label>
                      <Textarea value={riparazioneForm.descrizione} onChange={(e) => setRiparazioneForm(p => ({...p, descrizione: e.target.value}))} required />
                    </div>
                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <Label>Kosto</Label>
                        <Input type="number" step="0.01" value={riparazioneForm.costo} onChange={(e) => setRiparazioneForm(p => ({...p, costo: e.target.value}))} />
                      </div>
                      <div>
                        <Label>Valuta</Label>
                        <Select value={riparazioneForm.valuta || 'EUR'} onValueChange={(v) => setRiparazioneForm(p => ({...p, valuta: v}))}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="EUR">EUR</SelectItem>
                            <SelectItem value="LEK">LEK</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>Furnitori/Ofiçina</Label>
                        <Input value={riparazioneForm.fornitore} onChange={(e) => setRiparazioneForm(p => ({...p, fornitore: e.target.value}))} />
                      </div>
                    </div>
                    <div>
                      <Label>Shënime</Label>
                      <Textarea value={riparazioneForm.note} onChange={(e) => setRiparazioneForm(p => ({...p, note: e.target.value}))} rows={2} />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="outline" onClick={() => setShowRiparazioneDialog(false)}>Anulo</Button>
                      <Button type="submit">Shto</Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent>
              {equipment.riparazioni?.length > 0 ? (
                <div className="space-y-3">
                  {equipment.riparazioni.map((r) => (
                    <div key={r.id} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                      <div>
                        <p className="font-medium">{r.descrizione}</p>
                        <p className="text-sm text-slate-500">
                          {r.data_entrata}
                          {r.data_uscita && ` → ${r.data_uscita}`}
                          {r.fornitore && ` • ${r.fornitore}`}
                        </p>
                        {r.note && <p className="text-sm text-slate-600">{r.note}</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        {r.costo > 0 && (
                          <span className="font-bold text-brand-blue">€{r.costo.toLocaleString()}</span>
                        )}
                        <Badge className={r.data_uscita ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}>
                          {r.data_uscita ? 'Përfunduar' : 'Në Proces'}
                        </Badge>
                        <Button variant="ghost" size="sm" className="text-red-500" onClick={() => deleteRiparazione(r.id)}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  <div className="pt-3 border-t text-right">
                    <p className="text-sm text-slate-500">
                      Totali: <span className="font-bold text-lg">€{equipment.riparazioni.reduce((s, r) => s + (r.costo || 0), 0).toLocaleString()}</span>
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-center text-slate-500 py-8">Asnjë riparim i regjistruar</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

// Maintenance Alert Component
const MaintenanceAlert = ({ date }) => {
  const today = new Date();
  const maint = new Date(date);
  const days = Math.ceil((maint - today) / (1000 * 60 * 60 * 24));
  
  let status, color, icon;
  if (days < 0) {
    status = `MIRËMBAJTJE E VONUAR ${Math.abs(days)} ditë!`;
    color = 'bg-red-100 border-red-300 text-red-700';
    icon = <AlertTriangle className="w-5 h-5" />;
  } else if (days === 0) {
    status = 'MIRËMBAJTJA SOT!';
    color = 'bg-red-100 border-red-300 text-red-700';
    icon = <AlertTriangle className="w-5 h-5" />;
  } else if (days <= 7) {
    status = `Mirëmbajtja për ${days} ditë`;
    color = 'bg-orange-100 border-orange-300 text-orange-700';
    icon = <AlertTriangle className="w-5 h-5" />;
  } else if (days <= 30) {
    status = `Mirëmbajtja për ${days} ditë`;
    color = 'bg-amber-100 border-amber-300 text-amber-700';
    icon = <Clock className="w-5 h-5" />;
  } else {
    status = `Mirëmbajtja e ardhshme më ${date}`;
    color = 'bg-green-100 border-green-300 text-green-700';
    icon = <CheckCircle className="w-5 h-5" />;
  }
  
  return (
    <div className={`p-4 rounded-lg border ${color} flex items-center gap-3`}>
      {icon}
      <div>
        <p className="font-medium">Mirëmbajtja e Planifikuar</p>
        <p className="text-sm">{status}</p>
      </div>
    </div>
  );
};

export default EquipmentDetailPage;
