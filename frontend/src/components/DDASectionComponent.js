import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { 
  Plus, Sun, Cloud, CloudRain, CloudSnow, Thermometer, Truck, 
  AlertTriangle, Calendar, Trash2, Edit, Clock, Fuel, ChevronDown, ChevronUp
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const METEO_OPTIONS = [
  { value: 'sereno', label: 'Sereno', icon: Sun, color: 'text-amber-500' },
  { value: 'nuvoloso', label: 'Nuvoloso', icon: Cloud, color: 'text-slate-500' },
  { value: 'pioggia', label: 'Pioggia', icon: CloudRain, color: 'text-blue-500' },
  { value: 'neve', label: 'Neve', icon: CloudSnow, color: 'text-cyan-500' },
  { value: 'variabile', label: 'Variabile', icon: Cloud, color: 'text-purple-500' },
];

const DDASectionComponent = ({ cantiereId, canEdit = true }) => {
  const [ddaList, setDdaList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [expandedDda, setExpandedDda] = useState(null);
  
  // Form state
  const [formData, setFormData] = useState({
    data: new Date().toISOString().split('T')[0],
    meteo: 'sereno',
    temperatura: '',
    note_giornata: '',
    mezzi_utilizzati: [],
    problemi_segnalati: '',
    foto_urls: [],
    materiali_consegnati: []
  });
  
  // New mezzo form
  const [newMezzo, setNewMezzo] = useState({
    mezzo_nome: '',
    ore_lavoro: '',
    carburante_litri: '',
    note: ''
  });

  useEffect(() => {
    fetchDDA();
  }, [cantiereId]);

  const fetchDDA = async () => {
    try {
      const res = await axios.get(`${API}/dda?cantiere_id=${cantiereId}`);
      setDdaList(res.data);
    } catch (err) {
      console.error('Error fetching DDA:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateDDA = async () => {
    if (!formData.data) {
      toast.error('Seleziona una data');
      return;
    }
    
    try {
      await axios.post(`${API}/dda`, {
        cantiere_id: cantiereId,
        ...formData,
        temperatura: formData.temperatura ? parseFloat(formData.temperatura) : null
      });
      toast.success('Rapporto giornaliero creato');
      setShowDialog(false);
      resetForm();
      fetchDDA();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Errore nella creazione');
    }
  };

  const handleDeleteDDA = async (ddaId) => {
    if (!window.confirm('Eliminare questo rapporto giornaliero?')) return;
    try {
      await axios.delete(`${API}/dda/${ddaId}`);
      toast.success('Rapporto eliminato');
      fetchDDA();
    } catch (err) {
      toast.error('Errore nell\'eliminazione');
    }
  };

  const resetForm = () => {
    setFormData({
      data: new Date().toISOString().split('T')[0],
      meteo: 'sereno',
      temperatura: '',
      note_giornata: '',
      mezzi_utilizzati: [],
      problemi_segnalati: '',
      foto_urls: [],
      materiali_consegnati: []
    });
    setNewMezzo({ mezzo_nome: '', ore_lavoro: '', carburante_litri: '', note: '' });
  };

  const addMezzo = () => {
    if (!newMezzo.mezzo_nome || !newMezzo.ore_lavoro) {
      toast.error('Inserisci nome mezzo e ore di lavoro');
      return;
    }
    setFormData({
      ...formData,
      mezzi_utilizzati: [...formData.mezzi_utilizzati, {
        ...newMezzo,
        ore_lavoro: parseFloat(newMezzo.ore_lavoro),
        carburante_litri: newMezzo.carburante_litri ? parseFloat(newMezzo.carburante_litri) : null
      }]
    });
    setNewMezzo({ mezzo_nome: '', ore_lavoro: '', carburante_litri: '', note: '' });
  };

  const removeMezzo = (index) => {
    setFormData({
      ...formData,
      mezzi_utilizzati: formData.mezzi_utilizzati.filter((_, i) => i !== index)
    });
  };

  const getMeteoIcon = (meteo) => {
    const option = METEO_OPTIONS.find(o => o.value === meteo);
    if (!option) return <Sun className="w-5 h-5 text-amber-500" />;
    const IconComponent = option.icon;
    return <IconComponent className={`w-5 h-5 ${option.color}`} />;
  };

  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  };

  // Calculate totals
  const totalOreMezzi = ddaList.reduce((sum, dda) => {
    return sum + (dda.mezzi_utilizzati || []).reduce((s, m) => s + (m.ore_lavoro || 0), 0);
  }, 0);
  
  const totalCarburante = ddaList.reduce((sum, dda) => {
    return sum + (dda.mezzi_utilizzati || []).reduce((s, m) => s + (m.carburante_litri || 0), 0);
  }, 0);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-32">
        <div className="animate-spin w-6 h-6 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="dda-section">
      {/* Header with summary stats */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-brand-blue" />
            <span className="text-sm font-medium">{ddaList.length} rapporti</span>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-500" />
            <span className="text-sm font-medium">{totalOreMezzi.toFixed(1)} ore mezzi</span>
          </div>
          <div className="flex items-center gap-2">
            <Fuel className="w-5 h-5 text-emerald-500" />
            <span className="text-sm font-medium">{totalCarburante.toFixed(1)} L carburante</span>
          </div>
        </div>
        
        {canEdit && (
          <Button onClick={() => setShowDialog(true)} className="bg-brand-blue hover:bg-brand-blue/90" data-testid="add-dda-btn">
            <Plus className="w-4 h-4 mr-2" />
            Nuovo Rapporto
          </Button>
        )}
      </div>

      {/* DDA List */}
      {ddaList.length === 0 ? (
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-8 text-center">
            <Calendar className="w-12 h-12 mx-auto mb-3 text-slate-400" />
            <p className="text-slate-500">Nessun rapporto giornaliero registrato</p>
            {canEdit && (
              <Button onClick={() => setShowDialog(true)} variant="outline" className="mt-4">
                <Plus className="w-4 h-4 mr-2" />
                Crea il primo rapporto
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {ddaList.map((dda) => (
            <Card 
              key={dda.id} 
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm"
            >
              <CardContent className="p-4">
                {/* Header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                      {getMeteoIcon(dda.meteo)}
                      <span className="font-bold text-slate-800 dark:text-white capitalize">
                        {formatDate(dda.data)}
                      </span>
                    </div>
                    {dda.temperatura && (
                      <div className="flex items-center gap-1 text-sm text-slate-500">
                        <Thermometer className="w-4 h-4" />
                        {dda.temperatura}°C
                      </div>
                    )}
                    {dda.mezzi_utilizzati?.length > 0 && (
                      <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/30">
                        <Truck className="w-3 h-3 mr-1" />
                        {dda.mezzi_utilizzati.length} mezzi
                      </Badge>
                    )}
                    {dda.problemi_segnalati && (
                      <Badge className="bg-red-500/10 text-red-500 border-red-500/30">
                        <AlertTriangle className="w-3 h-3 mr-1" />
                        Problemi
                      </Badge>
                    )}
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <Button 
                      size="sm" 
                      variant="ghost"
                      onClick={() => setExpandedDda(expandedDda === dda.id ? null : dda.id)}
                    >
                      {expandedDda === dda.id ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </Button>
                    {canEdit && (
                      <Button size="sm" variant="ghost" onClick={() => handleDeleteDDA(dda.id)}>
                        <Trash2 className="w-4 h-4 text-red-500" />
                      </Button>
                    )}
                  </div>
                </div>
                
                {/* Quick summary */}
                {dda.note_giornata && (
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                    {dda.note_giornata}
                  </p>
                )}
                
                {/* Expanded details */}
                {expandedDda === dda.id && (
                  <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700 space-y-4">
                    {/* Mezzi utilizzati */}
                    {dda.mezzi_utilizzati?.length > 0 && (
                      <div>
                        <h4 className="font-medium text-sm mb-2 flex items-center gap-2">
                          <Truck className="w-4 h-4 text-amber-500" />
                          Mezzi Utilizzati
                        </h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {dda.mezzi_utilizzati.map((mezzo, idx) => (
                            <div key={idx} className="p-2 bg-slate-50 dark:bg-slate-800 rounded text-sm">
                              <p className="font-medium">{mezzo.mezzo_nome}</p>
                              <div className="flex gap-3 text-slate-500">
                                <span><Clock className="w-3 h-3 inline mr-1" />{mezzo.ore_lavoro}h</span>
                                {mezzo.carburante_litri && (
                                  <span><Fuel className="w-3 h-3 inline mr-1" />{mezzo.carburante_litri}L</span>
                                )}
                              </div>
                              {mezzo.note && <p className="text-xs text-slate-400 mt-1">{mezzo.note}</p>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    {/* Problemi segnalati */}
                    {dda.problemi_segnalati && (
                      <div>
                        <h4 className="font-medium text-sm mb-2 flex items-center gap-2 text-red-500">
                          <AlertTriangle className="w-4 h-4" />
                          Problemi Segnalati
                        </h4>
                        <p className="text-sm text-slate-600 dark:text-slate-400 p-2 bg-red-50 dark:bg-red-900/20 rounded">
                          {dda.problemi_segnalati}
                        </p>
                      </div>
                    )}
                    
                    {/* Note complete */}
                    {dda.note_giornata && (
                      <div>
                        <h4 className="font-medium text-sm mb-2">Note Giornata</h4>
                        <p className="text-sm text-slate-600 dark:text-slate-400">
                          {dda.note_giornata}
                        </p>
                      </div>
                    )}
                    
                    {/* Metadata */}
                    <div className="text-xs text-slate-400">
                      Creato da: {dda.created_by_name || 'N/A'} • {new Date(dda.created_at).toLocaleString('it-IT')}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create DDA Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-brand-blue" />
              Nuovo Rapporto Giornaliero (DDA)
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-6 pt-4">
            {/* Data e Meteo */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Data *</Label>
                <Input 
                  type="date"
                  value={formData.data}
                  onChange={(e) => setFormData({...formData, data: e.target.value})}
                  data-testid="dda-data-input"
                />
              </div>
              <div>
                <Label>Meteo</Label>
                <Select value={formData.meteo} onValueChange={(v) => setFormData({...formData, meteo: v})}>
                  <SelectTrigger data-testid="dda-meteo-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {METEO_OPTIONS.map(opt => (
                      <SelectItem key={opt.value} value={opt.value}>
                        <div className="flex items-center gap-2">
                          <opt.icon className={`w-4 h-4 ${opt.color}`} />
                          {opt.label}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            
            <div>
              <Label>Temperatura (°C)</Label>
              <Input 
                type="number"
                step="0.1"
                value={formData.temperatura}
                onChange={(e) => setFormData({...formData, temperatura: e.target.value})}
                placeholder="es. 18.5"
              />
            </div>
            
            {/* Note giornata */}
            <div>
              <Label>Note Giornata</Label>
              <Textarea 
                value={formData.note_giornata}
                onChange={(e) => setFormData({...formData, note_giornata: e.target.value})}
                placeholder="Descrivi le attività svolte oggi..."
                rows={3}
                data-testid="dda-note-input"
              />
            </div>
            
            {/* Mezzi utilizzati */}
            <div className="space-y-3">
              <Label className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-amber-500" />
                Mezzi Utilizzati
              </Label>
              
              {/* Lista mezzi aggiunti */}
              {formData.mezzi_utilizzati.length > 0 && (
                <div className="space-y-2">
                  {formData.mezzi_utilizzati.map((mezzo, idx) => (
                    <div key={idx} className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-800 rounded">
                      <div>
                        <span className="font-medium">{mezzo.mezzo_nome}</span>
                        <span className="text-sm text-slate-500 ml-2">
                          {mezzo.ore_lavoro}h 
                          {mezzo.carburante_litri && ` • ${mezzo.carburante_litri}L`}
                        </span>
                      </div>
                      <Button size="sm" variant="ghost" onClick={() => removeMezzo(idx)}>
                        <Trash2 className="w-4 h-4 text-red-500" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
              
              {/* Form nuovo mezzo */}
              <div className="p-3 bg-amber-50 dark:bg-amber-900/20 rounded space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <Input 
                    placeholder="Nome mezzo (es. Escavatore)"
                    value={newMezzo.mezzo_nome}
                    onChange={(e) => setNewMezzo({...newMezzo, mezzo_nome: e.target.value})}
                    data-testid="dda-mezzo-nome-input"
                  />
                  <Input 
                    type="number"
                    step="0.5"
                    placeholder="Ore lavoro"
                    value={newMezzo.ore_lavoro}
                    onChange={(e) => setNewMezzo({...newMezzo, ore_lavoro: e.target.value})}
                    data-testid="dda-mezzo-ore-input"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Input 
                    type="number"
                    step="0.1"
                    placeholder="Carburante (litri)"
                    value={newMezzo.carburante_litri}
                    onChange={(e) => setNewMezzo({...newMezzo, carburante_litri: e.target.value})}
                  />
                  <Input 
                    placeholder="Note mezzo"
                    value={newMezzo.note}
                    onChange={(e) => setNewMezzo({...newMezzo, note: e.target.value})}
                  />
                </div>
                <Button 
                  type="button" 
                  variant="outline" 
                  size="sm" 
                  onClick={addMezzo}
                  className="w-full"
                  data-testid="dda-add-mezzo-btn"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Aggiungi Mezzo
                </Button>
              </div>
            </div>
            
            {/* Problemi segnalati */}
            <div>
              <Label className="flex items-center gap-2 text-red-500">
                <AlertTriangle className="w-4 h-4" />
                Problemi Segnalati
              </Label>
              <Textarea 
                value={formData.problemi_segnalati}
                onChange={(e) => setFormData({...formData, problemi_segnalati: e.target.value})}
                placeholder="Segnala eventuali problemi riscontrati..."
                rows={2}
                className="border-red-200 focus:border-red-400"
              />
            </div>
            
            {/* Actions */}
            <div className="flex justify-end gap-3 pt-4 border-t">
              <Button variant="outline" onClick={() => setShowDialog(false)}>Annulla</Button>
              <Button onClick={handleCreateDDA} className="bg-brand-blue hover:bg-brand-blue/90" data-testid="save-dda-btn">
                Salva Rapporto
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default DDASectionComponent;
