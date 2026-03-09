import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Settings, Euro, Percent, Save, Globe } from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const SettingsPage = () => {
  const { t, language, setLanguage } = useLanguage();
  const [hourlyRate, setHourlyRate] = useState('15');
  const [taxPercentage, setTaxPercentage] = useState('30');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    try {
      const res = await axios.get(`${API}/config/costi-operai`);
      setHourlyRate(res.data.hourly_rate?.toString() || '15');
      setTaxPercentage(res.data.tax_percentage?.toString() || '30');
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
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

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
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

      {/* Language Settings */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
        <CardHeader>
          <CardTitle className="font-barlow text-lg uppercase tracking-tight flex items-center gap-2">
            <Globe className="w-5 h-5 text-brand-blue" />
            Lingua / Language / Gjuha
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label>Seleziona lingua</Label>
            <Select value={language} onValueChange={setLanguage}>
              <SelectTrigger className="w-full md:w-64" data-testid="settings-language-select">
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

      {/* Cost Configuration */}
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
                  data-testid="settings-hourly-rate-input"
                />
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">€</span>
              </div>
              <p className="text-xs text-slate-500">Costo orario medio per operaio</p>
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
                  data-testid="settings-tax-percentage-input"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">%</span>
              </div>
              <p className="text-xs text-slate-500">Percentuale tasse/contributi sul costo manodopera</p>
            </div>
          </div>

          {/* Preview Calculation */}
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
                <p className="font-mono font-bold text-brand-blue">
                  €{(8 * parseFloat(hourlyRate || 0) * (1 + parseFloat(taxPercentage || 0) / 100)).toFixed(2)}
                </p>
              </div>
            </div>
          </div>

          <Button 
            onClick={handleSave} 
            disabled={saving}
            className="bg-brand-blue hover:bg-brand-blue/90 font-barlow uppercase tracking-wide"
            data-testid="save-settings-btn"
          >
            <Save className="w-4 h-4 mr-2" />
            {saving ? t('loading') : t('save')}
          </Button>
        </CardContent>
      </Card>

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
              <p className="font-mono font-bold">1.0.0</p>
            </div>
            <div>
              <p className="text-slate-500">Nome</p>
              <p className="font-mono font-bold">ElectroManager</p>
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
