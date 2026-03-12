import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Settings, Euro, Percent, Save, Globe, Building2, Mail, MapPin, RefreshCw, Calendar, Link2, Unlink, Loader2, CheckCircle2, Landmark, Plus, Trash2, Edit2, Bell, BellRing, BellOff, Sun, Moon } from 'lucide-react';
import { toast } from 'sonner';
import EuroSistemLogo from '../components/EuroSistemLogo';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { usePushNotifications } from '../hooks/usePushNotifications';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const SettingsPage = () => {
  const { t } = useLanguage();
  const { isDirigente } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [hourlyRate, setHourlyRate] = useState('15');
  const [taxPercentage, setTaxPercentage] = useState('30');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  
  // Push Notifications
  const { isSupported: pushSupported, isEnabled: pushEnabled, permission: pushPermission, requestPermission, testNotification } = usePushNotifications();
  
  // Company settings
  const [companyData, setCompanyData] = useState({
    name: 'EURO SISTEM SHPK',
    nipt: 'L37315001F',
    address: 'Rruga Edith Durham, Shkoder 4001, Albania',
    email: 'info@eurosistem.al',
    phone: '',
    default_iva: 20,
    default_currency: 'EUR'
  });
  
  // Exchange rate
  const [exchangeRate, setExchangeRate] = useState(100);
  const [updatingRate, setUpdatingRate] = useState(false);
  
  // Google Calendar
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [calendarEmail, setCalendarEmail] = useState('');
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState(null);
  
  // Bank Accounts
  const [banks, setBanks] = useState([]);
  const [bankDialogOpen, setBankDialogOpen] = useState(false);
  const [editingBank, setEditingBank] = useState(null);
  const [bankForm, setBankForm] = useState({
    nome_banca: '',
    nr_conto_lek: '',
    iban_lek: '',
    nr_conto_eur: '',
    iban_eur: ''
  });
  const [savingBank, setSavingBank] = useState(false);

  useEffect(() => {
    fetchConfig();
    fetchCalendarStatus();
    fetchBanks();
    
    // Listen for OAuth callback
    const handleMessage = (event) => {
      if (event.data?.type === 'GOOGLE_CALENDAR_CONNECTED') {
        setCalendarConnected(true);
        setCalendarEmail(event.data.email || '');
        toast.success('Google Calendar connesso!');
        fetchCalendarStatus();
      } else if (event.data?.type === 'GOOGLE_CALENDAR_ERROR') {
        toast.error('Errore connessione: ' + event.data.error);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const fetchConfig = async () => {
    try {
      const [costiRes, companyRes, rateRes] = await Promise.all([
        axios.get(`${API}/config/costi-operai`),
        axios.get(`${API}/config/company`).catch(() => ({ data: {} })),
        axios.get(`${API}/config/exchange-rate`).catch(() => ({ data: { rate: 100 } }))
      ]);
      
      setHourlyRate(costiRes.data.hourly_rate?.toString() || '15');
      setTaxPercentage(costiRes.data.tax_percentage?.toString() || '30');
      
      if (companyRes.data && Object.keys(companyRes.data).length > 0) {
        setCompanyData({ ...companyData, ...companyRes.data });
      }
      
      setExchangeRate(rateRes.data.rate || 100);
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchCalendarStatus = async () => {
    try {
      const res = await axios.get(`${API}/oauth/calendar/status`);
      setCalendarConnected(res.data.connected);
      setCalendarEmail(res.data.google_email || '');
    } catch (err) {
      console.error('Calendar status error:', err);
    }
  };

  const connectGoogleCalendar = async () => {
    setCalendarLoading(true);
    try {
      const res = await axios.get(`${API}/oauth/calendar/login`);
      // Open OAuth popup
      const width = 600;
      const height = 700;
      const left = window.screenX + (window.outerWidth - width) / 2;
      const top = window.screenY + (window.outerHeight - height) / 2;
      window.open(
        res.data.authorization_url,
        'google-calendar-auth',
        `width=${width},height=${height},left=${left},top=${top}`
      );
    } catch (err) {
      toast.error('Errore avvio connessione Google');
    } finally {
      setCalendarLoading(false);
    }
  };

  const disconnectGoogleCalendar = async () => {
    setCalendarLoading(true);
    try {
      await axios.delete(`${API}/oauth/calendar/disconnect`);
      setCalendarConnected(false);
      setCalendarEmail('');
      setSyncResult(null);
      toast.success('Google Calendar disconnesso');
    } catch (err) {
      toast.error('Errore disconnessione');
    } finally {
      setCalendarLoading(false);
    }
  };

  const syncScadenzeToCalendar = async () => {
    setSyncing(true);
    setSyncResult(null);
    try {
      const res = await axios.post(`${API}/calendar/sync-scadenze`);
      setSyncResult(res.data);
      if (res.data.synced_count > 0) {
        toast.success(`${res.data.synced_count} scadenze sincronizzate!`);
      } else {
        toast.info('Nessuna nuova scadenza da sincronizzare');
      }
    } catch (err) {
      toast.error('Errore sincronizzazione');
    } finally {
      setSyncing(false);
    }
  };

  // Bank account functions
  const fetchBanks = async () => {
    try {
      const res = await axios.get(`${API}/config/banks`);
      setBanks(res.data);
    } catch (err) {
      console.error('Error fetching banks:', err);
    }
  };

  const openBankDialog = (bank = null) => {
    if (bank) {
      setEditingBank(bank);
      setBankForm({
        nome_banca: bank.nome_banca || '',
        nr_conto_lek: bank.nr_conto_lek || '',
        iban_lek: bank.iban_lek || '',
        nr_conto_eur: bank.nr_conto_eur || '',
        iban_eur: bank.iban_eur || ''
      });
    } else {
      setEditingBank(null);
      setBankForm({
        nome_banca: '',
        nr_conto_lek: '',
        iban_lek: '',
        nr_conto_eur: '',
        iban_eur: ''
      });
    }
    setBankDialogOpen(true);
  };

  const handleSaveBank = async () => {
    if (!bankForm.nome_banca) {
      toast.error('Inserisci il nome della banca');
      return;
    }
    setSavingBank(true);
    try {
      if (editingBank) {
        await axios.put(`${API}/config/banks/${editingBank.id}`, bankForm);
        toast.success('Banca aggiornata');
      } else {
        await axios.post(`${API}/config/banks`, bankForm);
        toast.success('Banca aggiunta');
      }
      setBankDialogOpen(false);
      fetchBanks();
    } catch (err) {
      toast.error('Errore salvataggio banca');
    } finally {
      setSavingBank(false);
    }
  };

  const handleDeleteBank = async (bankId) => {
    if (!window.confirm('Eliminare questa banca?')) return;
    try {
      await axios.delete(`${API}/config/banks/${bankId}`);
      toast.success('Banca eliminata');
      fetchBanks();
    } catch (err) {
      toast.error('Errore eliminazione');
    }
  };

  const handleSaveCosti = async () => {
    setSaving(true);
    try {
      await axios.post(`${API}/config/costi-operai`, {
        hourly_rate: parseFloat(hourlyRate),
        tax_percentage: parseFloat(taxPercentage)
      });
      toast.success(t('saved_successfully'));
    } catch (err) {
      toast.error(t('error'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCompany = async () => {
    setSaving(true);
    try {
      await axios.post(`${API}/config/company`, companyData);
      toast.success(t('saved_successfully'));
    } catch (err) {
      toast.error(t('error'));
    } finally {
      setSaving(false);
    }
  };

  const updateExchangeRate = async () => {
    setUpdatingRate(true);
    try {
      const res = await axios.post(`${API}/config/exchange-rate/update`);
      setExchangeRate(res.data.rate);
      toast.success(`${t('exchange_rate')}: 1€ = ${res.data.rate} Lek`);
    } catch (err) {
      toast.error(t('error'));
    } finally {
      setUpdatingRate(false);
    }
  };

  const saveExchangeRate = async () => {
    try {
      await axios.post(`${API}/config/exchange-rate`, { rate: exchangeRate });
      toast.success(t('saved_successfully'));
    } catch (err) {
      toast.error(t('error'));
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-orange border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="settings-page">
      {/* Header */}
      <div>
        <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">
          {t('settings')}
        </h1>
        <p className="font-manrope text-slate-500">Configurazione applicazione</p>
      </div>

      <Tabs defaultValue="appearance" className="w-full">
        <TabsList className="grid w-full grid-cols-4 lg:grid-cols-7 gap-1">
          <TabsTrigger value="appearance">Pamja</TabsTrigger>
          <TabsTrigger value="company">Kompania</TabsTrigger>
          <TabsTrigger value="banks">Bankat</TabsTrigger>
          <TabsTrigger value="costs">Kostot</TabsTrigger>
          <TabsTrigger value="currency">Valuta</TabsTrigger>
          <TabsTrigger value="integrations">Integrimet</TabsTrigger>
          <TabsTrigger value="notifications">Njoftimet</TabsTrigger>
        </TabsList>

        {/* Appearance Settings - Theme Toggle */}
        <TabsContent value="appearance" className="mt-6">
          <Card className={`rounded-ios ${isDark ? 'bg-ios-dark-card border-ios-dark-separator' : 'bg-ios-card border-ios-separator'} border`}>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                {isDark ? <Moon className="w-5 h-5 text-brand-orange" /> : <Sun className="w-5 h-5 text-brand-orange" />}
                Pamja e Aplikacionit
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Theme Toggle */}
              <div className={`p-4 rounded-ios ${isDark ? 'bg-ios-dark-secondary-bg' : 'bg-ios-bg'}`}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className={`font-semibold ${isDark ? 'text-white' : 'text-black'}`}>
                      Tema e Errët / e Ndritshme
                    </p>
                    <p className={`text-sm ${isDark ? 'text-ios-dark-text-secondary' : 'text-ios-text-secondary'}`}>
                      {isDark ? 'Tema e errët është aktive' : 'Tema e ndritshme është aktive'}
                    </p>
                  </div>
                  <button
                    onClick={toggleTheme}
                    className={`relative w-14 h-8 rounded-full transition-colors duration-300 ${
                      isDark ? 'bg-brand-orange' : 'bg-ios-separator'
                    }`}
                    data-testid="theme-toggle"
                  >
                    <span className={`absolute top-1 w-6 h-6 rounded-full bg-white shadow-md transition-transform duration-300 ${
                      isDark ? 'translate-x-7' : 'translate-x-1'
                    }`} />
                  </button>
                </div>
              </div>

              {/* Theme Preview */}
              <div className="grid grid-cols-2 gap-4">
                <div 
                  className={`p-4 rounded-ios border-2 cursor-pointer transition-all ${
                    !isDark 
                      ? 'border-brand-orange bg-white' 
                      : 'border-transparent bg-ios-bg hover:border-ios-separator'
                  }`}
                  onClick={() => isDark && toggleTheme()}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <Sun className="w-5 h-5 text-ios-orange" />
                    <span className="font-medium text-black">E Ndritshme</span>
                  </div>
                  <div className="space-y-1">
                    <div className="h-2 bg-ios-separator rounded-full w-full" />
                    <div className="h-2 bg-ios-separator rounded-full w-3/4" />
                    <div className="h-2 bg-ios-separator rounded-full w-1/2" />
                  </div>
                </div>
                
                <div 
                  className={`p-4 rounded-ios border-2 cursor-pointer transition-all ${
                    isDark 
                      ? 'border-brand-orange bg-ios-dark-card' 
                      : 'border-transparent bg-ios-dark-card hover:border-ios-dark-separator'
                  }`}
                  onClick={() => !isDark && toggleTheme()}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <Moon className="w-5 h-5 text-ios-purple" />
                    <span className="font-medium text-white">E Errët</span>
                  </div>
                  <div className="space-y-1">
                    <div className="h-2 bg-ios-dark-separator rounded-full w-full" />
                    <div className="h-2 bg-ios-dark-separator rounded-full w-3/4" />
                    <div className="h-2 bg-ios-dark-separator rounded-full w-1/2" />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Company Settings */}
        <TabsContent value="company" className="mt-6">
          <Card className={`rounded-ios ${isDark ? 'bg-ios-dark-card border-ios-dark-separator' : 'bg-ios-card border-ios-separator'} border`}>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Building2 className="w-5 h-5 text-brand-orange" />
                Të Dhënat e Kompanisë
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {!isDirigente && (
                <div className="p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-ios">
                  <p className="text-sm text-amber-600 dark:text-amber-400">
                    Solo il Dirigente può modificare i dati azienda
                  </p>
                </div>
              )}
              
              {/* Logo Preview */}
              <div className="flex items-center gap-6 p-4 bg-slate-50 dark:bg-slate-800 rounded-sm">
                <EuroSistemLogo size="lg" />
                <div>
                  <p className="font-barlow font-bold text-lg">{companyData.name}</p>
                  <p className="text-sm text-slate-500">NIPT: {companyData.nipt}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label>{t('name')} Azienda</Label>
                  <Input
                    value={companyData.name}
                    onChange={(e) => setCompanyData({...companyData, name: e.target.value})}
                    disabled={!isDirigente}
                    data-testid="company-name-input"
                  />
                </div>
                
                <div className="space-y-2">
                  <Label>NIPT / P.IVA</Label>
                  <Input
                    value={companyData.nipt}
                    onChange={(e) => setCompanyData({...companyData, nipt: e.target.value})}
                    disabled={!isDirigente}
                    data-testid="company-nipt-input"
                  />
                </div>
                
                <div className="space-y-2 md:col-span-2">
                  <Label className="flex items-center gap-2">
                    <MapPin className="w-4 h-4" />
                    {t('address')}
                  </Label>
                  <Textarea
                    value={companyData.address}
                    onChange={(e) => setCompanyData({...companyData, address: e.target.value})}
                    disabled={!isDirigente}
                    rows={2}
                  />
                </div>
                
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Mail className="w-4 h-4" />
                    Email
                  </Label>
                  <Input
                    type="email"
                    value={companyData.email}
                    onChange={(e) => setCompanyData({...companyData, email: e.target.value})}
                    disabled={!isDirigente}
                  />
                </div>
                
                <div className="space-y-2">
                  <Label>{t('phone') || 'Telefono'}</Label>
                  <Input
                    value={companyData.phone}
                    onChange={(e) => setCompanyData({...companyData, phone: e.target.value})}
                    disabled={!isDirigente}
                    placeholder="+355..."
                  />
                </div>

                <div className="space-y-2">
                  <Label>IVA Predefinita</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      value={companyData.default_iva}
                      onChange={(e) => setCompanyData({...companyData, default_iva: parseFloat(e.target.value)})}
                      disabled={!isDirigente}
                      className="w-24"
                    />
                    <span className="text-slate-500">%</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>{t('currency')} Predefinita</Label>
                  <Select 
                    value={companyData.default_currency} 
                    onValueChange={(v) => setCompanyData({...companyData, default_currency: v})}
                    disabled={!isDirigente}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="EUR">{t('euro')}</SelectItem>
                      <SelectItem value="ALL">{t('lek')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {isDirigente && (
                <Button 
                  onClick={handleSaveCompany} 
                  disabled={saving}
                  className="bg-brand-orange hover:bg-brand-orange/90 font-barlow uppercase tracking-wide"
                >
                  <Save className="w-4 h-4 mr-2" />
                  {saving ? t('loading') : t('save')}
                </Button>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Bank Accounts Settings */}
        <TabsContent value="banks" className="mt-6">
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="font-barlow text-lg uppercase tracking-tight flex items-center gap-2">
                  <Landmark className="w-5 h-5 text-blue-500" />
                  Conti Bancari Aziendali
                </CardTitle>
                {isDirigente && (
                  <Button onClick={() => openBankDialog()} className="bg-brand-orange hover:bg-brand-orange/90" data-testid="add-bank-btn">
                    <Plus className="w-4 h-4 mr-2" />
                    Aggiungi Banca
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-slate-500">
                I conti bancari configurati qui verranno automaticamente inclusi nelle fatture di vendita generate in formato albanese.
              </p>
              
              {banks.length === 0 ? (
                <div className="text-center py-8 text-slate-400">
                  <Landmark className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p>Nessuna banca configurata</p>
                  <p className="text-sm">Aggiungi i tuoi conti bancari per includerli nelle fatture</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-100 dark:bg-slate-800">
                        <th className="text-left p-3 font-semibold">Banca</th>
                        <th className="text-left p-3 font-semibold">Nr. Conto LEK</th>
                        <th className="text-left p-3 font-semibold">IBAN LEK</th>
                        <th className="text-left p-3 font-semibold">Nr. Conto EUR</th>
                        <th className="text-left p-3 font-semibold">IBAN EUR</th>
                        {isDirigente && <th className="text-center p-3 font-semibold w-24">Azioni</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {banks.map((bank) => (
                        <tr key={bank.id} className="border-b border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800">
                          <td className="p-3 font-medium">{bank.nome_banca}</td>
                          <td className="p-3 text-slate-600 dark:text-slate-400">{bank.nr_conto_lek || '-'}</td>
                          <td className="p-3 text-slate-600 dark:text-slate-400 text-xs">{bank.iban_lek || '-'}</td>
                          <td className="p-3 text-slate-600 dark:text-slate-400">{bank.nr_conto_eur || '-'}</td>
                          <td className="p-3 text-slate-600 dark:text-slate-400 text-xs">{bank.iban_eur || '-'}</td>
                          {isDirigente && (
                            <td className="p-3 text-center">
                              <div className="flex items-center justify-center gap-1">
                                <Button variant="ghost" size="sm" onClick={() => openBankDialog(bank)} data-testid={`edit-bank-${bank.id}`}>
                                  <Edit2 className="w-4 h-4" />
                                </Button>
                                <Button variant="ghost" size="sm" onClick={() => handleDeleteBank(bank.id)} className="text-red-500 hover:text-red-700" data-testid={`delete-bank-${bank.id}`}>
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Bank Dialog */}
              <Dialog open={bankDialogOpen} onOpenChange={setBankDialogOpen}>
                <DialogContent className="sm:max-w-lg">
                  <DialogHeader>
                    <DialogTitle>{editingBank ? 'Modifica Banca' : 'Nuova Banca'}</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label>Nome Banca *</Label>
                      <Input 
                        value={bankForm.nome_banca} 
                        onChange={(e) => setBankForm({...bankForm, nome_banca: e.target.value})}
                        placeholder="es. RAIFFEISEN BANK"
                        data-testid="bank-name-input"
                      />
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Nr. Conto LEK</Label>
                        <Input 
                          value={bankForm.nr_conto_lek} 
                          onChange={(e) => setBankForm({...bankForm, nr_conto_lek: e.target.value})}
                          placeholder="Numero conto"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>IBAN LEK</Label>
                        <Input 
                          value={bankForm.iban_lek} 
                          onChange={(e) => setBankForm({...bankForm, iban_lek: e.target.value})}
                          placeholder="IBAN in LEK"
                        />
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Nr. Conto EUR</Label>
                        <Input 
                          value={bankForm.nr_conto_eur} 
                          onChange={(e) => setBankForm({...bankForm, nr_conto_eur: e.target.value})}
                          placeholder="Numero conto"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>IBAN EUR</Label>
                        <Input 
                          value={bankForm.iban_eur} 
                          onChange={(e) => setBankForm({...bankForm, iban_eur: e.target.value})}
                          placeholder="IBAN in EUR"
                        />
                      </div>
                    </div>
                    
                    <div className="flex justify-end gap-2 pt-4">
                      <Button variant="outline" onClick={() => setBankDialogOpen(false)}>Annulla</Button>
                      <Button onClick={handleSaveBank} disabled={savingBank} className="bg-brand-orange hover:bg-brand-orange/90" data-testid="save-bank-btn">
                        {savingBank ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                        Salva
                      </Button>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Costs Settings */}
        <TabsContent value="costs" className="mt-6">
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardHeader>
              <CardTitle className="font-barlow text-lg uppercase tracking-tight flex items-center gap-2">
                <Euro className="w-5 h-5 text-emerald-500" />
                Configurazione Costi Manodopera
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <p className="text-sm text-slate-500">
                Questi valori vengono utilizzati per calcolare automaticamente i costi nei report mensili.
              </p>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Euro className="w-4 h-4 text-slate-400" />
                    {t('hourly_rate')}
                  </Label>
                  <div className="relative">
                    <Input
                      type="number"
                      step="0.50"
                      min="0"
                      value={hourlyRate}
                      onChange={(e) => setHourlyRate(e.target.value)}
                      className="pl-8"
                    />
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">€</span>
                  </div>
                </div>
                
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Percent className="w-4 h-4 text-slate-400" />
                    {t('tax_percentage')}
                  </Label>
                  <div className="relative">
                    <Input
                      type="number"
                      step="1"
                      min="0"
                      max="100"
                      value={taxPercentage}
                      onChange={(e) => setTaxPercentage(e.target.value)}
                      className="pr-8"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">%</span>
                  </div>
                </div>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-sm border border-slate-200 dark:border-slate-700">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300 mb-2">Esempio di calcolo:</p>
                <div className="grid grid-cols-3 gap-4 text-sm">
                  <div>
                    <p className="text-slate-500">8 ore lavorate</p>
                    <p className="font-mono font-bold">€{(8 * parseFloat(hourlyRate || 0)).toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">+ Tasse ({taxPercentage}%)</p>
                    <p className="font-mono font-bold">€{(8 * parseFloat(hourlyRate || 0) * parseFloat(taxPercentage || 0) / 100).toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">= Totale</p>
                    <p className="font-mono font-bold text-brand-orange">
                      €{(8 * parseFloat(hourlyRate || 0) * (1 + parseFloat(taxPercentage || 0) / 100)).toFixed(2)}
                    </p>
                  </div>
                </div>
              </div>

              <Button 
                onClick={handleSaveCosti} 
                disabled={saving}
                className="bg-brand-orange hover:bg-brand-orange/90 font-barlow uppercase tracking-wide"
              >
                <Save className="w-4 h-4 mr-2" />
                {saving ? t('loading') : t('save')}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Currency/Exchange Rate */}
        <TabsContent value="currency" className="mt-6">
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardHeader>
              <CardTitle className="font-barlow text-lg uppercase tracking-tight flex items-center gap-2">
                <RefreshCw className="w-5 h-5 text-brand-orange" />
                {t('exchange_rate')} EUR / ALL
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="p-6 bg-slate-50 dark:bg-slate-800 rounded-sm text-center">
                <p className="text-sm text-slate-500 mb-2">{t('exchange_rate')} Attuale</p>
                <p className="font-mono text-4xl font-bold text-brand-orange">
                  1 € = {exchangeRate} Lek
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label>{t('exchange_rate')} Manuale</Label>
                  <div className="flex items-center gap-2">
                    <span>1 € =</span>
                    <Input
                      type="number"
                      step="0.01"
                      value={exchangeRate}
                      onChange={(e) => setExchangeRate(parseFloat(e.target.value))}
                      className="w-32"
                    />
                    <span>Lek</span>
                  </div>
                </div>
                
                <div className="flex items-end gap-2">
                  <Button onClick={saveExchangeRate} variant="outline">
                    <Save className="w-4 h-4 mr-2" />
                    {t('save')} Manuale
                  </Button>
                  <Button onClick={updateExchangeRate} disabled={updatingRate} className="bg-brand-orange hover:bg-brand-orange/90">
                    <RefreshCw className={`w-4 h-4 mr-2 ${updatingRate ? 'animate-spin' : ''}`} />
                    Aggiorna da Internet
                  </Button>
                </div>
              </div>

              <div className="p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-sm">
                <p className="text-sm text-blue-600 dark:text-blue-400">
                  Il tasso di cambio viene aggiornato automaticamente dall'API exchangerate-api.com
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Integrations - Google Calendar */}
        <TabsContent value="integrations" className="mt-6">
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardHeader>
              <CardTitle className="font-barlow text-lg uppercase tracking-tight flex items-center gap-2">
                <Calendar className="w-5 h-5 text-brand-orange" />
                Google Calendar
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Sincronizza le scadenze di fatture, rate e documenti con il tuo Google Calendar per ricevere promemoria automatici.
              </p>

              {/* Connection Status */}
              <div className={`p-4 rounded-sm border ${calendarConnected 
                ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800' 
                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {calendarConnected ? (
                      <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                    ) : (
                      <Calendar className="w-6 h-6 text-slate-400" />
                    )}
                    <div>
                      <p className="font-semibold">
                        {calendarConnected ? 'Connesso' : 'Non connesso'}
                      </p>
                      {calendarEmail && (
                        <p className="text-sm text-slate-500">{calendarEmail}</p>
                      )}
                    </div>
                  </div>
                  
                  {calendarConnected ? (
                    <Button 
                      variant="outline" 
                      onClick={disconnectGoogleCalendar}
                      disabled={calendarLoading}
                      className="border-red-300 text-red-600 hover:bg-red-50"
                      data-testid="disconnect-calendar-btn"
                    >
                      {calendarLoading ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <Unlink className="w-4 h-4 mr-2" />
                      )}
                      Disconnetti
                    </Button>
                  ) : (
                    <Button 
                      onClick={connectGoogleCalendar}
                      disabled={calendarLoading}
                      className="bg-brand-orange hover:bg-brand-orange/90"
                      data-testid="connect-calendar-btn"
                    >
                      {calendarLoading ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <Link2 className="w-4 h-4 mr-2" />
                      )}
                      Connetti Google Calendar
                    </Button>
                  )}
                </div>
              </div>

              {/* Sync Section - Only show if connected */}
              {calendarConnected && (
                <div className="space-y-4">
                  <div className="border-t border-slate-200 dark:border-slate-700 pt-4">
                    <h4 className="font-semibold mb-2">Sincronizza Scadenze</h4>
                    <p className="text-sm text-slate-500 mb-4">
                      Crea eventi nel tuo calendario per tutte le scadenze future: fatture da incassare, pagamenti fornitori, rate appartamenti e documenti in scadenza.
                    </p>
                    
                    <Button 
                      onClick={syncScadenzeToCalendar}
                      disabled={syncing}
                      className="bg-blue-600 hover:bg-blue-700"
                      data-testid="sync-calendar-btn"
                    >
                      {syncing ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : (
                        <RefreshCw className="w-4 h-4 mr-2" />
                      )}
                      {syncing ? 'Sincronizzazione...' : 'Sincronizza Ora'}
                    </Button>
                  </div>

                  {/* Sync Results */}
                  {syncResult && (
                    <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-sm border border-slate-200 dark:border-slate-700">
                      <h5 className="font-semibold text-sm mb-2">
                        Risultato: {syncResult.synced_count} elementi sincronizzati
                      </h5>
                      {syncResult.synced?.length > 0 && (
                        <ul className="text-sm text-slate-600 dark:text-slate-400 space-y-1">
                          {syncResult.synced.slice(0, 10).map((item, idx) => (
                            <li key={idx} className="flex items-center gap-2">
                              <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                              {item.tipo === 'fattura' && `Fattura ${item.numero}`}
                              {item.tipo === 'fattura_acquisto' && `Fatt. Acquisto ${item.numero}`}
                              {item.tipo === 'rata' && `Rata ${item.numero} - ${item.proprieta}`}
                              {item.tipo === 'documento' && `Doc: ${item.nome}`}
                            </li>
                          ))}
                          {syncResult.synced.length > 10 && (
                            <li className="text-slate-400">...e altri {syncResult.synced.length - 10}</li>
                          )}
                        </ul>
                      )}
                      {syncResult.errors?.length > 0 && (
                        <p className="text-sm text-amber-600 mt-2">
                          ⚠️ {syncResult.errors.length} errori durante la sincronizzazione
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Info Box */}
              <div className="p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-sm">
                <p className="text-sm text-blue-600 dark:text-blue-400">
                  💡 Una volta sincronizzate, le scadenze appariranno come eventi nel tuo Google Calendar con promemoria automatici.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Push Notifications */}
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm mt-6">
            <CardHeader>
              <CardTitle className="font-barlow text-lg uppercase tracking-tight flex items-center gap-2">
                <Bell className="w-5 h-5 text-purple-500" />
                Notifiche Push
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Ricevi notifiche push sul tuo dispositivo per scadenze imminenti: fatture, rate, pagamenti fornitori e documenti in scadenza.
              </p>

              {/* Status */}
              <div className={`p-4 rounded-sm border ${pushEnabled 
                ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800' 
                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {pushEnabled ? (
                      <BellRing className="w-6 h-6 text-emerald-500" />
                    ) : (
                      <BellOff className="w-6 h-6 text-slate-400" />
                    )}
                    <div>
                      <p className="font-semibold">
                        {pushEnabled ? 'Notifiche attive' : 'Notifiche disattivate'}
                      </p>
                      {!pushSupported && (
                        <p className="text-sm text-amber-600">Il tuo browser non supporta le notifiche push</p>
                      )}
                    </div>
                  </div>
                  
                  {pushSupported && !pushEnabled && (
                    <Button 
                      onClick={requestPermission}
                      className="bg-purple-600 hover:bg-purple-700"
                      data-testid="enable-push-btn"
                    >
                      <Bell className="w-4 h-4 mr-2" />
                      Abilita Notifiche
                    </Button>
                  )}
                  
                  {pushEnabled && (
                    <Button 
                      onClick={testNotification}
                      variant="outline"
                      className="border-purple-300 text-purple-600"
                      data-testid="test-push-btn"
                    >
                      <BellRing className="w-4 h-4 mr-2" />
                      Invia Test
                    </Button>
                  )}
                </div>
              </div>

              {/* Info */}
              <div className="p-4 bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-sm">
                <p className="text-sm text-purple-600 dark:text-purple-400">
                  🔔 Le notifiche push vengono inviate automaticamente ogni mattina alle 08:00 per le scadenze imminenti:
                </p>
                <ul className="text-sm text-purple-600 dark:text-purple-400 mt-2 space-y-1 ml-4">
                  <li>• Fatture in scadenza domani</li>
                  <li>• Pagamenti fornitori domani</li>
                  <li>• Rate appartamenti tra 3 giorni</li>
                  <li>• Documenti dipendenti tra 7 giorni</li>
                </ul>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Language Settings - Albanian Only */}
        <TabsContent value="language" className="mt-6">
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardHeader>
              <CardTitle className="font-barlow text-lg uppercase tracking-tight flex items-center gap-2">
                <Globe className="w-5 h-5 text-brand-orange" />
                Gjuha
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-2 p-3 bg-emerald-50 dark:bg-emerald-900/20 rounded-md">
                <span className="text-2xl">🇦🇱</span>
                <span className="font-medium text-emerald-700 dark:text-emerald-400">Shqip (Albanese)</span>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* App Info */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
        <CardHeader>
          <CardTitle className="font-barlow text-lg uppercase tracking-tight flex items-center gap-2">
            <Settings className="w-5 h-5 text-slate-500" />
            Informazioni App
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-slate-500">Versione</p>
              <p className="font-mono font-bold">3.0.0</p>
            </div>
            <div>
              <p className="text-slate-500">Nome</p>
              <p className="font-mono font-bold">EURO SISTEM</p>
            </div>
            <div>
              <p className="text-slate-500">Ambiente</p>
              <p className="font-mono font-bold">Production</p>
            </div>
            <div>
              <p className="text-slate-500">Supporto</p>
              <p className="font-mono font-bold">Multi-lingua</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default SettingsPage;
