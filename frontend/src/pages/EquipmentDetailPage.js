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
  ArrowLeft, Trash2, Plus, Package, Wrench, Building2, MapPin,
  Euro, Calendar, User, Save, History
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
    data_inizio: '', descrizione: '', costo: '', valuta: 'EUR', fornitore: '', data_fine: '', note: ''  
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
        tipo: res.data.tipo || '',
        marca: res.data.marca || '',
        modello: res.data.modello || '',
        numero_seriale: res.data.numero_seriale || '',
        anno_acquisto: res.data.anno_acquisto || '',
        valore_acquisto: res.data.valore_acquisto || '',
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
        nome: infoForm.nome,
        tipo: infoForm.tipo,
        marca: infoForm.marca || null,
        modello: infoForm.modello || null,
        numero_seriale: infoForm.numero_seriale || null,
        anno_acquisto: infoForm.anno_acquisto ? parseInt(infoForm.anno_acquisto) : null,
        valore_acquisto: infoForm.valore_acquisto ? parseFloat(infoForm.valore_acquisto) : null,
        note: infoForm.note || null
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
        data_inizio: riparazioneForm.data_inizio,
        descrizione: riparazioneForm.descrizione,
        costo: riparazioneForm.costo ? parseFloat(riparazioneForm.costo) : 0,
        valuta: riparazioneForm.valuta || 'EUR',
        fornitore: riparazioneForm.fornitore || null,
        data_fine: riparazioneForm.data_fine || null,
        note: riparazioneForm.note || null
      });
      toast.success('Riparimi u shtua');
      setShowRiparazioneDialog(false);
      setRiparazioneForm({ data_inizio: '', descrizione: '', costo: '', valuta: 'EUR', fornitore: '', data_fine: '', note: '' });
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
                    value={infoForm.nome || ''} 
                    onChange={(e) => setInfoForm(p => ({...p, nome: e.target.value}))} 
                    data-testid="eq-name-input"
                  />
                </div>
                <div>
                  <Label>Lloji *</Label>
                  <Select value={infoForm.tipo || 'none'} onValueChange={(v) => setInfoForm(p => ({...p, tipo: v === 'none' ? '' : v}))}>
                    <SelectTrigger><SelectValue placeholder="Zgjidh..." /></SelectTrigger>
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
                  <Input value={infoForm.marca || ''} onChange={(e) => setInfoForm(p => ({...p, marca: e.target.value}))} />
                </div>
                <div>
                  <Label>Modeli</Label>
                  <Input value={infoForm.modello || ''} onChange={(e) => setInfoForm(p => ({...p, modello: e.target.value}))} />
                </div>
                <div>
                  <Label>Nr. Serik</Label>
                  <Input value={infoForm.numero_seriale || ''} onChange={(e) => setInfoForm(p => ({...p, numero_seriale: e.target.value}))} />
                </div>
                <div>
                  <Label>Viti i Blerjes</Label>
                  <Input type="number" min="1990" max="2030" value={infoForm.anno_acquisto || ''} onChange={(e) => setInfoForm(p => ({...p, anno_acquisto: e.target.value}))} />
                </div>
                <div>
                  <Label>Vlera e Blerjes (€)</Label>
                  <Input type="number" step="0.01" value={infoForm.valore_acquisto || ''} onChange={(e) => setInfoForm(p => ({...p, valore_acquisto: e.target.value}))} />
                </div>
              </div>
              <div>
                <Label>Shënime</Label>
                <Textarea value={infoForm.note || ''} onChange={(e) => setInfoForm(p => ({...p, note: e.target.value}))} rows={3} />
              </div>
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
                        <Label>Data Fillimit *</Label>
                        <Input type="date" value={riparazioneForm.data_inizio} onChange={(e) => setRiparazioneForm(p => ({...p, data_inizio: e.target.value}))} required />
                      </div>
                      <div>
                        <Label>Data Mbarimit</Label>
                        <Input type="date" value={riparazioneForm.data_fine} onChange={(e) => setRiparazioneForm(p => ({...p, data_fine: e.target.value}))} />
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
                          {r.data_inizio}
                          {r.data_fine && ` → ${r.data_fine}`}
                          {r.fornitore && ` • ${r.fornitore}`}
                        </p>
                        {r.note && <p className="text-sm text-slate-600">{r.note}</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        {r.costo > 0 && (
                          <span className="font-bold text-brand-blue">€{r.costo.toLocaleString()}</span>
                        )}
                        <Badge className={r.data_fine ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}>
                          {r.data_fine ? 'Përfunduar' : 'Në Proces'}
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

export default EquipmentDetailPage;
