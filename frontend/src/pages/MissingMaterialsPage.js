import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { 
  Package, Plus, Search, AlertTriangle, CheckCircle, Clock, 
  Building2, User, Calendar, Filter
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const MissingMaterialsPage = () => {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [materials, setMaterials] = useState([]);
  const [cantieri, setCantieri] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [cantiereFilter, setCantiereFilter] = useState('all');
  
  const [formData, setFormData] = useState({
    cantiere_id: '',
    product_name: '',
    quantity: 1,
    unit: 'pz',
    urgency: 'normale',
    notes: ''
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [materialsRes, cantieriRes] = await Promise.all([
        axios.get(`${API}/materiali?is_missing=true`),
        axios.get(`${API}/cantieri`)
      ]);
      setMaterials(materialsRes.data);
      setCantieri(cantieriRes.data.filter(c => c.status === 'attivo'));
    } catch (err) {
      console.error('Error:', err);
      toast.error(t('error'));
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({
      cantiere_id: '',
      product_name: '',
      quantity: 1,
      unit: 'pz',
      urgency: 'normale',
      notes: ''
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.cantiere_id || !formData.product_name) {
      toast.error(t('fill_required_fields'));
      return;
    }
    
    try {
      await axios.post(`${API}/materiali`, {
        ...formData,
        is_missing: true
      });
      toast.success(t('material_request_sent'));
      setShowDialog(false);
      resetForm();
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const handleStatusChange = async (materialId, newStatus) => {
    try {
      await axios.put(`${API}/materiali/${materialId}/status?status=${newStatus}`);
      toast.success(t('status_updated'));
      fetchData();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'pending':
        return <Badge className="bg-yellow-100 text-yellow-800"><Clock className="w-3 h-3 mr-1" />{t('pending')}</Badge>;
      case 'ordered':
        return <Badge className="bg-blue-100 text-blue-800"><Package className="w-3 h-3 mr-1" />{t('ordered')}</Badge>;
      case 'delivered':
        return <Badge className="bg-green-100 text-green-800"><CheckCircle className="w-3 h-3 mr-1" />{t('delivered')}</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getUrgencyBadge = (urgency) => {
    switch (urgency) {
      case 'urgente':
        return <Badge className="bg-red-500 text-white"><AlertTriangle className="w-3 h-3 mr-1" />{t('urgent')}</Badge>;
      case 'alta':
        return <Badge className="bg-orange-500 text-white">{t('high')}</Badge>;
      case 'normale':
        return <Badge variant="outline">{t('normal')}</Badge>;
      case 'bassa':
        return <Badge variant="secondary">{t('low')}</Badge>;
      default:
        return null;
    }
  };

  const filteredMaterials = materials.filter(m => {
    const matchesSearch = m.product_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.cantiere_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.requested_by_name?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || m.status === statusFilter;
    const matchesCantiere = cantiereFilter === 'all' || m.cantiere_id === cantiereFilter;
    return matchesSearch && matchesStatus && matchesCantiere;
  });

  const canChangeStatus = user?.role === 'dirigente' || user?.role === 'supervisor' || user?.role === 'finanze';

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="missing-materials-page">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {t('missing_materials')}
          </h1>
          <p className="text-slate-600 dark:text-slate-400">
            {t('missing_materials_desc')}
          </p>
        </div>
        
        <Dialog open={showDialog} onOpenChange={setShowDialog}>
          <DialogTrigger asChild>
            <Button onClick={resetForm} data-testid="add-material-btn">
              <Plus className="w-4 h-4 mr-2" />
              {t('report_missing')}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Package className="w-5 h-5" />
                {t('report_missing_material')}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4 pt-2">
              <div>
                <Label>{t('site')} *</Label>
                <Select 
                  value={formData.cantiere_id} 
                  onValueChange={(v) => setFormData({...formData, cantiere_id: v})}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t('select_site')} />
                  </SelectTrigger>
                  <SelectContent>
                    {cantieri.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        <div className="flex items-center gap-2">
                          <Building2 className="w-4 h-4" />
                          {c.name}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              
              <div>
                <Label>{t('material_name')} *</Label>
                <Input
                  value={formData.product_name}
                  onChange={(e) => setFormData({...formData, product_name: e.target.value})}
                  placeholder={t('material_name_placeholder')}
                  required
                />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>{t('quantity')} *</Label>
                  <Input
                    type="number"
                    min="1"
                    step="0.1"
                    value={formData.quantity}
                    onChange={(e) => setFormData({...formData, quantity: parseFloat(e.target.value) || 1})}
                    required
                  />
                </div>
                <div>
                  <Label>{t('unit')}</Label>
                  <Select 
                    value={formData.unit} 
                    onValueChange={(v) => setFormData({...formData, unit: v})}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pz">pz (pezzi)</SelectItem>
                      <SelectItem value="m">m (metri)</SelectItem>
                      <SelectItem value="kg">kg</SelectItem>
                      <SelectItem value="lt">lt (litri)</SelectItem>
                      <SelectItem value="rotolo">rotolo</SelectItem>
                      <SelectItem value="scatola">scatola</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              
              <div>
                <Label>{t('urgency')}</Label>
                <Select 
                  value={formData.urgency} 
                  onValueChange={(v) => setFormData({...formData, urgency: v})}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bassa">{t('low')}</SelectItem>
                    <SelectItem value="normale">{t('normal')}</SelectItem>
                    <SelectItem value="alta">{t('high')}</SelectItem>
                    <SelectItem value="urgente">
                      <span className="text-red-500 font-medium">{t('urgent')}</span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <div>
                <Label>{t('notes')}</Label>
                <Textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({...formData, notes: e.target.value})}
                  placeholder={t('notes_placeholder')}
                  rows={2}
                />
              </div>
              
              <div className="flex justify-end gap-2 pt-4">
                <Button type="button" variant="outline" onClick={() => setShowDialog(false)}>
                  {t('cancel')}
                </Button>
                <Button type="submit" data-testid="submit-material-btn">
                  {t('send_request')}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder={t('search')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select value={cantiereFilter} onValueChange={setCantiereFilter}>
          <SelectTrigger className="w-48">
            <Building2 className="w-4 h-4 mr-2" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('all_sites')}</SelectItem>
            {cantieri.map((c) => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40">
            <Filter className="w-4 h-4 mr-2" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('all_status')}</SelectItem>
            <SelectItem value="pending">{t('pending')}</SelectItem>
            <SelectItem value="ordered">{t('ordered')}</SelectItem>
            <SelectItem value="delivered">{t('delivered')}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Materials List */}
      {filteredMaterials.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Package className="w-12 h-12 mx-auto text-slate-300 mb-4" />
            <p className="text-slate-500">{t('no_missing_materials')}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredMaterials.map((material) => (
            <Card key={material.id} className="hover:shadow-md transition-shadow" data-testid={`material-card-${material.id}`}>
              <CardContent className="p-4">
                <div className="flex flex-col sm:flex-row justify-between items-start gap-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <h3 className="font-semibold text-lg">{material.product_name}</h3>
                      {getUrgencyBadge(material.urgency)}
                      {getStatusBadge(material.status)}
                    </div>
                    <div className="flex flex-wrap gap-4 text-sm text-slate-500 mt-2">
                      <span className="flex items-center gap-1">
                        <Building2 className="w-4 h-4" />
                        {material.cantiere_name}
                      </span>
                      <span className="flex items-center gap-1">
                        <Package className="w-4 h-4" />
                        {material.quantity} {material.unit}
                      </span>
                      <span className="flex items-center gap-1">
                        <User className="w-4 h-4" />
                        {material.requested_by_name}
                      </span>
                      <span className="flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        {new Date(material.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    {material.notes && (
                      <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 italic">
                        "{material.notes}"
                      </p>
                    )}
                  </div>
                  
                  {canChangeStatus && material.status !== 'delivered' && (
                    <div className="flex gap-2">
                      {material.status === 'pending' && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleStatusChange(material.id, 'ordered')}
                        >
                          <Package className="w-4 h-4 mr-1" />
                          {t('mark_ordered')}
                        </Button>
                      )}
                      {material.status === 'ordered' && (
                        <Button
                          size="sm"
                          className="bg-green-600 hover:bg-green-700"
                          onClick={() => handleStatusChange(material.id, 'delivered')}
                        >
                          <CheckCircle className="w-4 h-4 mr-1" />
                          {t('mark_delivered')}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default MissingMaterialsPage;
