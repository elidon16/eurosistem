import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Settings, Euro, Percent, Save, Globe, Building2, Mail, MapPin, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import EuroSistemLogo from '../components/EuroSistemLogo';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const SettingsPage = () => {
  const { t, language, setLanguage } = useLanguage();
  const { isDirigente } = useAuth();
  const [hourlyRate, setHourlyRate] = useState('15');
  const [taxPercentage, setTaxPercentage] = useState('30');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  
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

  useEffect(() => {
    fetchConfig();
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

      <Tabs defaultValue="company" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="company">{t('company') || 'Azienda'}</TabsTrigger>
          <TabsTrigger value="costs">{t('costs') || 'Costi'}</TabsTrigger>
          <TabsTrigger value="currency">{t('currency')}</TabsTrigger>
          <TabsTrigger value="language">{t('language') || 'Lingua'}</TabsTrigger>
        </TabsList>

        {/* Company Settings */}
        <TabsContent value="company" className="mt-6">
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardHeader>
              <CardTitle className="font-barlow text-lg uppercase tracking-tight flex items-center gap-2">
                <Building2 className="w-5 h-5 text-brand-orange" />
                Dati Azienda
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {!isDirigente && (
                <div className="p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-sm">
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

        {/* Language Settings */}
        <TabsContent value="language" className="mt-6">
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardHeader>
              <CardTitle className="font-barlow text-lg uppercase tracking-tight flex items-center gap-2">
                <Globe className="w-5 h-5 text-brand-orange" />
                Lingua / Language / Gjuha
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label>Seleziona lingua</Label>
                <Select value={language} onValueChange={setLanguage}>
                  <SelectTrigger className="w-full md:w-64">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="it">Italiano</SelectItem>
                    <SelectItem value="al">Shqip (Albanese)</SelectItem>
                    <SelectItem value="en">English</SelectItem>
                  </SelectContent>
                </Select>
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
