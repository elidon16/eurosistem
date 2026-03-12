import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useTheme } from '../contexts/ThemeContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { toast } from 'sonner';
import { 
  Users, Calendar, Euro, CheckCircle, Clock, Banknote, 
  RefreshCw, Download, CreditCard, Building2, Plus
} from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const PagatAdministrativePage = () => {
  const { isDark } = useTheme();
  const [pagat, setPagat] = useState([]);
  const [dipendenti, setDipendenti] = useState([]);
  const [banks, setBanks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedMese, setSelectedMese] = useState(getCurrentMonth());
  const [filterStatus, setFilterStatus] = useState('all');
  const [showPayDialog, setShowPayDialog] = useState(false);
  const [selectedPaga, setSelectedPaga] = useState(null);
  const [generating, setGenerating] = useState(false);
  
  // Payment form
  const [payForm, setPayForm] = useState({
    data_pagamento: new Date().toISOString().split('T')[0],
    metodo_pagamento: 'cash',
    bank_id: ''
  });

  function getCurrentMonth() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }

  useEffect(() => {
    fetchData();
  }, [selectedMese]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [pagatRes, dipendentiRes, banksRes] = await Promise.all([
        axios.get(`${API}/pagat?mese=${selectedMese}`),
        axios.get(`${API}/pagat/dipendenti-administrativ`),
        axios.get(`${API}/config/banks`)
      ]);
      setPagat(pagatRes.data);
      setDipendenti(dipendentiRes.data);
      setBanks(banksRes.data);
    } catch (err) {
      toast.error('Gabim në ngarkimin e të dhënave');
    } finally {
      setLoading(false);
    }
  };

  const generatePagat = async () => {
    setGenerating(true);
    try {
      const res = await axios.post(`${API}/pagat/genera-mese?mese=${selectedMese}`);
      toast.success(`U gjeneruan ${res.data.created} paga të reja`);
      fetchData();
    } catch (err) {
      toast.error('Gabim në gjenerimin e pagave');
    } finally {
      setGenerating(false);
    }
  };

  const openPayDialog = (paga) => {
    setSelectedPaga(paga);
    setPayForm({
      data_pagamento: new Date().toISOString().split('T')[0],
      metodo_pagamento: 'cash',
      bank_id: ''
    });
    setShowPayDialog(true);
  };

  const markAsPaid = async () => {
    if (!selectedPaga) return;
    try {
      await axios.put(`${API}/pagat/${selectedPaga.id}`, {
        status: 'paguar',
        data_pagamento: payForm.data_pagamento,
        metodo_pagamento: payForm.metodo_pagamento,
        bank_id: payForm.metodo_pagamento === 'banke' ? payForm.bank_id : null
      });
      toast.success('Paga u shënua si e paguar');
      setShowPayDialog(false);
      fetchData();
    } catch (err) {
      toast.error('Gabim');
    }
  };

  const filteredPagat = pagat.filter(p => {
    if (filterStatus === 'all') return true;
    return p.status === filterStatus;
  });

  const totals = {
    total: pagat.reduce((sum, p) => sum + (p.stipendio || 0), 0),
    paid: pagat.filter(p => p.status === 'paguar').reduce((sum, p) => sum + (p.stipendio || 0), 0),
    unpaid: pagat.filter(p => p.status === 'pa_paguar').reduce((sum, p) => sum + (p.stipendio || 0), 0)
  };

  // Generate month options
  const monthOptions = [];
  const currentDate = new Date();
  for (let i = -6; i <= 6; i++) {
    const d = new Date(currentDate.getFullYear(), currentDate.getMonth() + i, 1);
    const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('sq-AL', { month: 'long', year: 'numeric' });
    monthOptions.push({ value: val, label });
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-orange"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-black'}`}>
            Pagat Administrative
          </h1>
          <p className={`text-sm mt-1 ${isDark ? 'text-ios-dark-text-secondary' : 'text-ios-text-secondary'}`}>
            Menaxhimi i pagave për stafin administrativ
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          {/* Month Selector */}
          <Select value={selectedMese} onValueChange={setSelectedMese}>
            <SelectTrigger className={`w-[180px] rounded-ios ${isDark ? 'bg-ios-dark-card border-ios-dark-separator' : 'bg-white border-ios-separator'}`}>
              <Calendar className="w-4 h-4 mr-2" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {monthOptions.map(m => (
                <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          
          <Button 
            onClick={generatePagat} 
            disabled={generating}
            className="bg-brand-orange hover:bg-brand-orange/90 rounded-ios"
          >
            {generating ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
            Gjenero Pagat
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className={`rounded-ios ${isDark ? 'bg-ios-dark-card border-ios-dark-separator' : 'bg-white border-ios-separator'} border`}>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className={`text-sm ${isDark ? 'text-ios-dark-text-secondary' : 'text-ios-text-secondary'}`}>Totali i Muajit</p>
                <p className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-black'}`}>€{totals.total.toLocaleString()}</p>
              </div>
              <div className={`w-12 h-12 rounded-ios flex items-center justify-center ${isDark ? 'bg-ios-blue/20' : 'bg-ios-blue/10'}`}>
                <Euro className="w-6 h-6 text-ios-blue" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className={`rounded-ios ${isDark ? 'bg-ios-dark-card border-ios-dark-separator' : 'bg-white border-ios-separator'} border`}>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className={`text-sm ${isDark ? 'text-ios-dark-text-secondary' : 'text-ios-text-secondary'}`}>Të Paguara</p>
                <p className="text-2xl font-bold text-ios-green">€{totals.paid.toLocaleString()}</p>
              </div>
              <div className={`w-12 h-12 rounded-ios flex items-center justify-center ${isDark ? 'bg-ios-green/20' : 'bg-ios-green/10'}`}>
                <CheckCircle className="w-6 h-6 text-ios-green" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className={`rounded-ios ${isDark ? 'bg-ios-dark-card border-ios-dark-separator' : 'bg-white border-ios-separator'} border`}>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className={`text-sm ${isDark ? 'text-ios-dark-text-secondary' : 'text-ios-text-secondary'}`}>Pa Paguar</p>
                <p className="text-2xl font-bold text-ios-orange">€{totals.unpaid.toLocaleString()}</p>
              </div>
              <div className={`w-12 h-12 rounded-ios flex items-center justify-center ${isDark ? 'bg-ios-orange/20' : 'bg-ios-orange/10'}`}>
                <Clock className="w-6 h-6 text-ios-orange" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex gap-2">
        <Button
          variant={filterStatus === 'all' ? 'default' : 'outline'}
          onClick={() => setFilterStatus('all')}
          className={`rounded-ios ${filterStatus === 'all' ? 'bg-brand-orange' : ''}`}
        >
          Të Gjitha ({pagat.length})
        </Button>
        <Button
          variant={filterStatus === 'pa_paguar' ? 'default' : 'outline'}
          onClick={() => setFilterStatus('pa_paguar')}
          className={`rounded-ios ${filterStatus === 'pa_paguar' ? 'bg-ios-orange' : ''}`}
        >
          Pa Paguar ({pagat.filter(p => p.status === 'pa_paguar').length})
        </Button>
        <Button
          variant={filterStatus === 'paguar' ? 'default' : 'outline'}
          onClick={() => setFilterStatus('paguar')}
          className={`rounded-ios ${filterStatus === 'paguar' ? 'bg-ios-green' : ''}`}
        >
          Të Paguara ({pagat.filter(p => p.status === 'paguar').length})
        </Button>
      </div>

      {/* Payroll List */}
      <Card className={`rounded-ios ${isDark ? 'bg-ios-dark-card border-ios-dark-separator' : 'bg-white border-ios-separator'} border`}>
        <CardHeader>
          <CardTitle className={`flex items-center gap-2 ${isDark ? 'text-white' : 'text-black'}`}>
            <Users className="w-5 h-5 text-brand-orange" />
            Lista e Pagave - {monthOptions.find(m => m.value === selectedMese)?.label}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {filteredPagat.length > 0 ? (
            <div className="space-y-3">
              {filteredPagat.map((paga) => (
                <div 
                  key={paga.id} 
                  className={`p-4 rounded-ios flex items-center justify-between ${
                    isDark ? 'bg-ios-dark-secondary-bg' : 'bg-ios-bg'
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
                      paga.status === 'paguar' 
                        ? isDark ? 'bg-ios-green/20' : 'bg-ios-green/10'
                        : isDark ? 'bg-ios-orange/20' : 'bg-ios-orange/10'
                    }`}>
                      <Users className={`w-6 h-6 ${paga.status === 'paguar' ? 'text-ios-green' : 'text-ios-orange'}`} />
                    </div>
                    <div>
                      <p className={`font-semibold ${isDark ? 'text-white' : 'text-black'}`}>
                        {paga.user_name}
                      </p>
                      <p className={`text-sm ${isDark ? 'text-ios-dark-text-secondary' : 'text-ios-text-secondary'}`}>
                        {paga.ruolo_admin}
                      </p>
                      {paga.data_pagamento && (
                        <p className="text-xs text-ios-green flex items-center gap-1 mt-1">
                          <CheckCircle className="w-3 h-3" />
                          Paguar më {paga.data_pagamento}
                          {paga.metodo_pagamento && ` • ${paga.metodo_pagamento === 'cash' ? 'Cash' : 'Bankë'}`}
                        </p>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className={`text-xl font-bold ${isDark ? 'text-white' : 'text-black'}`}>
                        €{(paga.stipendio || 0).toLocaleString()}
                      </p>
                      <Badge className={`${
                        paga.status === 'paguar' 
                          ? 'bg-ios-green/20 text-ios-green' 
                          : 'bg-ios-orange/20 text-ios-orange'
                      }`}>
                        {paga.status === 'paguar' ? 'Paguar' : 'Pa Paguar'}
                      </Badge>
                    </div>
                    
                    {paga.status === 'pa_paguar' && (
                      <Button
                        onClick={() => openPayDialog(paga)}
                        className="bg-ios-green hover:bg-ios-green/90 rounded-ios"
                      >
                        <Banknote className="w-4 h-4 mr-2" />
                        Paguaj
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12">
              <Users className={`w-16 h-16 mx-auto mb-4 ${isDark ? 'text-ios-dark-text-secondary' : 'text-ios-text-secondary'}`} />
              <p className={isDark ? 'text-ios-dark-text-secondary' : 'text-ios-text-secondary'}>
                {pagat.length === 0 
                  ? 'Asnjë pagë e gjeneruar për këtë muaj. Kliko "Gjenero Pagat" për të filluar.'
                  : 'Asnjë pagë me këtë filtër'}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Pay Dialog */}
      <Dialog open={showPayDialog} onOpenChange={setShowPayDialog}>
        <DialogContent className={`rounded-ios-xl ${isDark ? 'bg-ios-dark-card' : 'bg-white'}`}>
          <DialogHeader>
            <DialogTitle className={isDark ? 'text-white' : 'text-black'}>
              Konfirmo Pagimin
            </DialogTitle>
          </DialogHeader>
          
          {selectedPaga && (
            <div className="space-y-4 pt-4">
              <div className={`p-4 rounded-ios ${isDark ? 'bg-ios-dark-secondary-bg' : 'bg-ios-bg'}`}>
                <p className={`font-semibold ${isDark ? 'text-white' : 'text-black'}`}>
                  {selectedPaga.user_name}
                </p>
                <p className={`text-sm ${isDark ? 'text-ios-dark-text-secondary' : 'text-ios-text-secondary'}`}>
                  {selectedPaga.ruolo_admin}
                </p>
                <p className="text-2xl font-bold text-brand-orange mt-2">
                  €{(selectedPaga.stipendio || 0).toLocaleString()}
                </p>
              </div>
              
              <div>
                <Label className={isDark ? 'text-white' : 'text-black'}>Data e Pagimit</Label>
                <Input
                  type="date"
                  value={payForm.data_pagamento}
                  onChange={(e) => setPayForm(p => ({...p, data_pagamento: e.target.value}))}
                  className={`rounded-ios ${isDark ? 'bg-ios-dark-input border-ios-dark-separator' : 'bg-white border-ios-separator'}`}
                />
              </div>
              
              <div>
                <Label className={isDark ? 'text-white' : 'text-black'}>Metoda e Pagimit</Label>
                <Select value={payForm.metodo_pagamento} onValueChange={(v) => setPayForm(p => ({...p, metodo_pagamento: v}))}>
                  <SelectTrigger className={`rounded-ios ${isDark ? 'bg-ios-dark-input border-ios-dark-separator' : 'bg-white border-ios-separator'}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">
                      <div className="flex items-center gap-2">
                        <Banknote className="w-4 h-4" /> Cash
                      </div>
                    </SelectItem>
                    <SelectItem value="banke">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4" /> Bankë
                      </div>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              {payForm.metodo_pagamento === 'banke' && (
                <div>
                  <Label className={isDark ? 'text-white' : 'text-black'}>Banka</Label>
                  <Select value={payForm.bank_id} onValueChange={(v) => setPayForm(p => ({...p, bank_id: v}))}>
                    <SelectTrigger className={`rounded-ios ${isDark ? 'bg-ios-dark-input border-ios-dark-separator' : 'bg-white border-ios-separator'}`}>
                      <SelectValue placeholder="Zgjidh bankën..." />
                    </SelectTrigger>
                    <SelectContent>
                      {banks.map(b => (
                        <SelectItem key={b.id} value={b.id}>{b.nome}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              
              <div className="flex gap-3 pt-4">
                <Button variant="outline" onClick={() => setShowPayDialog(false)} className="flex-1 rounded-ios">
                  Anulo
                </Button>
                <Button onClick={markAsPaid} className="flex-1 bg-ios-green hover:bg-ios-green/90 rounded-ios">
                  <CheckCircle className="w-4 h-4 mr-2" />
                  Konfirmo Pagimin
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PagatAdministrativePage;
