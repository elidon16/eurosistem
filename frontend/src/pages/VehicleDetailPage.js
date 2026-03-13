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
  ArrowLeft, Car, Truck, Edit, Trash2, User, Calendar, Plus,
  AlertTriangle, CheckCircle, Euro, Wrench, Shield, FileText,
  Fuel, Receipt, Clock, TrendingUp, Save, Camera, Image
} from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';
import { PhotoUploader, DocumentUploader, PhotoGallery, DocumentList, uploadToCloudinary, registerUpload } from '../components/CloudinaryUpload';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const VehicleDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const [vehicle, setVehicle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState([]);
  const [activeTab, setActiveTab] = useState('info');
  const [saving, setSaving] = useState(false);
  
  // Forms
  const [infoForm, setInfoForm] = useState({});
  const [tagliandoForm, setTagliandoForm] = useState({});
  const [sigurimForm, setSigurimForm] = useState({});
  const [kolaudimForm, setKolaudimForm] = useState({});
  
  // Dialog states
  const [showGjobaDialog, setShowGjobaDialog] = useState(false);
  const [showRiparazioneDialog, setShowRiparazioneDialog] = useState(false);
  const [showRifornimentoDialog, setShowRifornimentoDialog] = useState(false);
  
  // New item forms
  const [gjobaForm, setGjobaForm] = useState({ data: '', importo: '', valuta: 'EUR', conducente_id: '', descrizione: '', pagato: false });
  const [riparazioneForm, setRiparazioneForm] = useState({ data: '', descrizione: '', costo: '', valuta: 'EUR', officina: '', km_al_momento: '' });
  const [rifornimentoForm, setRifornimentoForm] = useState({ data: '', litri: '', costo: '', valuta: 'EUR', km_al_momento: '', tipo_carburante: 'Nafta', stazione: '', cantiere_id: '' });
  
  // Cantieri for fuel assignment
  const [cantieri, setCantieri] = useState([]);

  useEffect(() => {
    fetchVehicle();
    fetchUsers();
    fetchCantieri();
  }, [id]);

  const fetchVehicle = async () => {
    try {
      const res = await axios.get(`${API}/vehicles/${id}`);
      setVehicle(res.data);
      
      // Initialize forms
      setInfoForm({
        marka: res.data.marka,
        modello: res.data.modello,
        targa: res.data.targa,
        anno: res.data.anno,
        colore: res.data.colore,
        conducente_id: res.data.conducente_id,
        attivo: res.data.attivo,
        note: res.data.note
      });
      setTagliandoForm(res.data.tagliando || { ultima_data: '', km_attuali: '', ogni_km: 10000, costo: '', valuta: 'EUR', note: '' });
      setSigurimForm(res.data.sigurim || { data_inizio: '', data_scadenza: '', costo: '', valuta: 'EUR', compagnia: '', numero_polizza: '', note: '' });
      setKolaudimForm(res.data.kolaudim || { data_kolaudimi: '', data_scadenza: '', costo: '', valuta: 'EUR', centro_kolaudimi: '', note: '' });
    } catch (err) {
      toast.error('Gabim në ngarkimin e automjetit');
      navigate('/vehicles');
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

  const fetchCantieri = async () => {
    try {
      const res = await axios.get(`${API}/cantieri`);
      setCantieri(res.data); // Show ALL cantieri
    } catch (err) {
      console.error('Error fetching cantieri:', err);
    }
  };

  const saveVehicle = async () => {
    setSaving(true);
    try {
      await axios.put(`${API}/vehicles/${id}`, {
        ...infoForm,
        anno: infoForm.anno ? parseInt(infoForm.anno) : null,
        conducente_id: infoForm.conducente_id || null,
        tagliando: {
          ...tagliandoForm,
          km_attuali: tagliandoForm.km_attuali ? parseInt(tagliandoForm.km_attuali) : null,
          ogni_km: tagliandoForm.ogni_km ? parseInt(tagliandoForm.ogni_km) : 10000,
          costo: tagliandoForm.costo ? parseFloat(tagliandoForm.costo) : null
        },
        sigurim: {
          ...sigurimForm,
          costo: sigurimForm.costo ? parseFloat(sigurimForm.costo) : null
        },
        kolaudim: {
          ...kolaudimForm,
          costo: kolaudimForm.costo ? parseFloat(kolaudimForm.costo) : null
        }
      });
      toast.success('Automjeti u ruajt');
      fetchVehicle();
    } catch (err) {
      toast.error(err.response?.data?.detail);
    } finally {
      setSaving(false);
    }
  };

  // Add Gjoba
  const addGjoba = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API}/vehicles/${id}/gjobat`, {
        ...gjobaForm,
        importo: parseFloat(gjobaForm.importo),
        valuta: gjobaForm.valuta,
        conducente_id: gjobaForm.conducente_id || null
      });
      toast.success('Gjoba u shtua');
      setShowGjobaDialog(false);
      setGjobaForm({ data: '', importo: '', valuta: 'EUR', conducente_id: '', descrizione: '', pagato: false });
      fetchVehicle();
    } catch (err) {
      toast.error('Gabim');
    }
  };

  // Add Riparazione
  const addRiparazione = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API}/vehicles/${id}/riparazioni`, {
        ...riparazioneForm,
        costo: parseFloat(riparazioneForm.costo),
        valuta: riparazioneForm.valuta,
        km_al_momento: riparazioneForm.km_al_momento ? parseInt(riparazioneForm.km_al_momento) : null
      });
      toast.success('Riparimi u shtua');
      setShowRiparazioneDialog(false);
      setRiparazioneForm({ data: '', descrizione: '', costo: '', valuta: 'EUR', officina: '', km_al_momento: '' });
      fetchVehicle();
    } catch (err) {
      toast.error('Gabim');
    }
  };

  // Add Rifornimento
  const addRifornimento = async (e) => {
    e.preventDefault();
    
    if (!rifornimentoForm.cantiere_id) {
      toast.error('Zgjidh një kantier');
      return;
    }
    
    try {
      await axios.post(`${API}/vehicles/${id}/rifornimenti`, {
        ...rifornimentoForm,
        litri: parseFloat(rifornimentoForm.litri),
        costo: parseFloat(rifornimentoForm.costo),
        valuta: rifornimentoForm.valuta,
        km_al_momento: rifornimentoForm.km_al_momento ? parseInt(rifornimentoForm.km_al_momento) : null,
        cantiere_id: rifornimentoForm.cantiere_id
      });
      toast.success('Rifornimenti u shtua');
      setShowRifornimentoDialog(false);
      setRifornimentoForm({ data: '', litri: '', costo: '', valuta: 'EUR', km_al_momento: '', tipo_carburante: 'Nafta', stazione: '', cantiere_id: '' });
      fetchVehicle();
    } catch (err) {
      toast.error('Gabim');
    }
  };

  // Delete handlers
  const deleteGjoba = async (gjobaId) => {
    if (!window.confirm('Fshi gjobën?')) return;
    try {
      await axios.delete(`${API}/vehicles/${id}/gjobat/${gjobaId}`);
      toast.success('U fshi');
      fetchVehicle();
    } catch (err) {
      toast.error('Gabim');
    }
  };

  const deleteRiparazione = async (ripId) => {
    if (!window.confirm('Fshi riparimin?')) return;
    try {
      await axios.delete(`${API}/vehicles/${id}/riparazioni/${ripId}`);
      toast.success('U fshi');
      fetchVehicle();
    } catch (err) {
      toast.error('Gabim');
    }
  };

  const deleteRifornimento = async (rifId) => {
    if (!window.confirm('Fshi rifornimentin?')) return;
    try {
      await axios.delete(`${API}/vehicles/${id}/rifornimenti/${rifId}`);
      toast.success('U fshi');
      fetchVehicle();
    } catch (err) {
      toast.error('Gabim');
    }
  };

  // Fuel consumption chart data
  const getFuelChartData = () => {
    if (!vehicle?.rifornimenti || vehicle.rifornimenti.length < 2) return [];
    
    const sorted = [...vehicle.rifornimenti].sort((a, b) => new Date(a.data) - new Date(b.data));
    return sorted.map((r, idx) => {
      let consumo = 0;
      if (idx > 0) {
        const kmDiff = r.km_al_momento - sorted[idx-1].km_al_momento;
        consumo = kmDiff > 0 ? (kmDiff / sorted[idx-1].litri).toFixed(1) : 0;
      }
      return {
        data: new Date(r.data).toLocaleDateString('sq-AL', { day: '2-digit', month: 'short' }),
        litri: r.litri,
        costo: r.costo,
        km_litro: parseFloat(consumo)
      };
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-blue"></div>
      </div>
    );
  }

  if (!vehicle) return null;

  const totalCosts = vehicle.totale_costi || 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => navigate('/vehicles')}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Kthehu
          </Button>
          
          {/* Vehicle Photo */}
          <div className="relative group">
            <input
              type="file"
              id="vehicle-photo-upload"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files[0];
                if (!file) return;
                try {
                  toast.loading('Duke ngarkuar foton...');
                  const result = await uploadToCloudinary(file, `veicoli/${id}`, 'image');
                  if (result.secure_url) {
                    await registerUpload(result, 'vehicle', id, 'vehicle_photo', 'Foto e makinës');
                    setVehicle(prev => ({ ...prev, photo: result.secure_url }));
                    toast.dismiss();
                    toast.success('Foto u ngarkua me sukses');
                  }
                } catch (err) {
                  toast.dismiss();
                  toast.error('Gabim gjatë ngarkimit');
                }
              }}
            />
            <label htmlFor="vehicle-photo-upload" className="cursor-pointer">
              {vehicle.photo ? (
                <div className="w-20 h-20 rounded-lg overflow-hidden">
                  <img src={vehicle.photo} alt={vehicle.targa} className="w-full h-full object-cover" />
                </div>
              ) : (
                <div className="w-20 h-20 rounded-lg bg-brand-blue/10 flex items-center justify-center">
                  <Truck className="w-10 h-10 text-brand-blue" />
                </div>
              )}
              <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center">
                <Camera className="w-6 h-6 text-white" />
              </div>
            </label>
          </div>
          
          <div>
            <h1 className="text-2xl font-barlow font-bold text-slate-800 dark:text-white">
              {vehicle.marka} {vehicle.modello}
            </h1>
            <p className="text-lg font-mono font-bold text-brand-blue">{vehicle.targa}</p>
          </div>
          <Badge className={vehicle.attivo ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}>
            {vehicle.attivo ? 'Aktiv' : 'Joaktiv'}
          </Badge>
        </div>
        
        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-sm text-slate-500">Kostot Totale</p>
            <p className="text-2xl font-bold text-brand-blue">€{totalCosts.toLocaleString()}</p>
          </div>
          <Button onClick={saveVehicle} disabled={saving} className="bg-brand-blue hover:bg-brand-blue/90">
            <Save className="w-4 h-4 mr-2" />
            {saving ? 'Duke ruajtur...' : 'Ruaj'}
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="w-full flex overflow-x-auto">
          <TabsTrigger value="info" className="flex-1 min-w-[100px]">
            <FileText className="w-4 h-4 mr-2" />
            <span className="hidden sm:inline">Të Dhënat</span>
          </TabsTrigger>
          <TabsTrigger value="tagliando" className="flex-1 min-w-[100px]">
            <Wrench className="w-4 h-4 mr-2" />
            <span className="hidden sm:inline">Tagliandi</span>
          </TabsTrigger>
          <TabsTrigger value="sigurim" className="flex-1 min-w-[100px]">
            <Shield className="w-4 h-4 mr-2" />
            <span className="hidden sm:inline">Sigurimi</span>
          </TabsTrigger>
          <TabsTrigger value="kolaudim" className="flex-1 min-w-[100px]">
            <CheckCircle className="w-4 h-4 mr-2" />
            <span className="hidden sm:inline">Kolaudimi</span>
          </TabsTrigger>
          <TabsTrigger value="gjobat" className="flex-1 min-w-[100px]">
            <AlertTriangle className="w-4 h-4 mr-2" />
            <span className="hidden sm:inline">Gjobat</span>
            {vehicle.gjobat?.length > 0 && <Badge className="ml-1">{vehicle.gjobat.length}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="riparazioni" className="flex-1 min-w-[100px]">
            <Wrench className="w-4 h-4 mr-2" />
            <span className="hidden sm:inline">Riparimet</span>
          </TabsTrigger>
          <TabsTrigger value="karburanti" className="flex-1 min-w-[100px]">
            <Fuel className="w-4 h-4 mr-2" />
            <span className="hidden sm:inline">Karburanti</span>
          </TabsTrigger>
          <TabsTrigger value="dokumentet" className="flex-1 min-w-[100px]">
            <Image className="w-4 h-4 mr-2" />
            <span className="hidden sm:inline">Foto/Dok</span>
          </TabsTrigger>
        </TabsList>

        {/* Tab: Info */}
        <TabsContent value="info">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="w-5 h-5" />
                Të Dhënat e Përgjithshme
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <Label>Marka</Label>
                  <Input value={infoForm.marka} onChange={(e) => setInfoForm(p => ({...p, marka: e.target.value}))} />
                </div>
                <div>
                  <Label>Modeli</Label>
                  <Input value={infoForm.modello} onChange={(e) => setInfoForm(p => ({...p, modello: e.target.value}))} />
                </div>
                <div>
                  <Label>Targa</Label>
                  <Input value={infoForm.targa} onChange={(e) => setInfoForm(p => ({...p, targa: e.target.value.toUpperCase()}))} />
                </div>
                <div>
                  <Label>Viti</Label>
                  <Input type="number" value={infoForm.anno} onChange={(e) => setInfoForm(p => ({...p, anno: e.target.value}))} />
                </div>
                <div>
                  <Label>Ngjyra</Label>
                  <Input value={infoForm.colore} onChange={(e) => setInfoForm(p => ({...p, colore: e.target.value}))} />
                </div>
                <div>
                  <Label>Shoferi i Caktuar</Label>
                  <Select value={infoForm.conducente_id} onValueChange={(v) => setInfoForm(p => ({...p, conducente_id: v === 'none' ? '' : v}))}>
                    <SelectTrigger><SelectValue placeholder="Zgjidh..." /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Pa caktuar</SelectItem>
                      {users.map((u) => <SelectItem key={u.id} value={u.id}>{u.full_name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label>Shënime</Label>
                <Textarea value={infoForm.note} onChange={(e) => setInfoForm(p => ({...p, note: e.target.value}))} rows={3} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab: Tagliando */}
        <TabsContent value="tagliando">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wrench className="w-5 h-5" />
                Tagliandi (Mirëmbajtja)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <Label>Data e Tagliandës së Fundit</Label>
                  <Input type="date" value={tagliandoForm.ultima_data} onChange={(e) => setTagliandoForm(p => ({...p, ultima_data: e.target.value}))} />
                </div>
                <div>
                  <Label>Km Aktuale</Label>
                  <Input type="number" value={tagliandoForm.km_attuali} onChange={(e) => setTagliandoForm(p => ({...p, km_attuali: e.target.value}))} />
                </div>
                <div>
                  <Label>Çdo sa Km</Label>
                  <Input type="number" value={tagliandoForm.ogni_km || 10000} onChange={(e) => setTagliandoForm(p => ({...p, ogni_km: e.target.value}))} />
                </div>
                <div>
                  <Label>Tagliandi i Ardhshëm (Km)</Label>
                  <Input 
                    type="number" 
                    value={(parseInt(tagliandoForm.km_attuali || 0) + parseInt(tagliandoForm.ogni_km || 10000))} 
                    disabled 
                    className="bg-slate-100"
                  />
                </div>
                <div>
                  <Label>Kosto</Label>
                  <Input type="number" step="0.01" value={tagliandoForm.costo} onChange={(e) => setTagliandoForm(p => ({...p, costo: e.target.value}))} />
                </div>
                <div>
                  <Label>Valuta</Label>
                  <Select value={tagliandoForm.valuta} onValueChange={(v) => setTagliandoForm(p => ({...p, valuta: v}))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="EUR">EUR</SelectItem>
                      <SelectItem value="LEK">LEK</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label>Shënime</Label>
                <Textarea value={tagliandoForm.note} onChange={(e) => setTagliandoForm(p => ({...p, note: e.target.value}))} rows={2} />
              </div>
              
              {/* Alert Preview */}
              {tagliandoForm.km_attuali && tagliandoForm.ogni_km && (
                <div className={`p-4 rounded-lg ${
                  (parseInt(tagliandoForm.km_attuali) + parseInt(tagliandoForm.ogni_km)) - parseInt(tagliandoForm.km_attuali) <= 1000 
                    ? 'bg-amber-50 border border-amber-200' 
                    : 'bg-green-50 border border-green-200'
                }`}>
                  <p className="text-sm">
                    <span className="font-medium">Statusi:</span> {' '}
                    {parseInt(tagliandoForm.ogni_km) <= 1000 
                      ? `⚠️ Nevojitet tagliand brenda ${parseInt(tagliandoForm.ogni_km)} km`
                      : `✅ ${parseInt(tagliandoForm.ogni_km)} km deri në tagliandën e ardhshme`
                    }
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab: Sigurim */}
        <TabsContent value="sigurim">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="w-5 h-5" />
                Sigurimi (Polica)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <Label>Kompania e Sigurimit</Label>
                  <Input value={sigurimForm.compagnia} onChange={(e) => setSigurimForm(p => ({...p, compagnia: e.target.value}))} placeholder="Sigal, Eurosig..." />
                </div>
                <div>
                  <Label>Nr. Policës</Label>
                  <Input value={sigurimForm.numero_polizza} onChange={(e) => setSigurimForm(p => ({...p, numero_polizza: e.target.value}))} />
                </div>
                <div>
                  <Label>Data e Fillimit</Label>
                  <Input type="date" value={sigurimForm.data_inizio} onChange={(e) => setSigurimForm(p => ({...p, data_inizio: e.target.value}))} />
                </div>
                <div>
                  <Label>Data e Skadencës</Label>
                  <Input type="date" value={sigurimForm.data_scadenza} onChange={(e) => setSigurimForm(p => ({...p, data_scadenza: e.target.value}))} />
                </div>
                <div>
                  <Label>Kosto</Label>
                  <Input type="number" step="0.01" value={sigurimForm.costo} onChange={(e) => setSigurimForm(p => ({...p, costo: e.target.value}))} />
                </div>
                <div>
                  <Label>Valuta</Label>
                  <Select value={sigurimForm.valuta} onValueChange={(v) => setSigurimForm(p => ({...p, valuta: v}))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="EUR">EUR</SelectItem>
                      <SelectItem value="LEK">LEK</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label>Shënime</Label>
                <Textarea value={sigurimForm.note} onChange={(e) => setSigurimForm(p => ({...p, note: e.target.value}))} rows={2} />
              </div>
              
              {/* Expiry Status */}
              {sigurimForm.data_scadenza && (
                <ExpiryAlert date={sigurimForm.data_scadenza} label="Sigurimi" />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab: Kolaudim */}
        <TabsContent value="kolaudim">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CheckCircle className="w-5 h-5" />
                Kolaudimi (Kontrolli Teknik)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <Label>Qendra e Kolaudimit</Label>
                  <Input value={kolaudimForm.centro_kolaudimi} onChange={(e) => setKolaudimForm(p => ({...p, centro_kolaudimi: e.target.value}))} />
                </div>
                <div>
                  <Label>Data e Kolaudimit</Label>
                  <Input type="date" value={kolaudimForm.data_kolaudimi} onChange={(e) => setKolaudimForm(p => ({...p, data_kolaudimi: e.target.value}))} />
                </div>
                <div>
                  <Label>Data e Skadencës</Label>
                  <Input type="date" value={kolaudimForm.data_scadenza} onChange={(e) => setKolaudimForm(p => ({...p, data_scadenza: e.target.value}))} />
                </div>
                <div>
                  <Label>Kosto</Label>
                  <Input type="number" step="0.01" value={kolaudimForm.costo} onChange={(e) => setKolaudimForm(p => ({...p, costo: e.target.value}))} />
                </div>
                <div>
                  <Label>Valuta</Label>
                  <Select value={kolaudimForm.valuta} onValueChange={(v) => setKolaudimForm(p => ({...p, valuta: v}))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="EUR">EUR</SelectItem>
                      <SelectItem value="LEK">LEK</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label>Shënime</Label>
                <Textarea value={kolaudimForm.note} onChange={(e) => setKolaudimForm(p => ({...p, note: e.target.value}))} rows={2} />
              </div>
              
              {/* Expiry Status */}
              {kolaudimForm.data_scadenza && (
                <ExpiryAlert date={kolaudimForm.data_scadenza} label="Kolaudimi" />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab: Gjobat */}
        <TabsContent value="gjobat">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" />
                Gjobat (Multat)
              </CardTitle>
              <Dialog open={showGjobaDialog} onOpenChange={setShowGjobaDialog}>
                <DialogTrigger asChild>
                  <Button size="sm" className="bg-brand-blue hover:bg-brand-blue/90">
                    <Plus className="w-4 h-4 mr-2" />
                    Shto Gjobë
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Shto Gjobë</DialogTitle></DialogHeader>
                  <form onSubmit={addGjoba} className="space-y-4 pt-4">
                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <Label>Data *</Label>
                        <Input type="date" value={gjobaForm.data} onChange={(e) => setGjobaForm(p => ({...p, data: e.target.value}))} required />
                      </div>
                      <div>
                        <Label>Vlera *</Label>
                        <Input type="number" step="0.01" value={gjobaForm.importo} onChange={(e) => setGjobaForm(p => ({...p, importo: e.target.value}))} required />
                      </div>
                      <div>
                        <Label>Valuta</Label>
                        <Select value={gjobaForm.valuta} onValueChange={(v) => setGjobaForm(p => ({...p, valuta: v}))}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="EUR">EUR</SelectItem>
                            <SelectItem value="LEK">LEK</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div>
                      <Label>Shoferi Përgjegjës</Label>
                      <Select value={gjobaForm.conducente_id} onValueChange={(v) => setGjobaForm(p => ({...p, conducente_id: v === 'none' ? '' : v}))}>
                        <SelectTrigger><SelectValue placeholder="Zgjidh..." /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Pa caktuar</SelectItem>
                          {users.map(u => <SelectItem key={u.id} value={u.id}>{u.full_name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Përshkrimi</Label>
                      <Textarea value={gjobaForm.descrizione} onChange={(e) => setGjobaForm(p => ({...p, descrizione: e.target.value}))} />
                    </div>
                    <div className="flex items-center gap-2">
                      <input type="checkbox" id="pagato" checked={gjobaForm.pagato} onChange={(e) => setGjobaForm(p => ({...p, pagato: e.target.checked}))} />
                      <Label htmlFor="pagato">E paguar</Label>
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="outline" onClick={() => setShowGjobaDialog(false)}>Anulo</Button>
                      <Button type="submit">Shto</Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent>
              {vehicle.gjobat?.length > 0 ? (
                <div className="space-y-3">
                  {vehicle.gjobat.map((g) => (
                    <div key={g.id} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                      <div>
                        <p className="font-medium">€{g.importo.toLocaleString()}</p>
                        <p className="text-sm text-slate-500">{g.data} {g.conducente_name && `• ${g.conducente_name}`}</p>
                        {g.descrizione && <p className="text-sm text-slate-600">{g.descrizione}</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge className={g.pagato ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}>
                          {g.pagato ? 'Paguar' : 'Pa paguar'}
                        </Badge>
                        <Button variant="ghost" size="sm" className="text-red-500" onClick={() => deleteGjoba(g.id)}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  <div className="pt-3 border-t text-right">
                    <p className="text-sm text-slate-500">Totali: <span className="font-bold text-lg">€{vehicle.gjobat.reduce((s, g) => s + g.importo, 0).toLocaleString()}</span></p>
                  </div>
                </div>
              ) : (
                <p className="text-center text-slate-500 py-8">Asnjë gjobë e regjistruar</p>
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
                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <Label>Data *</Label>
                        <Input type="date" value={riparazioneForm.data} onChange={(e) => setRiparazioneForm(p => ({...p, data: e.target.value}))} required />
                      </div>
                      <div>
                        <Label>Kosto *</Label>
                        <Input type="number" step="0.01" value={riparazioneForm.costo} onChange={(e) => setRiparazioneForm(p => ({...p, costo: e.target.value}))} required />
                      </div>
                      <div>
                        <Label>Valuta</Label>
                        <Select value={riparazioneForm.valuta} onValueChange={(v) => setRiparazioneForm(p => ({...p, valuta: v}))}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="EUR">EUR</SelectItem>
                            <SelectItem value="LEK">LEK</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div>
                      <Label>Përshkrimi *</Label>
                      <Textarea value={riparazioneForm.descrizione} onChange={(e) => setRiparazioneForm(p => ({...p, descrizione: e.target.value}))} required />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>Ofiçina</Label>
                        <Input value={riparazioneForm.officina} onChange={(e) => setRiparazioneForm(p => ({...p, officina: e.target.value}))} />
                      </div>
                      <div>
                        <Label>Km në Moment</Label>
                        <Input type="number" value={riparazioneForm.km_al_momento} onChange={(e) => setRiparazioneForm(p => ({...p, km_al_momento: e.target.value}))} />
                      </div>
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
              {vehicle.riparazioni?.length > 0 ? (
                <div className="space-y-3">
                  {vehicle.riparazioni.map((r) => (
                    <div key={r.id} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                      <div>
                        <p className="font-medium">{r.descrizione}</p>
                        <p className="text-sm text-slate-500">{r.data} {r.officina && `• ${r.officina}`} {r.km_al_momento && `• ${r.km_al_momento} km`}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-brand-blue">€{r.costo.toLocaleString()}</span>
                        <Button variant="ghost" size="sm" className="text-red-500" onClick={() => deleteRiparazione(r.id)}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  <div className="pt-3 border-t text-right">
                    <p className="text-sm text-slate-500">Totali: <span className="font-bold text-lg">€{vehicle.riparazioni.reduce((s, r) => s + r.costo, 0).toLocaleString()}</span></p>
                  </div>
                </div>
              ) : (
                <p className="text-center text-slate-500 py-8">Asnjë riparim i regjistruar</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab: Karburanti */}
        <TabsContent value="karburanti">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Fuel className="w-5 h-5" />
                Karburanti
              </CardTitle>
              <Dialog open={showRifornimentoDialog} onOpenChange={setShowRifornimentoDialog}>
                <DialogTrigger asChild>
                  <Button size="sm" className="bg-brand-blue hover:bg-brand-blue/90">
                    <Plus className="w-4 h-4 mr-2" />
                    Shto Riforniment
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Shto Riforniment</DialogTitle></DialogHeader>
                  <form onSubmit={addRifornimento} className="space-y-4 pt-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>Data *</Label>
                        <Input type="date" value={rifornimentoForm.data} onChange={(e) => setRifornimentoForm(p => ({...p, data: e.target.value}))} required />
                      </div>
                      <div>
                        <Label>Lloji i Karburantit</Label>
                        <Select value={rifornimentoForm.tipo_carburante} onValueChange={(v) => setRifornimentoForm(p => ({...p, tipo_carburante: v}))}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Nafta">Nafta</SelectItem>
                            <SelectItem value="Benzina">Benzina</SelectItem>
                            <SelectItem value="GPL">GPL</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-4 gap-4">
                      <div>
                        <Label>Litra *</Label>
                        <Input type="number" step="0.01" value={rifornimentoForm.litri} onChange={(e) => setRifornimentoForm(p => ({...p, litri: e.target.value}))} required />
                      </div>
                      <div>
                        <Label>Kosto *</Label>
                        <Input type="number" step="0.01" value={rifornimentoForm.costo} onChange={(e) => setRifornimentoForm(p => ({...p, costo: e.target.value}))} required />
                      </div>
                      <div>
                        <Label>Valuta</Label>
                        <Select value={rifornimentoForm.valuta} onValueChange={(v) => setRifornimentoForm(p => ({...p, valuta: v}))}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="EUR">EUR</SelectItem>
                            <SelectItem value="LEK">LEK</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>Km (opsional)</Label>
                        <Input type="number" value={rifornimentoForm.km_al_momento} onChange={(e) => setRifornimentoForm(p => ({...p, km_al_momento: e.target.value}))} placeholder="p.sh. 45000" />
                      </div>
                    </div>
                    <div>
                      <Label>Kantieri *</Label>
                      <Select value={rifornimentoForm.cantiere_id} onValueChange={(v) => setRifornimentoForm(p => ({...p, cantiere_id: v}))} required>
                        <SelectTrigger>
                          <SelectValue placeholder="Zgjidh kantierin..." />
                        </SelectTrigger>
                        <SelectContent>
                          {cantieri.map(c => (
                            <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-slate-500 mt-1">Kostoja do të shfaqet te "Materialet e Marra" të këtij kantieri</p>
                    </div>
                    <div>
                      <Label>Stacioni</Label>
                      <Input value={rifornimentoForm.stazione} onChange={(e) => setRifornimentoForm(p => ({...p, stazione: e.target.value}))} placeholder="Kastrati, EKO..." />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="outline" onClick={() => setShowRifornimentoDialog(false)}>Anulo</Button>
                      <Button type="submit">Shto</Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent>
              {/* Fuel Chart */}
              {vehicle.rifornimenti?.length >= 2 && (
                <div className="mb-6">
                  <h4 className="text-sm font-medium mb-2">Konsumi i Karburantit</h4>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={getFuelChartData()}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="data" />
                        <YAxis yAxisId="left" />
                        <YAxis yAxisId="right" orientation="right" />
                        <Tooltip />
                        <Bar yAxisId="left" dataKey="litri" fill="#3b82f6" name="Litra" />
                        <Bar yAxisId="right" dataKey="costo" fill="#10b981" name="Kosto €" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
              
              {vehicle.rifornimenti?.length > 0 ? (
                <div className="space-y-3">
                  {vehicle.rifornimenti.map((r) => (
                    <div key={r.id} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                      <div>
                        <p className="font-medium">{r.litri}L {r.tipo_carburante}</p>
                        <p className="text-sm text-slate-500">
                          {r.data} 
                          {r.km_al_momento && ` • ${r.km_al_momento.toLocaleString()} km`} 
                          {r.stazione && ` • ${r.stazione}`}
                          {r.cantiere_id && (
                            <span className="text-brand-blue ml-2">
                              📍 {cantieri.find(c => c.id === r.cantiere_id)?.name || 'Kantier'}
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-brand-blue">{r.valuta === 'LEK' ? 'L' : '€'}{r.costo.toLocaleString()}</span>
                        <Button variant="ghost" size="sm" className="text-red-500" onClick={() => deleteRifornimento(r.id)}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  <div className="pt-3 border-t flex justify-between">
                    <p className="text-sm text-slate-500">
                      Totali Litra: <span className="font-bold">{vehicle.rifornimenti.reduce((s, r) => s + r.litri, 0).toLocaleString()}L</span>
                    </p>
                    <p className="text-sm text-slate-500">
                      Totali Kosto: <span className="font-bold text-lg">€{vehicle.rifornimenti.reduce((s, r) => s + r.costo, 0).toLocaleString()}</span>
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-center text-slate-500 py-8">Asnjë riforniment i regjistruar</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab: Dokumentet (Foto e Dokumente) */}
        <TabsContent value="dokumentet">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Foto del Veicolo */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Camera className="w-5 h-5" />
                  Foto të Makinës
                </CardTitle>
                <PhotoUploader
                  entityType="vehicle"
                  entityId={id}
                  folder={`veicoli/${id}`}
                  onUploadComplete={() => fetchVehicle()}
                  buttonText="Shto Foto"
                />
              </CardHeader>
              <CardContent>
                <PhotoGallery 
                  photos={vehicle.documents?.filter(d => d.type === 'photo') || []}
                  onDelete={async (photo) => {
                    if (!window.confirm('Fshi këtë foto?')) return;
                    try {
                      const uploadsRes = await axios.get(`${API}/cloudinary/media/vehicle/${id}`);
                      const upload = uploadsRes.data.find(u => u.public_id === photo.public_id);
                      if (upload) {
                        await axios.delete(`${API}/cloudinary/media/${upload.id}`);
                        toast.success('Foto u fshi');
                        fetchVehicle();
                      }
                    } catch (err) {
                      toast.error('Gabim gjatë fshirjes');
                    }
                  }}
                />
              </CardContent>
            </Card>

            {/* Documenti del Veicolo */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <FileText className="w-5 h-5" />
                  Dokumentet (Sigurimi, Regjistrimi, etj.)
                </CardTitle>
                <DocumentUploader
                  entityType="vehicle"
                  entityId={id}
                  folder={`documenti/veicoli/${id}`}
                  fileType="document"
                  onUploadComplete={() => fetchVehicle()}
                  buttonText="Shto Dokument"
                />
              </CardHeader>
              <CardContent>
                <DocumentList 
                  documents={vehicle.documents?.filter(d => d.type === 'document') || []}
                  onDelete={async (doc) => {
                    if (!window.confirm('Fshi këtë dokument?')) return;
                    try {
                      const uploadsRes = await axios.get(`${API}/cloudinary/media/vehicle/${id}`);
                      const upload = uploadsRes.data.find(u => u.public_id === doc.public_id);
                      if (upload) {
                        await axios.delete(`${API}/cloudinary/media/${upload.id}`);
                        toast.success('Dokumenti u fshi');
                        fetchVehicle();
                      }
                    } catch (err) {
                      toast.error('Gabim gjatë fshirjes');
                    }
                  }}
                />
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

// Expiry Alert Component
const ExpiryAlert = ({ date, label }) => {
  const today = new Date();
  const expiry = new Date(date);
  const days = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
  
  let status, color, icon;
  if (days < 0) {
    status = `I SKADUAR ${Math.abs(days)} ditë më parë!`;
    color = 'bg-red-100 border-red-300 text-red-700';
    icon = <AlertTriangle className="w-5 h-5" />;
  } else if (days === 0) {
    status = 'SKADON SOT!';
    color = 'bg-red-100 border-red-300 text-red-700';
    icon = <AlertTriangle className="w-5 h-5" />;
  } else if (days <= 7) {
    status = `Skadon për ${days} ditë`;
    color = 'bg-orange-100 border-orange-300 text-orange-700';
    icon = <AlertTriangle className="w-5 h-5" />;
  } else if (days <= 30) {
    status = `Skadon për ${days} ditë`;
    color = 'bg-amber-100 border-amber-300 text-amber-700';
    icon = <Clock className="w-5 h-5" />;
  } else {
    status = `I vlefshëm deri më ${date}`;
    color = 'bg-green-100 border-green-300 text-green-700';
    icon = <CheckCircle className="w-5 h-5" />;
  }
  
  return (
    <div className={`p-4 rounded-lg border ${color} flex items-center gap-3`}>
      {icon}
      <div>
        <p className="font-medium">{label}</p>
        <p className="text-sm">{status}</p>
      </div>
    </div>
  );
};

export default VehicleDetailPage;
