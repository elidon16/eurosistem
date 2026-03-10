import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { 
  Building, Zap, Shield, Car, Users, MoreHorizontal,
  Plus, Trash2, Euro, TrendingUp
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const COST_CATEGORIES = [
  { value: 'rent', icon: Building, color: 'text-blue-500' },
  { value: 'utilities', icon: Zap, color: 'text-yellow-500' },
  { value: 'insurance', icon: Shield, color: 'text-green-500' },
  { value: 'leasing', icon: Car, color: 'text-purple-500' },
  { value: 'admin_salaries', icon: Users, color: 'text-orange-500' },
  { value: 'other_costs', icon: MoreHorizontal, color: 'text-slate-500' }
];

const FixedCostsPage = () => {
  const { t } = useLanguage();
  const { canEditFinances } = useAuth();
  const [costs, setCosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    category: '',
    monthly_amount: '',
    currency: 'EUR',
    notes: ''
  });

  useEffect(() => {
    fetchCosts();
  }, []);

  const fetchCosts = async () => {
    try {
      const res = await axios.get(`${API}/fixed-costs`);
      setCosts(res.data);
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API}/fixed-costs`, {
        ...formData,
        monthly_amount: parseFloat(formData.monthly_amount)
      });
      toast.success(t('saved_successfully'));
      setShowDialog(false);
      setFormData({ name: '', category: '', monthly_amount: '', currency: 'EUR', notes: '' });
      fetchCosts();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const deleteCost = async (id) => {
    if (!window.confirm(t('delete_confirm'))) return;
    try {
      await axios.delete(`${API}/fixed-costs/${id}`);
      toast.success(t('deleted'));
      fetchCosts();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const getCategoryIcon = (category) => {
    const cat = COST_CATEGORIES.find(c => c.value === category);
    if (!cat) return <MoreHorizontal className="w-5 h-5" />;
    const Icon = cat.icon;
    return <Icon className={`w-5 h-5 ${cat.color}`} />;
  };

  const totalMonthly = costs.reduce((sum, c) => sum + (c.monthly_amount || 0), 0);
  const totalYearly = totalMonthly * 12;

  const costsByCategory = COST_CATEGORIES.map(cat => ({
    ...cat,
    total: costs.filter(c => c.category === cat.value).reduce((sum, c) => sum + (c.monthly_amount || 0), 0)
  })).filter(cat => cat.total > 0);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="fixed-costs-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">
            {t('fixed_costs')}
          </h1>
          <p className="font-manrope text-slate-500">{costs.length} {t('total_costs').toLowerCase()}</p>
        </div>
        
        {canEditFinances && (
          <Dialog open={showDialog} onOpenChange={setShowDialog}>
            <DialogTrigger asChild>
              <Button className="bg-brand-blue hover:bg-brand-blue/90 font-barlow uppercase tracking-wide" data-testid="add-fixed-cost-btn">
                <Plus className="w-4 h-4 mr-2" />
                {t('add_fixed_cost')}
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="font-barlow uppercase">{t('add_fixed_cost')}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4 pt-4">
                <div>
                  <Label>{t('name')} *</Label>
                  <Input
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                    placeholder="Es: Affitto ufficio centrale"
                    required
                  />
                </div>
                <div>
                  <Label>{t('cost_category')} *</Label>
                  <Select value={formData.category} onValueChange={(v) => setFormData({...formData, category: v})} required>
                    <SelectTrigger data-testid="cost-category-select">
                      <SelectValue placeholder={t('select_category')} />
                    </SelectTrigger>
                    <SelectContent>
                      {COST_CATEGORIES.map((cat) => (
                        <SelectItem key={cat.value} value={cat.value}>
                          <div className="flex items-center gap-2">
                            {getCategoryIcon(cat.value)}
                            {t(cat.value)}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>{t('monthly_amount')} *</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={formData.monthly_amount}
                      onChange={(e) => setFormData({...formData, monthly_amount: e.target.value})}
                      required
                    />
                  </div>
                  <div>
                    <Label>{t('currency')}</Label>
                    <Select value={formData.currency} onValueChange={(v) => setFormData({...formData, currency: v})}>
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
                <div>
                  <Label>{t('notes')}</Label>
                  <Input
                    value={formData.notes}
                    onChange={(e) => setFormData({...formData, notes: e.target.value})}
                    placeholder={t('optional_notes')}
                  />
                </div>
                <div className="flex justify-end gap-3 pt-4">
                  <Button type="button" variant="outline" onClick={() => setShowDialog(false)}>
                    {t('cancel')}
                  </Button>
                  <Button type="submit" className="bg-brand-blue hover:bg-brand-blue/90">
                    {t('save')}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-500 uppercase tracking-tight">{t('monthly_amount')}</p>
                <p className="font-mono text-2xl font-bold text-brand-blue">
                  €{totalMonthly.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </p>
              </div>
              <Euro className="w-10 h-10 text-brand-blue/20" />
            </div>
          </CardContent>
        </Card>
        
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-500 uppercase tracking-tight">{t('total')} Annuale</p>
                <p className="font-mono text-2xl font-bold text-slate-800 dark:text-white">
                  €{totalYearly.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </p>
              </div>
              <TrendingUp className="w-10 h-10 text-slate-300" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-6">
            <p className="text-sm text-slate-500 uppercase tracking-tight mb-3">{t('cost_category')}</p>
            <div className="space-y-2">
              {costsByCategory.map(cat => (
                <div key={cat.value} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    {getCategoryIcon(cat.value)}
                    <span>{t(cat.value)}</span>
                  </div>
                  <span className="font-mono">€{cat.total.toLocaleString('it-IT')}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Costs List */}
      <div className="space-y-3">
        {costs.length > 0 ? (
          costs.map((cost) => (
            <Card key={cost.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-slate-100 dark:bg-slate-800 rounded-sm flex items-center justify-center">
                      {getCategoryIcon(cost.category)}
                    </div>
                    <div>
                      <h3 className="font-manrope font-medium text-slate-800 dark:text-white">{cost.name}</h3>
                      <div className="flex items-center gap-2 mt-1">
                        <Badge variant="secondary">{t(cost.category)}</Badge>
                        {cost.notes && <span className="text-xs text-slate-400">{cost.notes}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="font-mono text-lg font-bold text-brand-blue">
                        {cost.currency === 'ALL' ? `${cost.monthly_amount.toLocaleString()} Lek` : `€${cost.monthly_amount.toLocaleString('it-IT', { minimumFractionDigits: 2 })}`}
                      </p>
                      <p className="text-xs text-slate-400">/ {t('month').toLowerCase()}</p>
                    </div>
                    {canEditFinances && (
                      <Button size="sm" variant="ghost" className="text-red-500" onClick={() => deleteCost(cost.id)}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        ) : (
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardContent className="p-12 text-center">
              <Building className="w-16 h-16 mx-auto text-slate-300 dark:text-slate-600 mb-4" />
              <p className="text-slate-500">{t('no_fixed_costs')}</p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};

export default FixedCostsPage;
