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

  const [exchangeRate, setExchangeRate] = useState(100);

  useEffect(() => {
    fetchData();
    fetchExchangeRate();
  }, []);

  const fetchExchangeRate = async () => {
    try {
      const res = await axios.get(`${API}/exchange-rate/current`);
      if (res.data?.rate) {
        setExchangeRate(res.data.rate);
      }
    } catch (err) {
      console.log('Using default exchange rate');
    }
  };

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
      toast.error('Gabim në ngarkimin e të dhënave');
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
      toast.success('Nënkontraktimi u krijua');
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
      toast.error(err.response?.data?.detail);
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
      percentuale_avanzamento: sub.percentuale_completamento?.toString(),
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
      toast.success('SAL u regjistrua');
      setShowSALDialog(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail);
    }
  };

  const getStatusBadge = (status) => {
    const styles = {
      attivo: 'bg-green-500 text-white',
      completato: 'bg-blue-500 text-white',
      sospeso: 'bg-amber-500 text-white'
    };
    const labels = {
      attivo: 'Aktiv',
      completato: 'Përfunduar',
      sospeso: 'Pezulluar'
    };
    return <Badge className={styles[status]}>{labels[status] || status}</Badge>;
  };

  const getSALStatusBadge = (status) => {
    const styles = {
      pending: 'bg-amber-500 text-white',
      approved: 'bg-green-500 text-white',
      paid: 'bg-blue-500 text-white'
    };
    const labels = {
      pending: 'Në Pritje',
      approved: 'Aprovuar',
      paid: 'Paguar'
    };
    return <Badge className={styles[status]}>{labels[status] || status}</Badge>;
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
    <div className="space-y-6 overflow-x-hidden" data-testid="subappalti-page">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-barlow text-xl md:text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">
            Nënkontraktimet
          </h1>
          <p className="font-manrope text-sm text-slate-500">Nënkontraktuesit dhe SAL</p>
        </div>
        <Button onClick={() => setShowNewDialog(true)} className="bg-brand-blue hover:bg-blue-700 w-full sm:w-auto">
          <Plus className="w-4 h-4 mr-2" />
          Nënkontraktim i Ri
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-4">
        <Card className="bg-white dark:bg-slate-900 border-l-4 border-l-blue-500">
          <CardContent className="p-3 md:p-4">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-[10px] md:text-xs text-slate-500 uppercase truncate">Nënkontraktimet</p>
                <p className="font-barlow text-xl md:text-2xl font-bold text-blue-600">{subappalti.length}</p>
              </div>
              <Users className="w-6 h-6 md:w-8 md:h-8 text-blue-500 flex-shrink-0" />
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-white dark:bg-slate-900 border-l-4 border-l-green-500">
          <CardContent className="p-3 md:p-4">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-[10px] md:text-xs text-slate-500 uppercase truncate">Aktive</p>
                <p className="font-barlow text-xl md:text-2xl font-bold text-green-600">{subappaltiAttivi}</p>
              </div>
              <TrendingUp className="w-6 h-6 md:w-8 md:h-8 text-green-500 flex-shrink-0" />
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-white dark:bg-slate-900 border-l-4 border-l-purple-500">
          <CardContent className="p-3 md:p-4">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-[10px] md:text-xs text-slate-500 uppercase truncate">Kontrata</p>
                <p className="font-barlow text-lg md:text-2xl font-bold text-purple-600">
                  €{totaleContratti.toLocaleString('sq-AL')}
                </p>
              </div>
              <Euro className="w-6 h-6 md:w-8 md:h-8 text-purple-500 flex-shrink-0" />
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-white dark:bg-slate-900 border-l-4 border-l-amber-500">
          <CardContent className="p-3 md:p-4">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-[10px] md:text-xs text-slate-500 uppercase truncate">Totali SAL</p>
                <p className="font-barlow text-lg md:text-2xl font-bold text-amber-600">
                  €{totaleSAL.toLocaleString('sq-AL')}
                </p>
              </div>
              <FileText className="w-6 h-6 md:w-8 md:h-8 text-amber-500 flex-shrink-0" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Subappalti List */}
      <Card className="bg-white dark:bg-slate-900">
        <CardHeader>
          <CardTitle className="font-barlow uppercase">Lista e Nënkontraktimeve</CardTitle>
        </CardHeader>
        <CardContent>
          {subappalti.length === 0 ? (
            <div className="text-center py-12 text-slate-500">
              <Users className="w-12 h-12 mx-auto mb-4 opacity-30" />
              <p>Asnjë nënkontraktim i regjistruar</p>
              <Button 
                variant="outline" 
                className="mt-4"
                onClick={() => setShowNewDialog(true)}
              >
                <Plus className="w-4 h-4 mr-2" />
                Krijo nënkontraktimin e parë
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
                    className="flex flex-col md:flex-row md:items-center justify-between p-4 bg-slate-50 dark:bg-slate-800 rounded-lg cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors gap-4"
                    onClick={() => handleOpenDetail(sub)}
                  >
                    <div className="flex items-center gap-4 min-w-0 flex-1">
                      <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center flex-shrink-0">
                        <Users className="w-6 h-6 text-blue-600" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-slate-800 dark:text-white truncate">
                          {sub.nome_subappaltatore}
                        </p>
                        <p className="text-sm text-slate-500 truncate">{sub.descrizione_lavoro}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <Building2 className="w-3 h-3 text-slate-400 flex-shrink-0" />
                          <span className="text-xs text-slate-500 truncate">{sub.cantiere_name}</span>
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex flex-wrap items-center gap-3 md:gap-6">
                      {/* Avanzamento */}
                      <div className="w-24 md:w-32">
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-slate-500">Progresi</span>
                          <span className="font-medium">{sub.percentuale_completamento || 0}%</span>
                        </div>
                        <Progress value={sub.percentuale_completamento || 0} className="h-2" />
                      </div>
                      
                      {/* Importi */}
                      <div className="text-right min-w-[100px]">
                        <p className="font-barlow font-bold text-base md:text-lg text-slate-800 dark:text-white">
                          €{sub.importo_contratto?.toLocaleString('sq-AL')}
                        </p>
                        <p className="text-xs text-green-600">
                          SAL: €{sub.totale_sal?.toLocaleString('sq-AL')} ({percentualeSpesa}%)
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
                      
                      <ChevronRight className="w-5 h-5 text-slate-400 hidden md:block" />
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
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-barlow uppercase">Nënkontraktim i Ri</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateSubappalto} className="space-y-4 pt-4">
            <div>
              <Label>Kantieri *</Label>
              <Select 
                value={newForm.cantiere_id} 
                onValueChange={(v) => setNewForm(prev => ({ ...prev, cantiere_id: v }))}
              >
                <SelectTrigger><SelectValue placeholder="Zgjidh kantierin" /></SelectTrigger>
                <SelectContent>
                  {cantieri.map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div>
              <Label>Emri i Nënkontraktuesit *</Label>
              <Input
                value={newForm.nome_subappaltatore}
                onChange={(e) => setNewForm(prev => ({ ...prev, nome_subappaltatore: e.target.value }))}
                placeholder="P.sh. Elektricisti Arben Hoxha"
                required
              />
            </div>
            
            <div>
              <Label>Furnitori (opsional)</Label>
              <Select 
                value={newForm.fornitore_id} 
                onValueChange={(v) => setNewForm(prev => ({ ...prev, fornitore_id: v }))}
              >
                <SelectTrigger><SelectValue placeholder="Lidh me furnitorin" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none">-- Asnjë --</SelectItem>
                  {fornitori.map(f => (
                    <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div>
              <Label>Përshkrimi i Punës *</Label>
              <Input
                value={newForm.descrizione_lavoro}
                onChange={(e) => setNewForm(prev => ({ ...prev, descrizione_lavoro: e.target.value }))}
                placeholder="P.sh. Instalimi elektrik i plotë"
                required
              />
            </div>
            
            <div>
              <Label>Shuma e Kontratës (€) *</Label>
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
                <Label>Data e Fillimit</Label>
                <Input
                  type="date"
                  value={newForm.data_inizio}
                  onChange={(e) => setNewForm(prev => ({ ...prev, data_inizio: e.target.value }))}
                />
              </div>
              <div>
                <Label>Data e Përfundimit të Parashikuar</Label>
                <Input
                  type="date"
                  value={newForm.data_fine_prevista}
                  onChange={(e) => setNewForm(prev => ({ ...prev, data_fine_prevista: e.target.value }))}
                />
              </div>
            </div>
            
            <div>
              <Label>Shënime</Label>
              <Input
                value={newForm.note}
                onChange={(e) => setNewForm(prev => ({ ...prev, note: e.target.value }))}
                placeholder="Shënime opsionale..."
              />
            </div>
            
            <div className="flex justify-end gap-3 pt-4">
              <Button type="button" variant="outline" onClick={() => setShowNewDialog(false)}>
                Anulo
              </Button>
              <Button type="submit" className="bg-brand-blue hover:bg-blue-700">
                Krijo Nënkontraktimin
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* New SAL Dialog */}
      <Dialog open={showSALDialog} onOpenChange={setShowSALDialog}>
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-barlow uppercase">SAL i Ri</DialogTitle>
          </DialogHeader>
          {selectedSubappalto && (
            <form onSubmit={handleCreateSAL} className="space-y-4 pt-4">
              <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-sm">
                <p className="font-medium">{selectedSubappalto.nome_subappaltatore}</p>
                <p className="text-sm text-slate-500">{selectedSubappalto.descrizione_lavoro}</p>
                <p className="text-sm text-slate-500 mt-1">
                  Kontrata: €{selectedSubappalto.importo_contratto?.toLocaleString('sq-AL')} | 
                  SAL të mëparshme: €{selectedSubappalto.totale_sal?.toLocaleString('sq-AL')}
                </p>
              </div>
              
              <div>
                <Label>Përshkrimi i Punëve të Kryera *</Label>
                <Input
                  value={salForm.descrizione}
                  onChange={(e) => setSalForm(prev => ({ ...prev, descrizione: e.target.value }))}
                  placeholder="P.sh. Përfundimi i instalimit në katin e parë"
                  required
                />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>% Progresi *</Label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    value={salForm.percentuale_avanzamento}
                    onChange={(e) => setSalForm(prev => ({ ...prev, percentuale_avanzamento: e.target.value }))}
                    placeholder="P.sh. 50"
                    required
                  />
                </div>
                <div>
                  <Label>Shuma SAL (€) *</Label>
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
                <Label>Shënime</Label>
                <Input
                  value={salForm.note}
                  onChange={(e) => setSalForm(prev => ({ ...prev, note: e.target.value }))}
                  placeholder="Shënime opsionale..."
                />
              </div>
              
              <div className="flex justify-end gap-3 pt-4">
                <Button type="button" variant="outline" onClick={() => setShowSALDialog(false)}>
                  Anulo
                </Button>
                <Button type="submit" className="bg-green-600 hover:bg-green-700">
                  <Check className="w-4 h-4 mr-2" />
                  Regjistro SAL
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
            <DialogTitle className="font-barlow uppercase">Detajet e Nënkontraktimit</DialogTitle>
          </DialogHeader>
          {selectedSubappalto && (
            <div className="space-y-4 pt-4">
              {/* Info Card */}
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  <p className="text-xs text-slate-500 uppercase">Nënkontraktuesi</p>
                  <p className="font-medium text-lg">{selectedSubappalto.nome_subappaltatore}</p>
                  <p className="text-sm text-slate-500 mt-1">{selectedSubappalto.descrizione_lavoro}</p>
                </div>
                <div className="p-4 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  <p className="text-xs text-slate-500 uppercase">Kantieri</p>
                  <p className="font-medium text-lg">{selectedSubappalto.cantiere_name}</p>
                  <p className="text-sm text-slate-500 mt-1">
                    {selectedSubappalto.data_inizio} → {selectedSubappalto.data_fine_prevista}
                  </p>
                </div>
              </div>
              
              {/* Financial Summary */}
              <div className="grid grid-cols-3 gap-4">
                <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg text-center">
                  <p className="text-xs text-blue-600 uppercase">Kontrata</p>
                  <p className="text-xl font-bold text-blue-700">
                    €{selectedSubappalto.importo_contratto?.toLocaleString('sq-AL')}
                  </p>
                </div>
                <div className="p-3 bg-green-50 dark:bg-green-900/20 rounded-lg text-center">
                  <p className="text-xs text-green-600 uppercase">Totali SAL</p>
                  <p className="text-xl font-bold text-green-700">
                    €{selectedSubappalto.totale_sal?.toLocaleString('sq-AL')}
                  </p>
                </div>
                <div className="p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg text-center">
                  <p className="text-xs text-amber-600 uppercase">Mbetur</p>
                  <p className="text-xl font-bold text-amber-700">
                    €{((selectedSubappalto.importo_contratto || 0) - (selectedSubappalto.totale_sal || 0)).toLocaleString('sq-AL')}
                  </p>
                </div>
              </div>
              
              {/* Progress */}
              <div className="p-4 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <div className="flex justify-between mb-2">
                  <span className="text-sm text-slate-500">Progresi i Punëve</span>
                  <span className="font-medium">{selectedSubappalto.percentuale_completamento || 0}%</span>
                </div>
                <Progress value={selectedSubappalto.percentuale_completamento || 0} className="h-3" />
              </div>
              
              {/* SAL List */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-barlow font-bold uppercase">Historiku i SAL</h3>
                  <Button 
                    size="sm" 
                    onClick={() => {
                      setShowDetailDialog(false);
                      handleOpenSALDialog(selectedSubappalto);
                    }}
                  >
                    <Plus className="w-4 h-4 mr-1" />
                    SAL i Ri
                  </Button>
                </div>
                
                {salList.length === 0 ? (
                  <p className="text-center py-6 text-slate-500">Asnjë SAL i regjistruar</p>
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
                            {sal.data_sal} | Progresi: {sal.percentuale_avanzamento}%
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <p className="font-bold text-green-600">
                            €{sal.importo?.toLocaleString('sq-AL')}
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
                  Mbyll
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
