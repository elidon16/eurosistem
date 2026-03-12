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
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { 
  Building, Zap, Shield, Car, Users, MoreHorizontal,
  Plus, Trash2, Euro, TrendingUp, Edit, FileText, Upload,
  Calendar, Tag, Store
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const DEFAULT_CATEGORIES = [
  { value: 'rent', icon: Building, color: 'text-blue-500' },
  { value: 'utilities', icon: Zap, color: 'text-yellow-500' },
  { value: 'insurance', icon: Shield, color: 'text-green-500' },
  { value: 'leasing', icon: Car, color: 'text-purple-500' },
  { value: 'admin_salaries', icon: Users, color: 'text-orange-500' },
  { value: 'other_costs', icon: MoreHorizontal, color: 'text-slate-500' }
];

const ShpenzimeAdministrativePage = () => {
  const { t } = useLanguage();
  const { canEditFinances } = useAuth();
  const [costs, setCosts] = useState([]);
  const [customCategories, setCustomCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [showCategoryDialog, setShowCategoryDialog] = useState(false);
  const [editingCost, setEditingCost] = useState(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  
  const [formData, setFormData] = useState({
    name: '',
    category: '',
    monthly_amount: '',
    currency: 'EUR',
    supplier_name: '',
    supplier_vat: '',
    invoice_number: '',
    invoice_date: '',
    invoice_due_date: '',
    notes: ''
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [costsRes, categoriesRes] = await Promise.all([
        axios.get(`${API}/fixed-costs`),
        axios.get(`${API}/cost-categories`)
      ]);
      setCosts(costsRes.data);
      setCustomCategories(categoriesRes.data.custom || []);
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const allCategories = [
    ...DEFAULT_CATEGORIES,
    ...customCategories.map(name => ({ value: name, icon: Tag, color: 'text-indigo-500', isCustom: true }))
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...formData,
        monthly_amount: parseFloat(formData.monthly_amount)
      };

      if (editingCost) {
        await axios.put(`${API}/fixed-costs/${editingCost.id}`, payload);
        toast.success(t('saved_successfully'));
      } else {
        await axios.post(`${API}/fixed-costs`, payload);
        toast.success(t('saved_successfully'));
      }
      
      setShowDialog(false);
      resetForm();
      fetchData();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      category: '',
      monthly_amount: '',
      currency: 'EUR',
      supplier_name: '',
      supplier_vat: '',
      invoice_number: '',
      invoice_date: '',
      invoice_due_date: '',
      notes: ''
    });
    setEditingCost(null);
  };

  const openEditDialog = (cost) => {
    setEditingCost(cost);
    setFormData({
      name: cost.name,
      category: cost.category,
      monthly_amount: cost.monthly_amount?.toString(),
      currency: cost.currency,
      supplier_name: cost.supplier_name,
      supplier_vat: cost.supplier_vat,
      invoice_number: cost.invoice_number,
      invoice_date: cost.invoice_date,
      invoice_due_date: cost.invoice_due_date,
      notes: cost.notes
    });
    setShowDialog(true);
  };

  const deleteCost = async (id) => {
    if (!window.confirm(t('delete_confirm'))) return;
    try {
      await axios.delete(`${API}/fixed-costs/${id}`);
      toast.success(t('deleted'));
      fetchData();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const addCustomCategory = async () => {
    if (!newCategoryName.trim()) return;
    try {
      await axios.post(`${API}/cost-categories`, { name: newCategoryName.trim() });
      toast.success(t('saved_successfully'));
      setNewCategoryName('');
      setShowCategoryDialog(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const deleteCustomCategory = async (name) => {
    if (!window.confirm(t('delete_confirm'))) return;
    try {
      await axios.delete(`${API}/cost-categories/${encodeURIComponent(name)}`);
      toast.success(t('deleted'));
      fetchData();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const getCategoryIcon = (category) => {
    const cat = allCategories.find(c => c.value === category);
    if (!cat) return <Tag className="w-5 h-5 text-slate-400" />;
    const Icon = cat.icon;
    return <Icon className={`w-5 h-5 ${cat.color}`} />;
  };

  const getCategoryLabel = (category) => {
    const defaultCat = DEFAULT_CATEGORIES.find(c => c.value === category);
    if (defaultCat) return t(category);
    return category; // Custom category name
  };

  // Convert to EUR if LEK/ALL (approximate rate: 1 EUR = 100 LEK)
  const LEK_TO_EUR_RATE = 100;
  
  const convertToEur = (amount, currency) => {
    if (currency === 'LEK' || currency === 'ALL') {
      return amount / LEK_TO_EUR_RATE;
    }
    return amount;
  };
  
  const totalMonthlyEur = costs.reduce((sum, c) => sum + convertToEur(c.monthly_amount || 0, c.currency), 0);
  const totalYearly = totalMonthlyEur * 12;

  const costsByCategory = allCategories.map(cat => ({
    ...cat,
    total: costs.filter(c => c.category === cat.value).reduce((sum, c) => sum + convertToEur(c.monthly_amount || 0, c.currency), 0)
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
          <div className="flex gap-2">
            {/* Manage Categories Button */}
            <Dialog open={showCategoryDialog} onOpenChange={setShowCategoryDialog}>
              <DialogTrigger asChild>
                <Button variant="outline" data-testid="manage-categories-btn">
                  <Tag className="w-4 h-4 mr-2" />
                  {t('manage_categories')}
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle className="font-barlow uppercase">{t('cost_categories')}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 pt-4">
                  {/* Add new category */}
                  <div className="flex gap-2">
                    <Input
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder={t('new_category_name')}
                      onKeyDown={(e) => e.key === 'Enter' && addCustomCategory()}
                    />
                    <Button onClick={addCustomCategory} className="bg-brand-blue hover:bg-brand-blue/90">
                      <Plus className="w-4 h-4" />
                    </Button>
                  </div>
                  
                  {/* Default categories */}
                  <div>
                    <p className="text-sm font-medium text-slate-500 mb-2">{t('default_categories')}</p>
                    <div className="space-y-2">
                      {DEFAULT_CATEGORIES.map(cat => (
                        <div key={cat.value} className="flex items-center gap-2 p-2 bg-slate-50 dark:bg-slate-800 rounded-sm">
                          {getCategoryIcon(cat.value)}
                          <span>{t(cat.value)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  
                  {/* Custom categories */}
                  {customCategories.length > 0 && (
                    <div>
                      <p className="text-sm font-medium text-slate-500 mb-2">{t('custom_categories')}</p>
                      <div className="space-y-2">
                        {customCategories.map(name => (
                          <div key={name} className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-800 rounded-sm">
                            <div className="flex items-center gap-2">
                              <Tag className="w-4 h-4 text-indigo-500" />
                              <span>{name}</span>
                            </div>
                            <Button size="sm" variant="ghost" className="text-red-500" onClick={() => deleteCustomCategory(name)}>
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </DialogContent>
            </Dialog>

            {/* Add Cost Button */}
            <Dialog open={showDialog} onOpenChange={(open) => {
              setShowDialog(open);
              if (!open) resetForm();
            }}>
              <DialogTrigger asChild>
                <Button className="bg-brand-blue hover:bg-brand-blue/90 font-barlow uppercase tracking-wide" data-testid="add-fixed-cost-btn">
                  <Plus className="w-4 h-4 mr-2" />
                  {t('add_fixed_cost')}
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle className="font-barlow uppercase">
                    {editingCost ? t('edit') : t('add_fixed_cost')}
                  </DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="space-y-6 pt-4">
                  {/* Basic Info */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label>{t('name')} *</Label>
                      <Input
                        value={formData.name}
                        onChange={(e) => setFormData({...formData, name: e.target.value})}
                        placeholder="p.sh. Qira zyrë qendrore"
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
                          {allCategories.map((cat) => (
                            <SelectItem key={cat.value} value={cat.value}>
                              <div className="flex items-center gap-2">
                                {getCategoryIcon(cat.value)}
                                {getCategoryLabel(cat.value)}
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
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

                  {/* Supplier Info */}
                  <div className="border-t pt-4">
                    <h3 className="font-barlow font-bold text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
                      <Store className="w-4 h-4" />
                      {t('supplier_info')}
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <Label>{t('supplier_name')}</Label>
                        <Input
                          value={formData.supplier_name}
                          onChange={(e) => setFormData({...formData, supplier_name: e.target.value})}
                          placeholder="Emri i furnitorit"
                        />
                      </div>
                      <div>
                        <Label>NIPT {t('supplier')}</Label>
                        <Input
                          value={formData.supplier_vat}
                          onChange={(e) => setFormData({...formData, supplier_vat: e.target.value})}
                          placeholder="AL12345678X"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Invoice Info */}
                  <div className="border-t pt-4">
                    <h3 className="font-barlow font-bold text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
                      <FileText className="w-4 h-4" />
                      {t('invoice_info')}
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <Label>{t('invoice_number')}</Label>
                        <Input
                          value={formData.invoice_number}
                          onChange={(e) => setFormData({...formData, invoice_number: e.target.value})}
                          placeholder="FT-2026-001"
                        />
                      </div>
                      <div>
                        <Label>{t('invoice_date')}</Label>
                        <Input
                          type="date"
                          value={formData.invoice_date}
                          onChange={(e) => setFormData({...formData, invoice_date: e.target.value})}
                        />
                      </div>
                      <div>
                        <Label>{t('due_date')}</Label>
                        <Input
                          type="date"
                          value={formData.invoice_due_date}
                          onChange={(e) => setFormData({...formData, invoice_due_date: e.target.value})}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Notes */}
                  <div>
                    <Label>{t('notes')}</Label>
                    <Textarea
                      value={formData.notes}
                      onChange={(e) => setFormData({...formData, notes: e.target.value})}
                      placeholder={t('optional_notes')}
                      rows={2}
                    />
                  </div>

                  <div className="flex justify-end gap-3 pt-4 border-t">
                    <Button type="button" variant="outline" onClick={() => {
                      setShowDialog(false);
                      resetForm();
                    }}>
                      {t('cancel')}
                    </Button>
                    <Button type="submit" className="bg-brand-blue hover:bg-brand-blue/90">
                      {t('save')}
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </div>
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
                  €{totalMonthlyEur.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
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
                <p className="text-sm text-slate-500 uppercase tracking-tight">{t('total')} {t('yearly')}</p>
                <p className="font-mono text-2xl font-bold text-slate-800 dark:text-white">
                  €{totalYearly.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
                </p>
              </div>
              <TrendingUp className="w-10 h-10 text-slate-300" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-6">
            <p className="text-sm text-slate-500 uppercase tracking-tight mb-3">{t('cost_category')}</p>
            <div className="space-y-2 max-h-32 overflow-y-auto">
              {costsByCategory.map(cat => (
                <div key={cat.value} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    {getCategoryIcon(cat.value)}
                    <span className="truncate">{getCategoryLabel(cat.value)}</span>
                  </div>
                  <span className="font-mono">€{cat.total.toLocaleString('sq-AL')}</span>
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
            <Card key={cost.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm hover:border-brand-blue/50 transition-colors">
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-4 flex-1">
                    <div className="w-10 h-10 bg-slate-100 dark:bg-slate-800 rounded-sm flex items-center justify-center flex-shrink-0">
                      {getCategoryIcon(cost.category)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-manrope font-medium text-slate-800 dark:text-white">{cost.name}</h3>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <Badge variant="secondary">{getCategoryLabel(cost.category)}</Badge>
                        {cost.supplier_name && (
                          <Badge variant="outline" className="text-xs">
                            <Store className="w-3 h-3 mr-1" />
                            {cost.supplier_name}
                          </Badge>
                        )}
                        {cost.invoice_number && (
                          <Badge variant="outline" className="text-xs">
                            <FileText className="w-3 h-3 mr-1" />
                            {cost.invoice_number}
                          </Badge>
                        )}
                      </div>
                      {cost.notes && <p className="text-xs text-slate-400 mt-1">{cost.notes}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="font-mono text-lg font-bold text-brand-blue">
                        {cost.currency === 'ALL' ? `${cost.monthly_amount.toLocaleString()} Lek` : `€${cost.monthly_amount.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}`}
                      </p>
                      <p className="text-xs text-slate-400">/ {t('month').toLowerCase()}</p>
                    </div>
                    {canEditFinances && (
                      <div className="flex gap-1">
                        <Button size="sm" variant="ghost" onClick={() => openEditDialog(cost)}>
                          <Edit className="w-4 h-4" />
                        </Button>
                        <Button size="sm" variant="ghost" className="text-red-500" onClick={() => deleteCost(cost.id)}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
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

export default ShpenzimeAdministrativePage;
