import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Badge } from '../components/ui/badge';
import { Progress } from '../components/ui/progress';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { 
  Plus, Users, Building2, Euro, FileText, Check, Clock, 
  ChevronRight, Calendar, TrendingUp, AlertTriangle, Trash2
} from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const SubappaltiPage = () => {
  const { t } = useLanguage();
  const [subappalti, setSubappalti] = useState([]);
  const [cantieri, setCantieri] = useState([]);
  const [fornitori, setFornitori] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Dialog states
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [showSALDialog, setShowSALDialog] = useState(false);
  const [showDetailDialog, setShowDetailDialog] = useState(false);
  const [selectedSubappalto, setSelectedSubappalto] = useState(null);
  const [salList, setSalList] = useState([]);
  
  // Form states
  const [newForm, setNewForm] = useState({
    cantiere_id: '',
    fornitore_id: '',
    nome_subappaltatore: '',
    descrizione_lavoro: '',
    importo_contratto: '',
    data_inizio: format(new Date(), 'yyyy-MM-dd'),
    data_fine_prevista: '',
    note: ''
  });
  
  const [salForm, setSalForm] = useState({
    descrizione: '',
    percentuale_avanzamento: '',
    importo: '',
    data_sal: format(new Date(), 'yyyy-MM-dd'),
    note: ''
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [subRes, cantRes, fornRes] = await Promise.all([
        axios.get(`${API}/subappalti`),
        axios.get(`${API}/cantieri?status=attivo`),
        axios.get(`${API}/fornitori`)
      ]);
      setSubappalti(subRes.data);
      setCantieri(cantRes.data);
      setFornitori(fornRes.data);
    } catch (err) {
      console.error('Error:', err);
      toast.error('Errore nel caricamento dati');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateSubappalto = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API}/subappalti`, {
        ...newForm,
        importo_contratto: parseFloat(newForm.importo_contratto)
      });
      toast.success('Subappalto creato');
      setShowNewDialog(false);
      setNewForm({
        cantiere_id: '',
        fornitore_id: '',
        nome_subappaltatore: '',
        descrizione_lavoro: '',
        importo_contratto: '',
        data_inizio: format(new Date(), 'yyyy-MM-dd'),
        data_fine_prevista: '',
        note: ''
      });
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Errore');
    }
  };

  const handleOpenDetail = async (sub) => {
    setSelectedSubappalto(sub);
    try {
      const res = await axios.get(`${API}/subappalti/${sub.id}/sal`);
      setSalList(res.data);
    } catch (err) {
      setSalList([]);
    }
    setShowDetailDialog(true);
  };

  const handleOpenSALDialog = (sub) => {
    setSelectedSubappalto(sub);
    setSalForm({
      descrizione: '',
      percentuale_avanzamento: sub.percentuale_completamento?.toString() || '',
      importo: '',
      data_sal: format(new Date(), 'yyyy-MM-dd'),
      note: ''
    });
    setShowSALDialog(true);
  };

  const handleCreateSAL = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API}/subappalti/${selectedSubappalto.id}/sal`, {
        subappalto_id: selectedSubappalto.id,
        descrizione: salForm.descrizione,
        percentuale_avanzamento: parseFloat(salForm.percentuale_avanzamento),
        importo: parseFloat(salForm.importo),
        data_sal: salForm.data_sal,
        note: salForm.note
      });
      toast.success('SAL registrato');
      setShowSALDialog(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Errore');
    }
  };

  const getStatusBadge = (status) => {
    const styles = {
      attivo: 'bg-green-500 text-white',
      completato: 'bg-blue-500 text-white',
      sospeso: 'bg-amber-500 text-white'
    };
    const labels = {
      attivo: 'Attivo',
      completato: 'Completato',
      sospeso: 'Sospeso'
    };
    return <Badge className={styles[status] || 'bg-slate-500'}>{labels[status] || status}</Badge>;
  };

  const getSALStatusBadge = (status) => {
    const styles = {
      pending: 'bg-amber-500 text-white',
      approved: 'bg-green-500 text-white',
      paid: 'bg-blue-500 text-white'
    };
    const labels = {
      pending: 'In Attesa',
      approved: 'Approvato',
      paid: 'Pagato'
    };
    return <Badge className={styles[status] || 'bg-slate-500'}>{labels[status] || status}</Badge>;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }

  // Summary stats
  const totaleContratti = subappalti.reduce((sum, s) => sum + (s.importo_contratto || 0), 0);
  const totaleSAL = subappalti.reduce((sum, s) => sum + (s.totale_sal || 0), 0);
  const subappaltiAttivi = subappalti.filter(s => s.status === 'attivo').length;

  return (
    <div className="space-y-6" data-testid="subappalti-page">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">
            Gestione Subappalti
          </h1>
          <p className="font-manrope text-slate-500">Subappaltatori e Stato Avanzamento Lavori (SAL)</p>
        </div>
        <Button onClick={() => setShowNewDialog(true)} className="bg-brand-blue hover:bg-blue-700">
          <Plus className="w-4 h-4 mr-2" />
          Nuovo Subappalto
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-white dark:bg-slate-900 border-l-4 border-l-blue-500">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 uppercase">Totale Subappalti</p>
                <p className="font-barlow text-2xl font-bold text-blue-600">{subappalti.length}</p>
              </div>
              <Users className="w-8 h-8 text-blue-500" />
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-white dark:bg-slate-900 border-l-4 border-l-green-500">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 uppercase">Attivi</p>
                <p className="font-barlow text-2xl font-bold text-green-600">{subappaltiAttivi}</p>
              </div>
              <TrendingUp className="w-8 h-8 text-green-500" />
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-white dark:bg-slate-900 border-l-4 border-l-purple-500">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 uppercase">Valore Contratti</p>
                <p className="font-barlow text-2xl font-bold text-purple-600">
                  €{totaleContratti.toLocaleString('it-IT')}
                </p>
              </div>
              <Euro className="w-8 h-8 text-purple-500" />
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-white dark:bg-slate-900 border-l-4 border-l-amber-500">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 uppercase">Totale SAL</p>
                <p className="font-barlow text-2xl font-bold text-amber-600">
                  €{totaleSAL.toLocaleString('it-IT')}
                </p>
              </div>
              <FileText className="w-8 h-8 text-amber-500" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Subappalti List */}
      <Card className="bg-white dark:bg-slate-900">
        <CardHeader>
          <CardTitle className="font-barlow uppercase">Elenco Subappalti</CardTitle>
        </CardHeader>
        <CardContent>
          {subappalti.length === 0 ? (
            <div className="text-center py-12 text-slate-500">
              <Users className="w-12 h-12 mx-auto mb-4 opacity-30" />
              <p>Nessun subappalto registrato</p>
              <Button 
                variant="outline" 
                className="mt-4"
                onClick={() => setShowNewDialog(true)}
              >
                <Plus className="w-4 h-4 mr-2" />
                Crea il primo subappalto
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {subappalti.map((sub) => {
                const percentualeSpesa = sub.importo_contratto > 0 
                  ? Math.round((sub.totale_sal / sub.importo_contratto) * 100)
                  : 0;
                
                return (
                  <div 
                    key={sub.id}
                    className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800 rounded-lg cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                    onClick={() => handleOpenDetail(sub)}
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center">
                        <Users className="w-6 h-6 text-blue-600" />
                      </div>
                      <div>
                        <p className="font-medium text-slate-800 dark:text-white">
                          {sub.nome_subappaltatore}
                        </p>
                        <p className="text-sm text-slate-500">{sub.descrizione_lavoro}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <Building2 className="w-3 h-3 text-slate-400" />
                          <span className="text-xs text-slate-500">{sub.cantiere_name || 'N/A'}</span>
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-6">
                      {/* Avanzamento */}
                      <div className="w-32">
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-slate-500">Avanzamento</span>
                          <span className="font-medium">{sub.percentuale_completamento || 0}%</span>
                        </div>
                        <Progress value={sub.percentuale_completamento || 0} className="h-2" />
                      </div>
                      
                      {/* Importi */}
                      <div className="text-right">
                        <p className="font-barlow font-bold text-lg text-slate-800 dark:text-white">
                          €{sub.importo_contratto?.toLocaleString('it-IT')}
                        </p>
                        <p className="text-xs text-green-600">
                          SAL: €{sub.totale_sal?.toLocaleString('it-IT')} ({percentualeSpesa}%)
                        </p>
                      </div>
                      
                      {/* Status e SAL count */}
                      <div className="flex items-center gap-2">
                        {getStatusBadge(sub.status)}
                        <Badge variant="outline">{sub.num_sal || 0} SAL</Badge>
                      </div>
                      
                      {/* Azioni */}
                      <Button 
                        size="sm" 
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenSALDialog(sub);
                        }}
                      >
                        <Plus className="w-4 h-4 mr-1" />
                        SAL
                      </Button>
                      
                      <ChevronRight className="w-5 h-5 text-slate-400" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* New Subappalto Dialog */}
      <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-barlow uppercase">Nuovo Subappalto</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateSubappalto} className="space-y-4 pt-4">
            <div>
              <Label>Cantiere *</Label>
              <Select 
                value={newForm.cantiere_id} 
                onValueChange={(v) => setNewForm(prev => ({ ...prev, cantiere_id: v }))}
              >
                <SelectTrigger><SelectValue placeholder="Seleziona cantiere" /></SelectTrigger>
                <SelectContent>
                  {cantieri.map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div>
              <Label>Nome Subappaltatore *</Label>
              <Input
                value={newForm.nome_subappaltatore}
                onChange={(e) => setNewForm(prev => ({ ...prev, nome_subappaltatore: e.target.value }))}
                placeholder="Es. Elettricista Mario Rossi"
                required
              />
            </div>
            
            <div>
              <Label>Fornitore (opzionale)</Label>
              <Select 
                value={newForm.fornitore_id} 
                onValueChange={(v) => setNewForm(prev => ({ ...prev, fornitore_id: v }))}
              >
                <SelectTrigger><SelectValue placeholder="Collega a fornitore" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none">-- Nessuno --</SelectItem>
                  {fornitori.map(f => (
                    <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div>
              <Label>Descrizione Lavoro *</Label>
              <Input
                value={newForm.descrizione_lavoro}
                onChange={(e) => setNewForm(prev => ({ ...prev, descrizione_lavoro: e.target.value }))}
                placeholder="Es. Impianto elettrico completo"
                required
              />
            </div>
            
            <div>
              <Label>Importo Contratto (€) *</Label>
              <Input
                type="number"
                step="0.01"
                value={newForm.importo_contratto}
                onChange={(e) => setNewForm(prev => ({ ...prev, importo_contratto: e.target.value }))}
                required
              />
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Data Inizio</Label>
                <Input
                  type="date"
                  value={newForm.data_inizio}
                  onChange={(e) => setNewForm(prev => ({ ...prev, data_inizio: e.target.value }))}
                />
              </div>
              <div>
                <Label>Data Fine Prevista</Label>
                <Input
                  type="date"
                  value={newForm.data_fine_prevista}
                  onChange={(e) => setNewForm(prev => ({ ...prev, data_fine_prevista: e.target.value }))}
                />
              </div>
            </div>
            
            <div>
              <Label>Note</Label>
              <Input
                value={newForm.note}
                onChange={(e) => setNewForm(prev => ({ ...prev, note: e.target.value }))}
                placeholder="Note opzionali..."
              />
            </div>
            
            <div className="flex justify-end gap-3 pt-4">
              <Button type="button" variant="outline" onClick={() => setShowNewDialog(false)}>
                Annulla
              </Button>
              <Button type="submit" className="bg-brand-blue hover:bg-blue-700">
                Crea Subappalto
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* New SAL Dialog */}
      <Dialog open={showSALDialog} onOpenChange={setShowSALDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-barlow uppercase">Nuovo SAL</DialogTitle>
          </DialogHeader>
          {selectedSubappalto && (
            <form onSubmit={handleCreateSAL} className="space-y-4 pt-4">
              <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-sm">
                <p className="font-medium">{selectedSubappalto.nome_subappaltatore}</p>
                <p className="text-sm text-slate-500">{selectedSubappalto.descrizione_lavoro}</p>
                <p className="text-sm text-slate-500 mt-1">
                  Contratto: €{selectedSubappalto.importo_contratto?.toLocaleString('it-IT')} | 
                  SAL precedenti: €{selectedSubappalto.totale_sal?.toLocaleString('it-IT')}
                </p>
              </div>
              
              <div>
                <Label>Descrizione Lavori Eseguiti *</Label>
                <Input
                  value={salForm.descrizione}
                  onChange={(e) => setSalForm(prev => ({ ...prev, descrizione: e.target.value }))}
                  placeholder="Es. Completamento impianto piano terra"
                  required
                />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>% Avanzamento *</Label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    value={salForm.percentuale_avanzamento}
                    onChange={(e) => setSalForm(prev => ({ ...prev, percentuale_avanzamento: e.target.value }))}
                    placeholder="Es. 50"
                    required
                  />
                </div>
                <div>
                  <Label>Importo SAL (€) *</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={salForm.importo}
                    onChange={(e) => setSalForm(prev => ({ ...prev, importo: e.target.value }))}
                    required
                  />
                </div>
              </div>
              
              <div>
                <Label>Data SAL</Label>
                <Input
                  type="date"
                  value={salForm.data_sal}
                  onChange={(e) => setSalForm(prev => ({ ...prev, data_sal: e.target.value }))}
                />
              </div>
              
              <div>
                <Label>Note</Label>
                <Input
                  value={salForm.note}
                  onChange={(e) => setSalForm(prev => ({ ...prev, note: e.target.value }))}
                  placeholder="Note opzionali..."
                />
              </div>
              
              <div className="flex justify-end gap-3 pt-4">
                <Button type="button" variant="outline" onClick={() => setShowSALDialog(false)}>
                  Annulla
                </Button>
                <Button type="submit" className="bg-green-600 hover:bg-green-700">
                  <Check className="w-4 h-4 mr-2" />
                  Registra SAL
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Detail Dialog */}
      <Dialog open={showDetailDialog} onOpenChange={setShowDetailDialog}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-barlow uppercase">Dettaglio Subappalto</DialogTitle>
          </DialogHeader>
          {selectedSubappalto && (
            <div className="space-y-4 pt-4">
              {/* Info Card */}
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  <p className="text-xs text-slate-500 uppercase">Subappaltatore</p>
                  <p className="font-medium text-lg">{selectedSubappalto.nome_subappaltatore}</p>
                  <p className="text-sm text-slate-500 mt-1">{selectedSubappalto.descrizione_lavoro}</p>
                </div>
                <div className="p-4 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  <p className="text-xs text-slate-500 uppercase">Cantiere</p>
                  <p className="font-medium text-lg">{selectedSubappalto.cantiere_name || 'N/A'}</p>
                  <p className="text-sm text-slate-500 mt-1">
                    {selectedSubappalto.data_inizio} → {selectedSubappalto.data_fine_prevista || 'N/A'}
                  </p>
                </div>
              </div>
              
              {/* Financial Summary */}
              <div className="grid grid-cols-3 gap-4">
                <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg text-center">
                  <p className="text-xs text-blue-600 uppercase">Contratto</p>
                  <p className="text-xl font-bold text-blue-700">
                    €{selectedSubappalto.importo_contratto?.toLocaleString('it-IT')}
                  </p>
                </div>
                <div className="p-3 bg-green-50 dark:bg-green-900/20 rounded-lg text-center">
                  <p className="text-xs text-green-600 uppercase">Totale SAL</p>
                  <p className="text-xl font-bold text-green-700">
                    €{selectedSubappalto.totale_sal?.toLocaleString('it-IT')}
                  </p>
                </div>
                <div className="p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg text-center">
                  <p className="text-xs text-amber-600 uppercase">Rimanente</p>
                  <p className="text-xl font-bold text-amber-700">
                    €{((selectedSubappalto.importo_contratto || 0) - (selectedSubappalto.totale_sal || 0)).toLocaleString('it-IT')}
                  </p>
                </div>
              </div>
              
              {/* Progress */}
              <div className="p-4 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <div className="flex justify-between mb-2">
                  <span className="text-sm text-slate-500">Avanzamento Lavori</span>
                  <span className="font-medium">{selectedSubappalto.percentuale_completamento || 0}%</span>
                </div>
                <Progress value={selectedSubappalto.percentuale_completamento || 0} className="h-3" />
              </div>
              
              {/* SAL List */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-barlow font-bold uppercase">Storico SAL</h3>
                  <Button 
                    size="sm" 
                    onClick={() => {
                      setShowDetailDialog(false);
                      handleOpenSALDialog(selectedSubappalto);
                    }}
                  >
                    <Plus className="w-4 h-4 mr-1" />
                    Nuovo SAL
                  </Button>
                </div>
                
                {salList.length === 0 ? (
                  <p className="text-center py-6 text-slate-500">Nessun SAL registrato</p>
                ) : (
                  <div className="space-y-2">
                    {salList.map((sal) => (
                      <div 
                        key={sal.id}
                        className="flex items-center justify-between p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                      >
                        <div>
                          <p className="font-medium">{sal.descrizione}</p>
                          <p className="text-xs text-slate-500">
                            <Calendar className="w-3 h-3 inline mr-1" />
                            {sal.data_sal} | Avanzamento: {sal.percentuale_avanzamento}%
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <p className="font-bold text-green-600">
                            €{sal.importo?.toLocaleString('it-IT')}
                          </p>
                          {getSALStatusBadge(sal.status)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              
              <div className="flex justify-end pt-4">
                <Button variant="outline" onClick={() => setShowDetailDialog(false)}>
                  Chiudi
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SubappaltiPage;
