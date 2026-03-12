import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { Users, Plus, Search, Mail, Phone, Edit, Trash2, Shield, ChevronRight, Download, FileText, Briefcase, HardHat, Euro } from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const SPECIALIZZAZIONI_TEKNIK = [
  { value: 'elektricist', label: 'Elektricist' },
  { value: 'instalues', label: 'Instalues' },
  { value: 'teknik_larte', label: 'Teknik i Lartë' },
  { value: 'altro', label: 'Tjetër' }
];

const RUOLI_ADMIN = [
  { value: 'kontabilist', label: 'Kontabilist' },
  { value: 'sekretar', label: 'Sekretar' },
  { value: 'manager', label: 'Manager' },
  { value: 'altro', label: 'Tjetër' }
];

const UsersPage = () => {
  const { t } = useLanguage();
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [showNewDialog, setShowNewDialog] = useState(false);
  
  const [formData, setFormData] = useState({
    username: '',
    password: '',
    full_name: '',
    role: 'operaio',
    email: '',
    phone: '',
    tipo_dipendente: '',
    tariffa_oraria: '',
    specializzazione: '',
    stipendio_mensile: '',
    ruolo_admin: ''
  });

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      const res = await axios.get(`${API}/users`);
      setUsers(res.data);
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...formData,
        tariffa_oraria: formData.tariffa_oraria ? parseFloat(formData.tariffa_oraria) : null,
        stipendio_mensile: formData.stipendio_mensile ? parseFloat(formData.stipendio_mensile) : null
      };
      await axios.post(`${API}/users`, payload);
      toast.success('Përdoruesi u krijua');
      setShowNewDialog(false);
      setFormData({
        username: '', password: '', full_name: '',
        role: 'operaio', email: '', phone: '',
        tipo_dipendente: '', tariffa_oraria: '', specializzazione: '',
        stipendio_mensile: '', ruolo_admin: ''
      });
      fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Gabim');
    }
  };

  const deleteUser = async (userId) => {
    if (!window.confirm(t('deactivate_user_confirm'))) return;
    try {
      await axios.delete(`${API}/users/${userId}`);
      toast.success(t('user_deactivated_msg'));
      fetchUsers();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const getRoleBadgeColor = (role) => {
    switch (role) {
      case 'supervisor': return 'bg-purple-500/10 text-purple-500 border-purple-500/30';
      case 'capo_cantiere': return 'bg-brand-blue/10 text-brand-blue border-brand-blue/30';
      default: return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30';
    }
  };

  const filteredUsers = users.filter(u => {
    const matchesSearch = u.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          u.username.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="users-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">
            {t('users')}
          </h1>
          <p className="font-manrope text-slate-500">{users.length} {t('total_users')}</p>
        </div>
        
        <div className="flex gap-2">
          <Button 
            variant="outline"
            onClick={async () => {
              try {
                const response = await axios.get(`${API}/dossier-ispezione/azienda/pdf`, {
                  responseType: 'blob'
                });
                const blob = new Blob([response.data], { type: 'application/pdf' });
                const url = window.URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = `Dossier_Aziendale_${new Date().toISOString().split('T')[0]}.pdf`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                toast.success('Dossier aziendale scaricato');
              } catch (err) {
                toast.error('Errore nel download');
              }
            }}
            data-testid="download-dossier-azienda-btn"
          >
            <FileText className="w-4 h-4 mr-2" />
            Dossier Aziendale
          </Button>
          
          <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
          <DialogTrigger asChild>
            <Button className="bg-brand-blue hover:bg-brand-blue/90 font-barlow uppercase tracking-wide" data-testid="new-user-btn">
              <Plus className="w-4 h-4 mr-2" />
              {t('new_user')}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="font-barlow uppercase">{t('new_user')}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4 pt-4">
              <div>
                <Label>{t('username')} *</Label>
                <Input
                  value={formData.username}
                  onChange={(e) => setFormData({...formData, username: e.target.value})}
                  placeholder="nome.cognome"
                  required
                  data-testid="user-username-input"
                />
              </div>
              <div>
                <Label>{t('password')} *</Label>
                <Input
                  type="password"
                  value={formData.password}
                  onChange={(e) => setFormData({...formData, password: e.target.value})}
                  placeholder="••••••••"
                  required
                  data-testid="user-password-input"
                />
              </div>
              <div>
                <Label>{t('full_name')} *</Label>
                <Input
                  value={formData.full_name}
                  onChange={(e) => setFormData({...formData, full_name: e.target.value})}
                  placeholder="Mario Rossi"
                  required
                  data-testid="user-fullname-input"
                />
              </div>
              <div>
                <Label>{t('role')} *</Label>
                <Select value={formData.role} onValueChange={(v) => setFormData({...formData, role: v})}>
                  <SelectTrigger data-testid="user-role-select">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="supervisor">{t('supervisor')}</SelectItem>
                    <SelectItem value="capo_cantiere">{t('capo_cantiere')}</SelectItem>
                    <SelectItem value="operaio">{t('operaio')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t('email')}</Label>
                <Input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({...formData, email: e.target.value})}
                  placeholder="email@example.com"
                />
              </div>
              <div>
                <Label>{t('phone')}</Label>
                <Input
                  value={formData.phone}
                  onChange={(e) => setFormData({...formData, phone: e.target.value})}
                  placeholder="+355 ..."
                />
              </div>
              
              {/* Employee Type Selection */}
              <div className={`p-4 rounded-ios ${isDark ? 'bg-ios-dark-secondary-bg' : 'bg-ios-bg'}`}>
                <Label className="mb-3 block font-semibold">Lloji i Punëtorit</Label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setFormData({...formData, tipo_dipendente: 'teknik', stipendio_mensile: '', ruolo_admin: ''})}
                    className={`p-4 rounded-ios border-2 transition-all ${
                      formData.tipo_dipendente === 'teknik'
                        ? 'border-brand-orange bg-brand-orange/10'
                        : isDark ? 'border-ios-dark-separator hover:border-brand-orange/50' : 'border-ios-separator hover:border-brand-orange/50'
                    }`}
                  >
                    <HardHat className={`w-8 h-8 mx-auto mb-2 ${formData.tipo_dipendente === 'teknik' ? 'text-brand-orange' : ''}`} />
                    <p className="font-semibold">Teknik</p>
                    <p className={`text-xs ${isDark ? 'text-ios-dark-text-secondary' : 'text-ios-text-secondary'}`}>Punon në kantier</p>
                  </button>
                  
                  <button
                    type="button"
                    onClick={() => setFormData({...formData, tipo_dipendente: 'administrativ', tariffa_oraria: '', specializzazione: ''})}
                    className={`p-4 rounded-ios border-2 transition-all ${
                      formData.tipo_dipendente === 'administrativ'
                        ? 'border-brand-orange bg-brand-orange/10'
                        : isDark ? 'border-ios-dark-separator hover:border-brand-orange/50' : 'border-ios-separator hover:border-brand-orange/50'
                    }`}
                  >
                    <Briefcase className={`w-8 h-8 mx-auto mb-2 ${formData.tipo_dipendente === 'administrativ' ? 'text-brand-orange' : ''}`} />
                    <p className="font-semibold">Administrativ</p>
                    <p className={`text-xs ${isDark ? 'text-ios-dark-text-secondary' : 'text-ios-text-secondary'}`}>Punon në zyrë</p>
                  </button>
                </div>
              </div>
              
              {/* Teknik Fields */}
              {formData.tipo_dipendente === 'teknik' && (
                <div className="space-y-4">
                  <div>
                    <Label>Tarifa për Orë (€/orë)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={formData.tariffa_oraria}
                      onChange={(e) => setFormData({...formData, tariffa_oraria: e.target.value})}
                      placeholder="15.00"
                    />
                  </div>
                  <div>
                    <Label>Specializimi</Label>
                    <Select value={formData.specializzazione || 'none'} onValueChange={(v) => setFormData({...formData, specializzazione: v === 'none' ? '' : v})}>
                      <SelectTrigger>
                        <SelectValue placeholder="Zgjidh..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Zgjidh...</SelectItem>
                        {SPECIALIZZAZIONI_TEKNIK.map(s => (
                          <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
              
              {/* Administrativ Fields */}
              {formData.tipo_dipendente === 'administrativ' && (
                <div className="space-y-4">
                  <div>
                    <Label>Paga Mujore (€/muaj)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={formData.stipendio_mensile}
                      onChange={(e) => setFormData({...formData, stipendio_mensile: e.target.value})}
                      placeholder="1500.00"
                    />
                  </div>
                  <div>
                    <Label>Roli Administrativ</Label>
                    <Select value={formData.ruolo_admin || 'none'} onValueChange={(v) => setFormData({...formData, ruolo_admin: v === 'none' ? '' : v})}>
                      <SelectTrigger>
                        <SelectValue placeholder="Zgjidh..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Zgjidh...</SelectItem>
                        {RUOLI_ADMIN.map(r => (
                          <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
              
              <div className="flex justify-end gap-3 pt-4">
                <Button type="button" variant="outline" onClick={() => setShowNewDialog(false)}>
                  {t('cancel')}
                </Button>
                <Button type="submit" className="bg-brand-blue hover:bg-brand-blue/90" data-testid="submit-user-btn">
                  {t('create')}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder={t('search')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
            data-testid="search-users-input"
          />
        </div>
        <Select value={roleFilter} onValueChange={setRoleFilter}>
          <SelectTrigger className="w-full md:w-48">
            <SelectValue placeholder={t('role')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('all_roles')}</SelectItem>
            <SelectItem value="supervisor">{t('supervisor')}</SelectItem>
            <SelectItem value="capo_cantiere">{t('capo_cantiere')}</SelectItem>
            <SelectItem value="operaio">{t('operaio')}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Users Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredUsers.map((user) => (
          <Card 
            key={user.id}
            className={`bg-white dark:bg-slate-900 border rounded-sm transition-all cursor-pointer ${!user.active ? 'opacity-50' : 'border-slate-200 dark:border-slate-800 hover:border-brand-blue/50 hover:shadow-md'}`}
            onClick={() => navigate(`/users/${user.id}`)}
            data-testid={`user-card-${user.id}`}
          >
            <CardContent className="p-4">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className={`w-12 h-12 rounded-sm flex items-center justify-center ${user.role === 'supervisor' ? 'bg-purple-500/10' : user.role === 'capo_cantiere' ? 'bg-brand-blue/10' : 'bg-emerald-500/10'}`}>
                    {user.role === 'supervisor' ? (
                      <Shield className="w-6 h-6 text-purple-500" />
                    ) : (
                      <Users className={`w-6 h-6 ${user.role === 'capo_cantiere' ? 'text-brand-blue' : 'text-emerald-500'}`} />
                    )}
                  </div>
                  <div>
                    <p className="font-barlow font-bold text-slate-800 dark:text-white uppercase">
                      {user.full_name}
                    </p>
                    <p className="text-sm text-slate-500">@{user.username}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {!user.active && <Badge variant="secondary">{t('inactive')}</Badge>}
                  <ChevronRight className="w-5 h-5 text-slate-400" />
                </div>
              </div>
              
              <div className="space-y-2 text-sm">
                <Badge className={getRoleBadgeColor(user.role)}>
                  {t(user.role)}
                </Badge>
                {user.email && (
                  <p className="flex items-center gap-2 text-slate-500">
                    <Mail className="w-4 h-4" />
                    {user.email}
                  </p>
                )}
                {user.phone && (
                  <p className="flex items-center gap-2 text-slate-500">
                    <Phone className="w-4 h-4" />
                    {user.phone}
                  </p>
                )}
              </div>
              
              {user.active && user.role !== 'supervisor' && (
                <div className="flex justify-end gap-2 mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
                  <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); deleteUser(user.id); }}>
                    <Trash2 className="w-4 h-4 text-red-500" />
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {filteredUsers.length === 0 && (
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-12 text-center">
            <Users className="w-16 h-16 mx-auto text-slate-300 dark:text-slate-600 mb-4" />
            <p className="text-slate-500">{t('no_users_found')}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default UsersPage;
