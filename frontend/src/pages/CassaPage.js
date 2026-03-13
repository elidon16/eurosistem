import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { 
  Banknote, Euro, TrendingUp, TrendingDown, Plus, Trash2,
  Building, Package, Calendar, FileText, ChevronDown, ChevronUp,
  CreditCard, Wallet, Home, Check, X, BarChart3, PieChart
} from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart as RechartsPieChart, Pie, Cell
} from 'recharts';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const CassaPage = () => {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [saldo, setSaldo] = useState({ EUR: { contanti: 0, banca: 0, totale: 0 }, LEK: { contanti: 0, banca: 0, totale: 0 } });
  const [movimenti, setMovimenti] = useState([]);
  const [permute, setPermute] = useState([]);
  const [cantieri, setCantieri] = useState([]);
  const [clienti, setClienti] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  
  // Dialog states
  const [showMovimentoDialog, setShowMovimentoDialog] = useState(false);
  const [showPermutaDialog, setShowPermutaDialog] = useState(false);
  const [showVenditaDialog, setShowVenditaDialog] = useState(false);
  const [showPagamentoDialog, setShowPagamentoDialog] = useState(false);
  const [showPagaRataDialog, setShowPagaRataDialog] = useState(false);
  const [showBankDialog, setShowBankDialog] = useState(false);
  const [editingBank, setEditingBank] = useState(null);
  const [selectedPermuta, setSelectedPermuta] = useState(null);
  const [selectedProprieta, setSelectedProprieta] = useState(null);
  const [selectedRata, setSelectedRata] = useState(null);
  
  // Bank form
  const [bankForm, setBankForm] = useState({
    nome_banca: '',
    titolare: 'Euro Sistem shpk',
    iban: '',
    swift_bic: '',
    valuta: 'EUR',
    nr_conto: ''
  });
  
  // Movimento form
  const [movimentoForm, setMovimentoForm] = useState({
    tipo: 'entrata',
    importo: '',
    valuta: 'EUR',
    metodo: 'contanti',
    banca_nome: '',
    descrizione: '',
    data_movimento: format(new Date(), 'yyyy-MM-dd'),
    notes: ''
  });
  
  // Get bank names from loaded bank accounts
  const BANCHE = useMemo(() => {
    return bankAccounts.map(b => b.nome_banca);
  }, [bankAccounts]);
  
  // Permuta form
  const [permutaForm, setPermutaForm] = useState({
    cantiere_id: '',
    cliente_nome: '',
    descrizione: '',
    valore_totale: '',
    notes: '',
    proprieta: [{ tipo: 'proprieta', descrizione: '', mq: '', prezzo_mq: '', totale: '', indirizzo: '' }]
  });
  
  // Vendita form - ENHANCED with installment plan
  const [venditaForm, setVenditaForm] = useState({
    nome_acquirente: '',
    prezzo_vendita: '',
    valuta: 'EUR',
    acconto_importo: '',
    acconto_data: format(new Date(), 'yyyy-MM-dd'),
    numero_rate: 1,
    importo_rata: '',
    data_prima_rata: '',
    frequenza_rate: 'mensile',
    notes: ''
  });
  
  // Pagamento form
  const [pagamentoForm, setPagamentoForm] = useState({
    data_pagamento: format(new Date(), 'yyyy-MM-dd'),
    importo: '',
    importo_contanti: '',
    importo_banca: '',
    notes: ''
  });
  
  // Paga Rata form
  const [pagaRataForm, setPagaRataForm] = useState({
    data_pagamento: format(new Date(), 'yyyy-MM-dd'),
    metodo: 'contanti',
    banca_nome: '',
    notes: ''
  });
  
  const [exchangeRate, setExchangeRate] = useState(100);

  useEffect(() => {
    fetchData();
    fetchBankAccounts();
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
      const [saldoRes, movimentiRes, permuteRes, cantieriRes, clientiRes] = await Promise.all([
        axios.get(`${API}/cassa/saldo`),
        axios.get(`${API}/cassa/movimenti?limit=50`),
        axios.get(`${API}/permute`),
        axios.get(`${API}/cantieri`),
        axios.get(`${API}/clienti`)
      ]);
      setSaldo(saldoRes.data);
      setMovimenti(movimentiRes.data);
      setPermute(permuteRes.data);
      setCantieri(cantieriRes.data);
      setClienti(clientiRes.data);
    } catch (err) {
      console.error('Error fetching data:', err);
      toast.error(t('error'));
    } finally {
      setLoading(false);
    }
  };

  const fetchBankAccounts = async () => {
    try {
      const res = await axios.get(`${API}/config/banks`);
      setBankAccounts(res.data || []);
    } catch (err) {
      console.error('Error fetching banks:', err);
    }
  };

  const handleSaveBank = async (e) => {
    e.preventDefault();
    try {
      if (editingBank) {
        await axios.put(`${API}/config/banks/${editingBank.id}`, bankForm);
        toast.success('Banka u përditësua');
      } else {
        await axios.post(`${API}/config/banks`, bankForm);
        toast.success('Banka u shtua');
      }
      setShowBankDialog(false);
      setEditingBank(null);
      setBankForm({
        nome_banca: '',
        titolare: 'Euro Sistem shpk',
        iban: '',
        swift_bic: '',
        valuta: 'EUR',
        nr_conto: ''
      });
      fetchBankAccounts();
    } catch (err) {
      toast.error(err.response?.data?.detail);
    }
  };

  const handleDeleteBank = async (bankId) => {
    if (!window.confirm('Fshi këtë bankë?')) return;
    try {
      await axios.delete(`${API}/config/banks/${bankId}`);
      toast.success('Banka u fshi');
      fetchBankAccounts();
    } catch (err) {
      toast.error('Gabim');
    }
  };

  const openEditBank = (bank) => {
    setBankForm({
      nome_banca: bank.nome_banca,
      titolare: bank.titolare,
      iban: bank.iban,
      swift_bic: bank.swift_bic,
      valuta: bank.valuta,
      nr_conto: bank.nr_conto
    });
    setEditingBank(bank);
    setShowBankDialog(true);
  };

  // Stats
  const permuteStats = useMemo(() => {
    const totale = permute.reduce((sum, p) => sum + p.valore_totale, 0);
    const vendute = permute.flatMap(p => p.proprieta.filter(pr => pr.venduto));
    const nonVendute = permute.flatMap(p => p.proprieta.filter(pr => !pr.venduto));
    const valoreVenduto = vendute.reduce((sum, pr) => sum + (pr.prezzo_vendita || 0), 0);
    const valoreNonVenduto = nonVendute.reduce((sum, pr) => sum + pr.totale, 0);
    return { totale, vendute: vendute.length, nonVendute: nonVendute.length, valoreVenduto, valoreNonVenduto };
  }, [permute]);

  // Handlers
  const handleCreateMovimento = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API}/cassa/movimenti`, {
        ...movimentoForm,
        importo: parseFloat(movimentoForm.importo),
        banca_nome: movimentoForm.metodo === 'banca' ? movimentoForm.banca_nome : null
      });
      toast.success(t('saved_successfully'));
      setShowMovimentoDialog(false);
      setMovimentoForm({
        tipo: 'entrata',
        importo: '',
        valuta: 'EUR',
        metodo: 'contanti',
        banca_nome: '',
        descrizione: '',
        data_movimento: format(new Date(), 'yyyy-MM-dd'),
        notes: ''
      });
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const handleDeleteMovimento = async (id) => {
    if (!window.confirm(t('delete_confirm'))) return;
    try {
      await axios.delete(`${API}/cassa/movimenti/${id}`);
      toast.success(t('deleted'));
      fetchData();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const handleCreatePermuta = async (e) => {
    e.preventDefault();
    try {
      const proprieta = permutaForm.proprieta.map(p => ({
        ...p,
        mq: p.mq ? parseFloat(p.mq) : null,
        prezzo_mq: p.prezzo_mq ? parseFloat(p.prezzo_mq) : null,
        totale: parseFloat(p.totale) || 0
      }));
      
      await axios.post(`${API}/permute`, {
        ...permutaForm,
        valore_totale: parseFloat(permutaForm.valore_totale),
        proprieta
      });
      toast.success(t('saved_successfully'));
      setShowPermutaDialog(false);
      setPermutaForm({
        cantiere_id: '',
        cliente_nome: '',
        descrizione: '',
        valore_totale: '',
        notes: '',
        proprieta: [{ tipo: 'proprieta', descrizione: '', mq: '', prezzo_mq: '', totale: '', indirizzo: '' }]
      });
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const handleDeletePermuta = async (id) => {
    if (!window.confirm(t('delete_confirm'))) return;
    try {
      await axios.delete(`${API}/permute/${id}`);
      toast.success(t('deleted'));
      fetchData();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const openVenditaDialog = (permuta, prop) => {
    setSelectedPermuta(permuta);
    setSelectedProprieta(prop);
    const nextMonth = new Date();
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    setVenditaForm({
      nome_acquirente: permuta.cliente_nome,
      prezzo_vendita: prop.totale?.toString(),
      valuta: 'EUR',
      acconto_importo: '',
      acconto_data: format(new Date(), 'yyyy-MM-dd'),
      numero_rate: 12,
      importo_rata: '',
      data_prima_rata: format(nextMonth, 'yyyy-MM-dd'),
      frequenza_rate: 'mensile',
      notes: ''
    });
    setShowVenditaDialog(true);
  };

  // Auto-calculate rata when prezzo, acconto, or numero_rate changes
  const calculateImportoRata = () => {
    const prezzo = parseFloat(venditaForm.prezzo_vendita) || 0;
    const acconto = parseFloat(venditaForm.acconto_importo) || 0;
    const numRate = parseInt(venditaForm.numero_rate) || 1;
    if (numRate > 0) {
      const importoRata = (prezzo - acconto) / numRate;
      return importoRata > 0 ? importoRata.toFixed(2) : '0.00';
    }
    return '0.00';
  };

  const handleRegistraVendita = async (e) => {
    e.preventDefault();
    try {
      const numRate = parseInt(venditaForm.numero_rate) || 0;
      const prezzoVendita = parseFloat(venditaForm.prezzo_vendita) || 0;
      const accontoImporto = parseFloat(venditaForm.acconto_importo) || 0;
      const importoRata = parseFloat(venditaForm.importo_rata) || ((prezzoVendita - accontoImporto) / (numRate || 1));
      
      // Use the new endpoint with installment plan
      await axios.put(`${API}/permute/${selectedPermuta.id}/proprieta/${selectedProprieta.id}/vendita-rate`, {
        nome_acquirente: venditaForm.nome_acquirente,
        prezzo_vendita: prezzoVendita,
        valuta: venditaForm.valuta,
        acconto_importo: accontoImporto,
        acconto_data: accontoImporto > 0 ? venditaForm.acconto_data : null,
        numero_rate: numRate,
        importo_rata: importoRata,
        data_prima_rata: numRate > 0 ? venditaForm.data_prima_rata : null,
        frequenza_rate: venditaForm.frequenza_rate,
        notes: venditaForm.notes
      });
      toast.success('Vendita registrata con piano rate');
      setShowVenditaDialog(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const openPagamentoDialog = (permuta, prop) => {
    setSelectedPermuta(permuta);
    setSelectedProprieta(prop);
    setPagamentoForm({
      data_pagamento: format(new Date(), 'yyyy-MM-dd'),
      importo: '',
      importo_contanti: '',
      importo_banca: '',
      notes: ''
    });
    setShowPagamentoDialog(true);
  };

  const handleAddPagamento = async (e) => {
    e.preventDefault();
    try {
      const importoContanti = parseFloat(pagamentoForm.importo_contanti) || 0;
      const importoBanca = parseFloat(pagamentoForm.importo_banca) || 0;
      
      await axios.post(`${API}/permute/${selectedPermuta.id}/proprieta/${selectedProprieta.id}/pagamenti`, {
        data_pagamento: pagamentoForm.data_pagamento,
        importo: importoContanti + importoBanca,
        importo_contanti: importoContanti,
        importo_banca: importoBanca,
        notes: pagamentoForm.notes
      });
      toast.success(t('saved_successfully'));
      setShowPagamentoDialog(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  // Open paga rata dialog
  const openPagaRataDialog = (permuta, prop, rata) => {
    setSelectedPermuta(permuta);
    setSelectedProprieta(prop);
    setSelectedRata(rata);
    setPagaRataForm({
      data_pagamento: format(new Date(), 'yyyy-MM-dd'),
      metodo: 'contanti',
      banca_nome: '',
      notes: ''
    });
    setShowPagaRataDialog(true);
  };

  // Handle paga rata
  const handlePagaRata = async (e) => {
    e.preventDefault();
    try {
      await axios.put(
        `${API}/permute/${selectedPermuta.id}/proprieta/${selectedProprieta.id}/rate/${selectedRata.id}/paga`,
        {
          data_pagamento: pagaRataForm.data_pagamento,
          metodo: pagaRataForm.metodo,
          banca_nome: pagaRataForm.metodo === 'banca' ? pagaRataForm.banca_nome : null,
          notes: pagaRataForm.notes
        }
      );
      toast.success(t('rata_paid') || `Rata ${selectedRata.numero_rata} u shënua si e paguar dhe u regjistrua në arkë`);
      setShowPagaRataDialog(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const addProprietaRow = () => {
    setPermutaForm(prev => ({
      ...prev,
      proprieta: [...prev.proprieta, { tipo: 'proprieta', descrizione: '', mq: '', prezzo_mq: '', totale: '', indirizzo: '' }]
    }));
  };

  const updateProprietaRow = (index, field, value) => {
    setPermutaForm(prev => {
      const newProprieta = [...prev.proprieta];
      newProprieta[index] = { ...newProprieta[index], [field]: value };
      
      // Auto-calculate total if mq and prezzo_mq are filled
      if ((field === 'mq' || field === 'prezzo_mq') && newProprieta[index].mq && newProprieta[index].prezzo_mq) {
        newProprieta[index].totale = (parseFloat(newProprieta[index].mq) * parseFloat(newProprieta[index].prezzo_mq)).toFixed(2);
      }
      
      return { ...prev, proprieta: newProprieta };
    });
  };

  const removeProprietaRow = (index) => {
    setPermutaForm(prev => ({
      ...prev,
      proprieta: prev.proprieta.filter((_, i) => i !== index)
    }));
  };

  // Calculate total pagato for a property
  const getTotalePagato = (prop) => {
    return (prop.pagamenti || []).reduce((sum, p) => sum + p.importo, 0);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="cassa-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">
            {t('cassa_title')}
          </h1>
          <p className="font-manrope text-slate-500">{t('cassa')}, Lek & {t('permute')}</p>
        </div>
      </div>

      {/* Saldo Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* EUR Cash */}
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 uppercase">{t('cassa_eur')} - {t('contanti')}</p>
                <p className="font-barlow text-2xl font-bold text-green-600">
                  €{saldo.EUR.contanti.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
                </p>
              </div>
              <div className="w-12 h-12 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center">
                <Wallet className="w-6 h-6 text-green-600" />
              </div>
            </div>
          </CardContent>
        </Card>
        
        {/* EUR Bank Total */}
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 uppercase">{t('cassa_eur')} - {t('banca')} (Totale)</p>
                <p className="font-barlow text-2xl font-bold text-blue-600">
                  €{saldo.EUR.banca.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
                </p>
              </div>
              <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center">
                <CreditCard className="w-6 h-6 text-blue-600" />
              </div>
            </div>
          </CardContent>
        </Card>
        
        {/* EUR Klering */}
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 uppercase">{t('cassa_eur')} - KLERING</p>
                <p className="font-barlow text-2xl font-bold text-cyan-600">
                  €{(saldo.EUR.klering || 0).toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
                </p>
              </div>
              <div className="w-12 h-12 bg-cyan-100 dark:bg-cyan-900/30 rounded-full flex items-center justify-center">
                <TrendingUp className="w-6 h-6 text-cyan-600" />
              </div>
            </div>
          </CardContent>
        </Card>
        
        {/* LEK Cash */}
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 uppercase">{t('cassa_lek')} - {t('contanti')}</p>
                <p className="font-barlow text-2xl font-bold text-amber-600">
                  L{saldo.LEK.contanti.toLocaleString('sq-AL', { minimumFractionDigits: 0 })}
                </p>
              </div>
              <div className="w-12 h-12 bg-amber-100 dark:bg-amber-900/30 rounded-full flex items-center justify-center">
                <Banknote className="w-6 h-6 text-amber-600" />
              </div>
            </div>
          </CardContent>
        </Card>
        
        {/* LEK Bank Total */}
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 uppercase">{t('cassa_lek')} - {t('banca')} (Totale)</p>
                <p className="font-barlow text-2xl font-bold text-purple-600">
                  L{saldo.LEK.banca.toLocaleString('sq-AL', { minimumFractionDigits: 0 })}
                </p>
              </div>
              <div className="w-12 h-12 bg-purple-100 dark:bg-purple-900/30 rounded-full flex items-center justify-center">
                <CreditCard className="w-6 h-6 text-purple-600" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bank Details Cards */}
      {(saldo.EUR?.banche || saldo.LEK?.banche) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* EUR Banks */}
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-sm">
            <CardHeader className="pb-2">
              <CardTitle className="font-barlow text-base uppercase flex items-center gap-2">
                <Euro className="w-4 h-4" />
                Balanca Bankave (EUR)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {BANCHE.map(banca => {
                  const balance = saldo.EUR?.banche?.[banca] || 0;
                  return (
                    <div key={banca} className="flex justify-between items-center p-2 bg-slate-50 dark:bg-slate-800 rounded">
                      <span className="text-sm">{banca}</span>
                      <span className={`font-barlow font-bold ${balance >= 0 ? 'text-blue-600' : 'text-red-600'}`}>
                        €{balance.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
          
          {/* LEK Banks */}
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-sm">
            <CardHeader className="pb-2">
              <CardTitle className="font-barlow text-base uppercase flex items-center gap-2">
                <Banknote className="w-4 h-4" />
                Balanca Bankave (LEK)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {BANCHE.map(banca => {
                  const balance = saldo.LEK?.banche?.[banca] || 0;
                  return (
                    <div key={banca} className="flex justify-between items-center p-2 bg-slate-50 dark:bg-slate-800 rounded">
                      <span className="text-sm">{banca}</span>
                      <span className={`font-barlow font-bold ${balance >= 0 ? 'text-purple-600' : 'text-red-600'}`}>
                        L{balance.toLocaleString('sq-AL', { minimumFractionDigits: 0 })}
                      </span>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tabs */}
      <Tabs defaultValue="movimenti" className="w-full">
        <TabsList className="grid w-full grid-cols-4 mb-4">
          <TabsTrigger value="movimenti" className="font-barlow uppercase text-xs md:text-sm" data-testid="tab-movimenti">
            <Banknote className="w-4 h-4 mr-1 md:mr-2" />
            <span className="hidden sm:inline">{t('movimenti')}</span>
            <span className="sm:hidden">Lëvizje</span>
          </TabsTrigger>
          <TabsTrigger value="banche" className="font-barlow uppercase text-xs md:text-sm" data-testid="tab-banche">
            <CreditCard className="w-4 h-4 mr-1 md:mr-2" />
            <span className="hidden sm:inline">Bankat</span>
            <span className="sm:hidden">Banka</span>
          </TabsTrigger>
          <TabsTrigger value="permute" className="font-barlow uppercase text-xs md:text-sm" data-testid="tab-permute">
            <Home className="w-4 h-4 mr-1 md:mr-2" />
            <span className="hidden sm:inline">{t('permute')}</span>
            <span className="sm:hidden">Përm.</span>
          </TabsTrigger>
          <TabsTrigger value="report" className="font-barlow uppercase text-xs md:text-sm" data-testid="tab-report">
            <BarChart3 className="w-4 h-4 mr-1 md:mr-2" />
            <span className="hidden sm:inline">{t('report')}</span>
            <span className="sm:hidden">Rap.</span>
          </TabsTrigger>
        </TabsList>

        {/* Banche Tab */}
        <TabsContent value="banche">
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-sm">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="font-barlow uppercase">Llogaritë Bankare</CardTitle>
              <Dialog open={showBankDialog} onOpenChange={setShowBankDialog}>
                <DialogTrigger asChild>
                  <Button 
                    type="button"
                    onClick={() => {
                      setBankForm({
                        nome_banca: '',
                        titolare: 'Euro Sistem shpk',
                        iban: '',
                        swift_bic: '',
                        valuta: 'EUR',
                        nr_conto: ''
                      });
                      setEditingBank(null);
                    }}
                    className="bg-brand-blue hover:bg-brand-blue/90"
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Shto Bankë
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle className="font-barlow uppercase">
                      {editingBank ? 'Ndrysho Llogarinë Bankare' : 'Shto Llogari Bankare të Re'}
                    </DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleSaveBank} className="space-y-4 pt-4">
                    <div>
                      <Label>Emri i Bankës *</Label>
                      <Input
                        value={bankForm.nome_banca}
                        onChange={(e) => setBankForm(prev => ({ ...prev, nome_banca: e.target.value }))}
                        placeholder="P.sh. OTP Bank"
                        required
                      />
                    </div>
                    
                    <div>
                      <Label>Titullari</Label>
                      <Input
                        value={bankForm.titolare}
                        onChange={(e) => setBankForm(prev => ({ ...prev, titolare: e.target.value }))}
                        placeholder="Euro Sistem shpk"
                      />
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>Valuta *</Label>
                        <Select value={bankForm.valuta} onValueChange={(v) => setBankForm(prev => ({ ...prev, valuta: v }))}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="EUR">EUR (Euro)</SelectItem>
                            <SelectItem value="LEK">LEK (Lekë)</SelectItem>
                            <SelectItem value="USD">USD (Dollarë)</SelectItem>
                            <SelectItem value="GBP">GBP (Stërlinë)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>Nr. Llogari</Label>
                        <Input
                          value={bankForm.nr_conto}
                          onChange={(e) => setBankForm(prev => ({ ...prev, nr_conto: e.target.value }))}
                          placeholder="Nr. llogarisë"
                        />
                      </div>
                    </div>
                    
                    <div>
                      <Label>IBAN</Label>
                      <Input
                        value={bankForm.iban}
                        onChange={(e) => setBankForm(prev => ({ ...prev, iban: e.target.value }))}
                        placeholder="AL00 0000 0000 0000 0000 0000 0000"
                        className="font-mono"
                      />
                    </div>
                    
                    <div>
                      <Label>SWIFT/BIC</Label>
                      <Input
                        value={bankForm.swift_bic}
                        onChange={(e) => setBankForm(prev => ({ ...prev, swift_bic: e.target.value }))}
                        placeholder="P.sh. OTPVAALX"
                      />
                    </div>
                    
                    <div className="flex justify-end gap-3 pt-4">
                      <Button type="button" variant="outline" onClick={() => setShowBankDialog(false)}>
                        Anulo
                      </Button>
                      <Button type="submit" className="bg-brand-blue hover:bg-brand-blue/90">
                        {editingBank ? 'Ruaj Ndryshimet' : 'Shto Bankën'}
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent>
              {bankAccounts.length === 0 ? (
                <div className="text-center py-12 text-slate-500">
                  <CreditCard className="w-12 h-12 mx-auto mb-4 opacity-30" />
                  <p>Asnjë llogari bankare e regjistruar</p>
                  <Button 
                    variant="outline" 
                    className="mt-4"
                    onClick={() => setShowBankDialog(true)}
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Shto llogarinë e parë
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  {bankAccounts.map((bank) => (
                    <div 
                      key={bank.id}
                      className="p-4 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <CreditCard className="w-5 h-5 text-brand-blue" />
                            <h3 className="font-bold text-lg">{bank.nome_banca}</h3>
                            <Badge variant={bank.valuta === 'EUR' ? 'default' : 'secondary'}>
                              {bank.valuta}
                            </Badge>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
                            <div>
                              <span className="text-slate-500">Titullari: </span>
                              <span className="font-medium">{bank.titolare}</span>
                            </div>
                            {bank.iban && (
                              <div>
                                <span className="text-slate-500">IBAN: </span>
                                <span className="font-mono text-xs">{bank.iban}</span>
                              </div>
                            )}
                            {bank.swift_bic && (
                              <div>
                                <span className="text-slate-500">SWIFT/BIC: </span>
                                <span className="font-mono">{bank.swift_bic}</span>
                              </div>
                            )}
                            {bank.nr_conto && (
                              <div>
                                <span className="text-slate-500">Nr. Llogari: </span>
                                <span className="font-mono">{bank.nr_conto}</span>
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button 
                            type="button"
                            variant="ghost" 
                            size="sm" 
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              console.log('Ndrysho clicked for bank:', bank.nome_banca);
                              openEditBank(bank);
                            }}
                          >
                            Ndrysho
                          </Button>
                          <Button 
                            type="button"
                            variant="ghost" 
                            size="sm" 
                            className="text-red-500" 
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleDeleteBank(bank.id);
                            }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Movimenti Tab */}
        <TabsContent value="movimenti">
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-sm">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="font-barlow uppercase">{t('movimenti')}</CardTitle>
              <Dialog open={showMovimentoDialog} onOpenChange={setShowMovimentoDialog}>
                <DialogTrigger asChild>
                  <Button className="bg-brand-blue hover:bg-brand-blue/90" data-testid="add-movimento-btn">
                    <Plus className="w-4 h-4 mr-2" />
                    {t('nuovo_movimento')}
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle className="font-barlow uppercase">{t('nuovo_movimento')}</DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleCreateMovimento} className="space-y-4 pt-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>{t('tipo_movimento')}</Label>
                        <Select value={movimentoForm.tipo} onValueChange={(v) => setMovimentoForm(prev => ({ ...prev, tipo: v }))}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="entrata">{t('entrata')}</SelectItem>
                            <SelectItem value="uscita">{t('uscita')}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>{t('importo')}</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={movimentoForm.importo}
                          onChange={(e) => setMovimentoForm(prev => ({ ...prev, importo: e.target.value }))}
                          required
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>{t('currency')}</Label>
                        <Select value={movimentoForm.valuta} onValueChange={(v) => setMovimentoForm(prev => ({ ...prev, valuta: v }))}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="EUR">EUR (€)</SelectItem>
                            <SelectItem value="LEK">LEK (L)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>{t('metodo_pagamento')}</Label>
                        <Select value={movimentoForm.metodo} onValueChange={(v) => setMovimentoForm(prev => ({ ...prev, metodo: v, banca_nome: '' }))}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="contanti">{t('contanti')}</SelectItem>
                            <SelectItem value="banca">{t('banca')}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    {movimentoForm.metodo === 'banca' && (
                      <div>
                        <Label>{t('select_bank')}</Label>
                        <Select value={movimentoForm.banca_nome} onValueChange={(v) => setMovimentoForm(prev => ({ ...prev, banca_nome: v }))}>
                          <SelectTrigger><SelectValue placeholder={t('select_bank')} /></SelectTrigger>
                          <SelectContent>
                            {BANCHE.map(banca => (
                              <SelectItem key={banca} value={banca}>{banca}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    <div>
                      <Label>{t('descrizione_movimento')}</Label>
                      <Input
                        value={movimentoForm.descrizione}
                        onChange={(e) => setMovimentoForm(prev => ({ ...prev, descrizione: e.target.value }))}
                        required
                      />
                    </div>
                    <div>
                      <Label>{t('data_movimento')}</Label>
                      <Input
                        type="date"
                        value={movimentoForm.data_movimento}
                        onChange={(e) => setMovimentoForm(prev => ({ ...prev, data_movimento: e.target.value }))}
                      />
                    </div>
                    <div>
                      <Label>{t('notes')}</Label>
                      <Textarea
                        value={movimentoForm.notes}
                        onChange={(e) => setMovimentoForm(prev => ({ ...prev, notes: e.target.value }))}
                        rows={2}
                      />
                    </div>
                    <div className="flex justify-end gap-3 pt-4">
                      <Button type="button" variant="outline" onClick={() => setShowMovimentoDialog(false)}>
                        {t('cancel')}
                      </Button>
                      <Button type="submit" className="bg-brand-blue hover:bg-brand-blue/90">
                        {t('save')}
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent>
              {movimenti.length === 0 ? (
                <div className="text-center py-8 text-slate-500">
                  <Banknote className="w-12 h-12 mx-auto text-slate-300 mb-2" />
                  <p>{t('no_data')}</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {movimenti.map((mov) => (
                    <div
                      key={mov.id}
                      className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-sm"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          mov.tipo === 'entrata' ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'
                        }`}>
                          {mov.tipo === 'entrata' ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />}
                        </div>
                        <div>
                          <p className="font-medium">{mov.descrizione}</p>
                          <p className="text-xs text-slate-500">
                            {mov.data_movimento} | {mov.metodo === 'contanti' ? t('contanti') : t('banca')}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <p className={`font-barlow text-lg font-bold ${
                          mov.tipo === 'entrata' ? 'text-green-600' : 'text-red-600'
                        }`}>
                          {mov.tipo === 'entrata' ? '+' : '-'}
                          {mov.valuta === 'EUR' ? '€' : 'L'}{mov.importo.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
                        </p>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-red-500"
                          onClick={() => handleDeleteMovimento(mov.id)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Permute Tab */}
        <TabsContent value="permute">
          {/* Stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-sm">
              <CardContent className="p-4">
                <p className="text-xs text-slate-500 uppercase">{t('valore_totale')}</p>
                <p className="font-barlow text-2xl font-bold">€{permuteStats.totale.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}</p>
              </CardContent>
            </Card>
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-sm">
              <CardContent className="p-4">
                <p className="text-xs text-slate-500 uppercase">{t('venduto')}</p>
                <p className="font-barlow text-2xl font-bold text-green-600">
                  {permuteStats.vendute} ({t('proprieta')})
                </p>
                <p className="text-sm text-slate-500">€{permuteStats.valoreVenduto.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}</p>
              </CardContent>
            </Card>
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-sm">
              <CardContent className="p-4">
                <p className="text-xs text-slate-500 uppercase">{t('non_venduto')}</p>
                <p className="font-barlow text-2xl font-bold text-amber-600">
                  {permuteStats.nonVendute} ({t('proprieta')})
                </p>
                <p className="text-sm text-slate-500">€{permuteStats.valoreNonVenduto.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}</p>
              </CardContent>
            </Card>
          </div>

          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-sm">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="font-barlow uppercase">{t('permute')}</CardTitle>
              <Dialog open={showPermutaDialog} onOpenChange={setShowPermutaDialog}>
                <DialogTrigger asChild>
                  <Button className="bg-brand-blue hover:bg-brand-blue/90" data-testid="add-permuta-btn">
                    <Plus className="w-4 h-4 mr-2" />
                    {t('nuova_permuta')}
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle className="font-barlow uppercase">{t('nuova_permuta')}</DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleCreatePermuta} className="space-y-4 pt-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>{t('cantiere')}</Label>
                        <Select value={permutaForm.cantiere_id} onValueChange={(v) => setPermutaForm(prev => ({ ...prev, cantiere_id: v }))}>
                          <SelectTrigger><SelectValue placeholder={t('select')} /></SelectTrigger>
                          <SelectContent>
                            {cantieri.map(c => (
                              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>{t('client_name')}</Label>
                        <Input
                          value={permutaForm.cliente_nome}
                          onChange={(e) => setPermutaForm(prev => ({ ...prev, cliente_nome: e.target.value }))}
                          required
                        />
                      </div>
                    </div>
                    <div>
                      <Label>{t('description')}</Label>
                      <Input
                        value={permutaForm.descrizione}
                        onChange={(e) => setPermutaForm(prev => ({ ...prev, descrizione: e.target.value }))}
                        required
                      />
                    </div>
                    <div>
                      <Label>{t('valore_totale')}</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={permutaForm.valore_totale}
                        onChange={(e) => setPermutaForm(prev => ({ ...prev, valore_totale: e.target.value }))}
                        required
                      />
                    </div>
                    
                    {/* Proprietà */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <Label className="text-base font-semibold">{t('proprieta')} / {t('materiale')}</Label>
                        <Button type="button" size="sm" variant="outline" onClick={addProprietaRow}>
                          <Plus className="w-4 h-4 mr-1" /> {t('add')}
                        </Button>
                      </div>
                      <div className="space-y-3">
                        {permutaForm.proprieta.map((prop, idx) => (
                          <div key={idx} className="p-3 bg-slate-50 dark:bg-slate-800 rounded-sm space-y-3">
                            <div className="flex items-center justify-between">
                              <Select value={prop.tipo} onValueChange={(v) => updateProprietaRow(idx, 'tipo', v)}>
                                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="proprieta">{t('proprieta')}</SelectItem>
                                  <SelectItem value="materiale">{t('materiale')}</SelectItem>
                                </SelectContent>
                              </Select>
                              {permutaForm.proprieta.length > 1 && (
                                <Button type="button" size="sm" variant="ghost" className="text-red-500" onClick={() => removeProprietaRow(idx)}>
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              )}
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <Input
                                placeholder={t('description')}
                                value={prop.descrizione}
                                onChange={(e) => updateProprietaRow(idx, 'descrizione', e.target.value)}
                              />
                              <Input
                                placeholder={t('address')}
                                value={prop.indirizzo}
                                onChange={(e) => updateProprietaRow(idx, 'indirizzo', e.target.value)}
                              />
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              <Input
                                type="number"
                                step="0.01"
                                placeholder={t('mq')}
                                value={prop.mq}
                                onChange={(e) => updateProprietaRow(idx, 'mq', e.target.value)}
                              />
                              <Input
                                type="number"
                                step="0.01"
                                placeholder={t('prezzo_mq')}
                                value={prop.prezzo_mq}
                                onChange={(e) => updateProprietaRow(idx, 'prezzo_mq', e.target.value)}
                              />
                              <Input
                                type="number"
                                step="0.01"
                                placeholder={t('total')}
                                value={prop.totale}
                                onChange={(e) => updateProprietaRow(idx, 'totale', e.target.value)}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    
                    <div>
                      <Label>{t('notes')}</Label>
                      <Textarea
                        value={permutaForm.notes}
                        onChange={(e) => setPermutaForm(prev => ({ ...prev, notes: e.target.value }))}
                        rows={2}
                      />
                    </div>
                    
                    <div className="flex justify-end gap-3 pt-4">
                      <Button type="button" variant="outline" onClick={() => setShowPermutaDialog(false)}>
                        {t('cancel')}
                      </Button>
                      <Button type="submit" className="bg-brand-blue hover:bg-brand-blue/90">
                        {t('save')}
                      </Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent>
              {permute.length === 0 ? (
                <div className="text-center py-8 text-slate-500">
                  <Home className="w-12 h-12 mx-auto text-slate-300 mb-2" />
                  <p>{t('no_data')}</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {permute.map((perm) => (
                    <PermutaCard
                      key={perm.id}
                      permuta={perm}
                      t={t}
                      onDelete={() => handleDeletePermuta(perm.id)}
                      onVendita={openVenditaDialog}
                      onPagamento={openPagamentoDialog}
                      onPagaRata={openPagaRataDialog}
                      getTotalePagato={getTotalePagato}
                    />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Report Tab */}
        <TabsContent value="report">
          <CassaReportTab t={t} />
        </TabsContent>
      </Tabs>

      {/* Vendita Dialog - ENHANCED with installment plan */}
      <Dialog open={showVenditaDialog} onOpenChange={setShowVenditaDialog}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-barlow uppercase">Registra Vendita Appartamento</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRegistraVendita} className="space-y-4 pt-4">
            {/* Proprietà info */}
            {selectedProprieta && (
              <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-sm">
                <p className="text-sm text-slate-500">Proprietà:</p>
                <p className="font-medium">{selectedProprieta.descrizione}</p>
                {selectedProprieta.indirizzo && (
                  <p className="text-sm text-slate-500">{selectedProprieta.indirizzo}</p>
                )}
              </div>
            )}
            
            {/* Acquirente */}
            <div>
              <Label>{t('buyer_name')} *</Label>
              <Input
                value={venditaForm.nome_acquirente}
                onChange={(e) => setVenditaForm(prev => ({ ...prev, nome_acquirente: e.target.value }))}
                placeholder="Mario Rossi"
                required
              />
            </div>
            
            {/* Prezzo e Valuta */}
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <Label>{t('total_sale_price')} *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={venditaForm.prezzo_vendita}
                  onChange={(e) => setVenditaForm(prev => ({ ...prev, prezzo_vendita: e.target.value }))}
                  required
                />
              </div>
              <div>
                <Label>{t('currency')}</Label>
                <Select value={venditaForm.valuta} onValueChange={(v) => setVenditaForm(prev => ({ ...prev, valuta: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EUR">EUR</SelectItem>
                    <SelectItem value="LEK">LEK</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            
            {/* Acconto */}
            <div className="p-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-sm">
              <p className="text-sm font-medium text-green-700 dark:text-green-400 mb-2">{t('initial_deposit')}</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>{t('deposit_amount')}</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={venditaForm.acconto_importo}
                    onChange={(e) => setVenditaForm(prev => ({ ...prev, acconto_importo: e.target.value }))}
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <Label>{t('deposit_date')}</Label>
                  <Input
                    type="date"
                    value={venditaForm.acconto_data}
                    onChange={(e) => setVenditaForm(prev => ({ ...prev, acconto_data: e.target.value }))}
                  />
                </div>
              </div>
              {parseFloat(venditaForm.acconto_importo) > 0 && (
                <p className="text-xs text-green-600 mt-2">
                  L'acconto verrà registrato immediatamente in cassa
                </p>
              )}
            </div>
            
            {/* Rate */}
            <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-sm">
              <p className="text-sm font-medium text-blue-700 dark:text-blue-400 mb-2">Plani i Kësteve</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Numri i Kësteve</Label>
                  <Input
                    type="number"
                    min="0"
                    value={venditaForm.numero_rate}
                    onChange={(e) => setVenditaForm(prev => ({ ...prev, numero_rate: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Frekuenca</Label>
                  <Select value={venditaForm.frequenza_rate} onValueChange={(v) => setVenditaForm(prev => ({ ...prev, frequenza_rate: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="mensile">Mujore</SelectItem>
                      <SelectItem value="bimestrale">Dymujore</SelectItem>
                      <SelectItem value="trimestrale">Tremujore</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 mt-3">
                <div>
                  <Label>Data e Këstit të Parë</Label>
                  <Input
                    type="date"
                    value={venditaForm.data_prima_rata}
                    onChange={(e) => setVenditaForm(prev => ({ ...prev, data_prima_rata: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>{t('installment_amount')}</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={venditaForm.importo_rata || calculateImportoRata()}
                    onChange={(e) => setVenditaForm(prev => ({ ...prev, importo_rata: e.target.value }))}
                    placeholder={calculateImportoRata()}
                  />
                </div>
              </div>
              {parseInt(venditaForm.numero_rate) > 0 && (
                <p className="text-xs text-blue-600 mt-2">
                  {parseInt(venditaForm.numero_rate)} {t('installments')} {t('of')} {venditaForm.valuta} {calculateImportoRata()} {t('each')}
                </p>
              )}
            </div>
            
            {/* Summary */}
            <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-sm">
              <p className="text-sm font-medium mb-2">{t('summary')}</p>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <span>Çmimi Total:</span>
                <span className="text-right font-medium">{venditaForm.valuta} {parseFloat(venditaForm.prezzo_vendita || 0).toLocaleString('sq-AL', { minimumFractionDigits: 2 })}</span>
                <span>Paradhënie:</span>
                <span className="text-right text-green-600">- {venditaForm.valuta} {parseFloat(venditaForm.acconto_importo || 0).toLocaleString('sq-AL', { minimumFractionDigits: 2 })}</span>
                <span className="font-medium">Për këste:</span>
                <span className="text-right font-medium">{venditaForm.valuta} {((parseFloat(venditaForm.prezzo_vendita) || 0) - (parseFloat(venditaForm.acconto_importo) || 0)).toLocaleString('sq-AL', { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
            
            {/* Notes */}
            <div>
              <Label>Shënime</Label>
              <Input
                value={venditaForm.notes}
                onChange={(e) => setVenditaForm(prev => ({ ...prev, notes: e.target.value }))}
                placeholder="Shënime opsionale..."
              />
            </div>
            
            <div className="flex justify-end gap-3 pt-4">
              <Button type="button" variant="outline" onClick={() => setShowVenditaDialog(false)}>
                {t('cancel')}
              </Button>
              <Button type="submit" className="bg-green-600 hover:bg-green-700">
                Registra Vendita
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Pagamento Dialog */}
      <Dialog open={showPagamentoDialog} onOpenChange={setShowPagamentoDialog}>
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-barlow uppercase">{t('nuovo_pagamento')}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddPagamento} className="space-y-4 pt-4">
            <div>
              <Label>{t('data_pagamento')}</Label>
              <Input
                type="date"
                value={pagamentoForm.data_pagamento}
                onChange={(e) => setPagamentoForm(prev => ({ ...prev, data_pagamento: e.target.value }))}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>{t('importo_contanti')}</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={pagamentoForm.importo_contanti}
                  onChange={(e) => setPagamentoForm(prev => ({ ...prev, importo_contanti: e.target.value }))}
                  placeholder="0.00"
                />
              </div>
              <div>
                <Label>{t('importo_banca')}</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={pagamentoForm.importo_banca}
                  onChange={(e) => setPagamentoForm(prev => ({ ...prev, importo_banca: e.target.value }))}
                  placeholder="0.00"
                />
              </div>
            </div>
            <div>
              <Label>{t('notes')}</Label>
              <Input
                value={pagamentoForm.notes}
                onChange={(e) => setPagamentoForm(prev => ({ ...prev, notes: e.target.value }))}
              />
            </div>
            <div className="flex justify-end gap-3 pt-4">
              <Button type="button" variant="outline" onClick={() => setShowPagamentoDialog(false)}>
                {t('cancel')}
              </Button>
              <Button type="submit" className="bg-brand-blue hover:bg-brand-blue/90">
                {t('save')}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Paga Rata Dialog */}
      <Dialog open={showPagaRataDialog} onOpenChange={setShowPagaRataDialog}>
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-barlow uppercase">Segna Rata come Pagata</DialogTitle>
          </DialogHeader>
          {selectedRata && selectedProprieta && (
            <form onSubmit={handlePagaRata} className="space-y-4 pt-4">
              {/* Rata info */}
              <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-sm">
                <div className="flex justify-between items-center">
                  <span className="text-sm">Rata {selectedRata.numero_rata} di {selectedProprieta.numero_rate}</span>
                  <span className="font-bold">{selectedProprieta.valuta} {selectedRata.importo?.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}</span>
                </div>
                <p className="text-sm text-slate-500 mt-1">
                  {selectedProprieta.indirizzo || selectedProprieta.descrizione} - {selectedProprieta.nome_acquirente}
                </p>
                <p className="text-xs text-slate-400">Skadon: {selectedRata.data_scadenza}</p>
              </div>
              
              <div>
                <Label>Data e Pagesës</Label>
                <Input
                  type="date"
                  value={pagaRataForm.data_pagamento}
                  onChange={(e) => setPagaRataForm(prev => ({ ...prev, data_pagamento: e.target.value }))}
                  required
                />
              </div>
              
              <div>
                <Label>Mënyra e Pagesës</Label>
                <Select value={pagaRataForm.metodo} onValueChange={(v) => setPagaRataForm(prev => ({ ...prev, metodo: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="contanti">Cash</SelectItem>
                    <SelectItem value="banca">Transfertë Bankare</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              {pagaRataForm.metodo === 'banca' && (
                <div>
                  <Label>Banca</Label>
                  <Select value={pagaRataForm.banca_nome} onValueChange={(v) => setPagaRataForm(prev => ({ ...prev, banca_nome: v }))}>
                    <SelectTrigger><SelectValue placeholder={t('select_bank')} /></SelectTrigger>
                    <SelectContent>
                      {BANCHE.map(b => (
                        <SelectItem key={b} value={b}>{b}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              
              <div>
                <Label>Shënime</Label>
                <Input
                  value={pagaRataForm.notes}
                  onChange={(e) => setPagaRataForm(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder="Shënime opsionale..."
                />
              </div>
              
              <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-sm p-3">
                <p className="text-sm text-green-700 dark:text-green-400">
                  <Check className="w-4 h-4 inline mr-1" />
                  L'importo verrà registrato automaticamente in Cassa come entrata
                </p>
              </div>
              
              <div className="flex justify-end gap-3 pt-4">
                <Button type="button" variant="outline" onClick={() => setShowPagaRataDialog(false)}>
                  {t('cancel')}
                </Button>
                <Button type="submit" className="bg-green-600 hover:bg-green-700">
                  <Check className="w-4 h-4 mr-2" />
                  Segna come Pagata
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

// Permuta Card Component
const PermutaCard = ({ permuta, t, onDelete, onVendita, onPagamento, onPagaRata, getTotalePagato }) => {
  const [expanded, setExpanded] = useState(false);
  
  // Helper to determine rata status
  const getRataStatus = (rata) => {
    if (rata.pagata) return 'pagata';
    if (!rata.data_scadenza) return 'pending';
    const today = new Date().toISOString().split('T')[0];
    const scadenza = rata.data_scadenza;
    if (scadenza < today) return 'in_ritardo';
    // Check if within 7 days
    const daysUntil = Math.ceil((new Date(scadenza) - new Date()) / (1000 * 60 * 60 * 24));
    if (daysUntil <= 7) return 'in_scadenza';
    return 'pending';
  };
  
  const getRataStatusBadge = (status) => {
    switch (status) {
      case 'pagata':
        return <Badge className="bg-green-500 text-white"><Check className="w-3 h-3 mr-1" />Pagata</Badge>;
      case 'in_ritardo':
        return <Badge className="bg-red-500 text-white">In Ritardo</Badge>;
      case 'in_scadenza':
        return <Badge className="bg-amber-500 text-white">Në Skadim</Badge>;
      default:
        return <Badge variant="outline">Da Pagare</Badge>;
    }
  };
  
  return (
    <div className="border border-slate-200 dark:border-slate-700 rounded-sm overflow-hidden">
      {/* Header */}
      <div
        className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800 cursor-pointer"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-brand-blue/10 rounded-full flex items-center justify-center">
            <Home className="w-5 h-5 text-brand-blue" />
          </div>
          <div>
            <p className="font-medium">{permuta.cliente_nome}</p>
            <p className="text-sm text-slate-500">{permuta.descrizione}</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="font-barlow text-lg font-bold">€{permuta.valore_totale.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}</p>
            <p className="text-xs text-slate-500">{permuta.proprieta.length} {t('proprieta')}</p>
          </div>
          {expanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
        </div>
      </div>
      
      {/* Expanded Content */}
      {expanded && (
        <div className="p-4 space-y-3">
          {permuta.proprieta.map((prop) => {
            const totalePagato = getTotalePagato(prop);
            const rimanente = (prop.prezzo_vendita || prop.totale) - totalePagato;
            
            return (
              <div key={prop.id} className="p-3 bg-slate-50 dark:bg-slate-800 rounded-sm">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant={prop.tipo === 'proprieta' ? 'default' : 'secondary'}>
                        {prop.tipo === 'proprieta' ? t('proprieta') : t('materiale')}
                      </Badge>
                      {prop.venduto ? (
                        <Badge className="bg-green-500"><Check className="w-3 h-3 mr-1" /> {t('venduto')}</Badge>
                      ) : (
                        <Badge variant="outline">{t('non_venduto')}</Badge>
                      )}
                    </div>
                    <p className="font-medium mt-1">{prop.descrizione}</p>
                    {prop.indirizzo && <p className="text-sm text-slate-500">{prop.indirizzo}</p>}
                  </div>
                  <p className="font-barlow font-bold">€{prop.totale.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}</p>
                </div>
                
                {prop.mq && (
                  <p className="text-sm text-slate-500 mb-2">
                    {prop.mq} m² × €{prop.prezzo_mq}/m²
                  </p>
                )}
                
                {prop.venduto && (
                  <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                    {/* Acquirente */}
                    {prop.nome_acquirente && (
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span>Acquirente:</span>
                        <span className="font-medium">{prop.nome_acquirente}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-sm">
                      <span>{t('prezzo_vendita')}:</span>
                      <span className="font-bold">{prop.valuta}{prop.prezzo_vendita?.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}</span>
                    </div>
                    {prop.acconto_importo > 0 && (
                      <div className="flex items-center justify-between text-sm text-green-600">
                        <span>Acconto:</span>
                        <span>{prop.valuta}{prop.acconto_importo?.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-sm">
                      <span>{t('numero_rate')}:</span>
                      <span>{prop.numero_rate || 0}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm text-green-600">
                      <span>Totali i Arkëtuar:</span>
                      <span>{prop.valuta}{totalePagato.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}</span>
                    </div>
                    {rimanente > 0 && (
                      <div className="flex items-center justify-between text-sm text-amber-600 font-medium">
                        <span>Për të Arkëtuar:</span>
                        <span>{prop.valuta}{rimanente.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}</span>
                      </div>
                    )}
                    
                    {/* Rate Pianificate (new system) */}
                    {prop.rate_pianificate && prop.rate_pianificate.length > 0 && (
                      <div className="mt-3 space-y-2">
                        <p className="text-xs font-medium text-slate-500 uppercase">Plani i Kësteve</p>
                        {prop.rate_pianificate.map((rata) => {
                          const status = getRataStatus(rata);
                          return (
                            <div 
                              key={rata.id} 
                              className={`flex items-center justify-between p-2 rounded text-sm ${
                                status === 'pagata' ? 'bg-green-50 dark:bg-green-900/20' :
                                status === 'in_ritardo' ? 'bg-red-50 dark:bg-red-900/20' :
                                status === 'in_scadenza' ? 'bg-amber-50 dark:bg-amber-900/20' :
                                'bg-white dark:bg-slate-900'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-medium">Rata {rata.numero_rata}/{prop.numero_rate}</span>
                                <span className="text-slate-500">{rata.data_scadenza}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-medium">{prop.valuta}{rata.importo?.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}</span>
                                {getRataStatusBadge(status)}
                                {status !== 'pagata' && onPagaRata && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-6 text-xs"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onPagaRata(permuta, prop, rata);
                                    }}
                                  >
                                    Segna Pagata
                                  </Button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    
                    {/* Legacy Pagamenti list */}
                    {(!prop.rate_pianificate || prop.rate_pianificate.length === 0) && prop.pagamenti && prop.pagamenti.length > 0 && (
                      <div className="mt-2 space-y-1">
                        <p className="text-xs font-medium text-slate-500 uppercase">Storico Pagamenti</p>
                        {prop.pagamenti.map((pag, idx) => (
                          <div key={pag.id || idx} className="flex items-center justify-between text-xs bg-white dark:bg-slate-900 p-2 rounded">
                            <span>{pag.data_pagamento} {pag.tipo === 'acconto' && <Badge className="ml-1 text-xs">Acconto</Badge>}</span>
                            <span>
                              {pag.importo_contanti > 0 && <span className="text-green-600">Cash: €{pag.importo_contanti}</span>}
                              {pag.importo_contanti > 0 && pag.importo_banca > 0 && ' | '}
                              {pag.importo_banca > 0 && <span className="text-blue-600">Banca: €{pag.importo_banca}</span>}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                
                {/* Actions */}
                <div className="flex gap-2 mt-3">
                  {!prop.venduto && (
                    <Button
                      size="sm"
                      className="bg-green-600 hover:bg-green-700"
                      onClick={() => onVendita(permuta, prop)}
                    >
                      <Check className="w-4 h-4 mr-1" />
                      {t('registra_vendita')}
                    </Button>
                  )}
                  {prop.venduto && rimanente > 0 && (
                    <Button
                      size="sm"
                      className="bg-brand-blue hover:bg-brand-blue/90"
                      onClick={() => onPagamento(permuta, prop)}
                    >
                      <Plus className="w-4 h-4 mr-1" />
                      {t('nuovo_pagamento')}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
          
          {/* Delete Permuta */}
          <div className="flex justify-end pt-2">
            <Button size="sm" variant="ghost" className="text-red-500" onClick={onDelete}>
              <Trash2 className="w-4 h-4 mr-1" />
              {t('delete')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

// Report Tab Component
const CassaReportTab = ({ t }) => {
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState(null);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  
  const COLORS = ['#3b82f6', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];
  const ENTRATA_COLOR = '#22c55e';
  const USCITA_COLOR = '#ef4444';
  
  useEffect(() => {
    fetchReport();
  }, [selectedYear]);
  
  const fetchReport = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/cassa/report?year=${selectedYear}`);
      setReport(res.data);
    } catch (err) {
      console.error('Error fetching report:', err);
      toast.error(t('error'));
    } finally {
      setLoading(false);
    }
  };
  
  // Calculate cumulative saldo for EUR
  const cumulativeData = useMemo(() => {
    if (!report?.monthly_eur) return [];
    let cumulative = 0;
    return report.monthly_eur.map(m => {
      cumulative += m.saldo;
      return { ...m, cumulativo: cumulative };
    });
  }, [report]);
  
  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }
  
  if (!report) return null;
  
  const { permute_stats } = report;
  
  return (
    <div className="space-y-6" data-testid="cassa-report">
      {/* Year Selector */}
      <div className="flex items-center justify-between">
        <h2 className="font-barlow text-xl font-bold uppercase">Report Finanziario {selectedYear}</h2>
        <Select value={selectedYear.toString()} onValueChange={(v) => setSelectedYear(parseInt(v))}>
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[2024, 2025, 2026, 2027].map(year => (
              <SelectItem key={year} value={year.toString()}>{year}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      
      {/* Monthly Chart EUR */}
      <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-sm">
        <CardHeader>
          <CardTitle className="font-barlow uppercase flex items-center gap-2">
            <Euro className="w-5 h-5" />
            Andamento Mensile Euro
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cumulativeData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" stroke="#64748b" />
                <YAxis stroke="#64748b" tickFormatter={(v) => `€${(v/1000).toFixed(0)}k`} />
                <Tooltip 
                  formatter={(value, name) => [`€${value.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}`, 
                    name === 'entrate' ? 'Entrate' : name === 'uscite' ? 'Uscite' : 'Saldo Cumulativo']}
                  contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '8px' }}
                  labelStyle={{ color: '#fff' }}
                />
                <Legend />
                <Bar dataKey="entrate" name="Entrate" fill={ENTRATA_COLOR} radius={[4, 4, 0, 0]} />
                <Bar dataKey="uscite" name="Uscite" fill={USCITA_COLOR} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
      
      {/* Distribution Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Payment Method Distribution */}
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-sm">
          <CardHeader>
            <CardTitle className="font-barlow uppercase flex items-center gap-2">
              <PieChart className="w-5 h-5" />
              Distribuzione per Metodo (EUR)
            </CardTitle>
          </CardHeader>
          <CardContent>
            {report.metodo_distribution?.EUR?.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsPieChart>
                    <Pie
                      data={report.metodo_distribution.EUR}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                      label={({ name, value }) => `${name}: €${value.toLocaleString('sq-AL')}`}
                    >
                      {report.metodo_distribution.EUR.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => `€${v.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}`} />
                  </RechartsPieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-64 flex items-center justify-center text-slate-500">
                {t('no_data')}
              </div>
            )}
          </CardContent>
        </Card>
        
        {/* Permute Summary */}
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-sm">
          <CardHeader>
            <CardTitle className="font-barlow uppercase flex items-center gap-2">
              <Home className="w-5 h-5" />
              Riepilogo Permute
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-lg">
                  <p className="text-xs text-slate-500 uppercase">Vlera Totale Permute</p>
                  <p className="font-barlow text-2xl font-bold">
                    €{permute_stats.totale_permute.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div className="p-4 bg-green-50 dark:bg-green-900/20 rounded-lg">
                  <p className="text-xs text-green-600 uppercase">Shitur Tashmë</p>
                  <p className="font-barlow text-2xl font-bold text-green-600">
                    €{permute_stats.totale_venduto.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
                  </p>
                  <p className="text-xs text-slate-500">{permute_stats.proprieta_vendute} proprietà</p>
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                  <p className="text-xs text-blue-600 uppercase">Incassato</p>
                  <p className="font-barlow text-2xl font-bold text-blue-600">
                    €{permute_stats.totale_incassato.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div className="p-4 bg-amber-50 dark:bg-amber-900/20 rounded-lg">
                  <p className="text-xs text-amber-600 uppercase">Da Incassare</p>
                  <p className="font-barlow text-2xl font-bold text-amber-600">
                    €{permute_stats.totale_da_incassare.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
                  </p>
                </div>
              </div>
              
              {/* Progress bar */}
              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span>Përparimi i Arkëtimit</span>
                  <span>{permute_stats.totale_venduto > 0 ? 
                    Math.round((permute_stats.totale_incassato / permute_stats.totale_venduto) * 100) : 0}%</span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-3">
                  <div 
                    className="bg-green-500 h-3 rounded-full transition-all duration-500"
                    style={{ width: `${permute_stats.totale_venduto > 0 ? 
                      Math.min(100, (permute_stats.totale_incassato / permute_stats.totale_venduto) * 100) : 0}%` }}
                  />
                </div>
              </div>
              
              {/* Non vendute */}
              <div className="p-4 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <p className="text-xs text-slate-500 uppercase mb-2">Proprietà Non Vendute</p>
                <p className="font-barlow text-lg font-bold">{permute_stats.proprieta_non_vendute} proprietà</p>
                {permute_stats.dettaglio_non_vendute?.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {permute_stats.dettaglio_non_vendute.map((p, idx) => (
                      <div key={idx} className="flex justify-between text-sm">
                        <span className="truncate">{p.descrizione}</span>
                        <span className="font-medium">€{p.totale.toLocaleString('sq-AL')}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
      
      {/* Category Breakdown */}
      <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-sm">
        <CardHeader>
          <CardTitle className="font-barlow uppercase">Suddivisione per Categoria</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Entrate */}
            <div>
              <h4 className="font-semibold text-green-600 mb-3 flex items-center gap-2">
                <TrendingUp className="w-4 h-4" /> Entrate EUR
              </h4>
              {Object.keys(report.categories_eur?.entrate || {}).length > 0 ? (
                <div className="space-y-2">
                  {Object.entries(report.categories_eur.entrate).map(([cat, value]) => (
                    <div key={cat} className="flex justify-between items-center p-2 bg-green-50 dark:bg-green-900/20 rounded">
                      <span className="capitalize">{cat}</span>
                      <span className="font-bold text-green-600">€{value.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-500 text-sm">Asnjë hyrje e regjistruar</p>
              )}
            </div>
            
            {/* Uscite */}
            <div>
              <h4 className="font-semibold text-red-600 mb-3 flex items-center gap-2">
                <TrendingDown className="w-4 h-4" /> Uscite EUR
              </h4>
              {Object.keys(report.categories_eur?.uscite || {}).length > 0 ? (
                <div className="space-y-2">
                  {Object.entries(report.categories_eur.uscite).map(([cat, value]) => (
                    <div key={cat} className="flex justify-between items-center p-2 bg-red-50 dark:bg-red-900/20 rounded">
                      <span className="capitalize">{cat}</span>
                      <span className="font-bold text-red-600">€{value.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-500 text-sm">Asnjë dalje e regjistruar</p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default CassaPage;
