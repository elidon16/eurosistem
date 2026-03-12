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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription } from '../components/ui/dialog';
import { Users, Plus, Search, Mail, Phone, Edit, Trash2, Shield, ChevronRight, Download, FileText, Briefcase, HardHat, Euro, Settings, Building2, UserMinus, UserPlus, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

// Default roles with colors
const DEFAULT_ROLES = [
  { value: 'dirigente', label: 'Drejtori', color: 'purple', icon: 'crown', isDefault: true },
  { value: 'supervisor', label: 'Mbikëqyrësi', color: 'yellow', icon: 'shield', isDefault: true },
  { value: 'capo_cantiere', label: 'Shefi i Kantierit', color: 'orange', icon: 'hardhat', isDefault: true },
  { value: 'operaio', label: 'Punëtor', color: 'green', icon: 'user', isDefault: true },
  { value: 'administrativ', label: 'Administrativ', color: 'blue', icon: 'briefcase', isDefault: true },
  { value: 'finanze', label: 'Financier', color: 'emerald', icon: 'euro', isDefault: true }
];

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
  const [statusFilter, setStatusFilter] = useState('all');
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [showRolesDialog, setShowRolesDialog] = useState(false);
  const [customRoles, setCustomRoles] = useState([]);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleColor, setNewRoleColor] = useState('gray');
  const [confirmDialog, setConfirmDialog] = useState({ open: false, type: null, userId: null, userName: '' });
  
  const [formData, setFormData] = useState({
    username: '',
    password: '',
    full_name: '',
    role: 'operaio',
    email: '',
    phone: '',
    tipo_dipendente: '',
    tariffa_oraria: '',
    tariffa_valuta: 'EUR',
    specializzazione: '',
    stipendio_mensile: '',
    stipendio_valuta: 'EUR',
    ruolo_admin: ''
  });

  // All available roles (default + custom)
  const allRoles = [...DEFAULT_ROLES, ...customRoles];
  
  // Role badge colors
  const getRoleBadgeColor = (role) => {
    const roleConfig = allRoles.find(r => r.value === role);
    if (roleConfig) {
      switch (roleConfig.color) {
        case 'purple': return 'bg-purple-500/10 text-purple-500 border-purple-500/30';
        case 'yellow': return 'bg-yellow-500/10 text-yellow-600 border-yellow-500/30';
        case 'orange': return 'bg-brand-orange/10 text-brand-orange border-brand-orange/30';
        case 'green': return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30';
        case 'blue': return 'bg-blue-500/10 text-blue-500 border-blue-500/30';
        case 'emerald': return 'bg-teal-500/10 text-teal-500 border-teal-500/30';
        case 'red': return 'bg-red-500/10 text-red-500 border-red-500/30';
        case 'pink': return 'bg-pink-500/10 text-pink-500 border-pink-500/30';
        default: return 'bg-slate-500/10 text-slate-500 border-slate-500/30';
      }
    }
    return 'bg-slate-500/10 text-slate-500 border-slate-500/30';
  };
  
  // Get role icon
  const getRoleIcon = (role) => {
    const roleConfig = allRoles.find(r => r.value === role);
    if (roleConfig) {
      switch (roleConfig.icon || roleConfig.color) {
        case 'purple':
        case 'crown': return <Shield className="w-6 h-6 text-purple-500" />;
        case 'yellow':
        case 'shield': return <Shield className="w-6 h-6 text-yellow-600" />;
        case 'orange':
        case 'hardhat': return <HardHat className="w-6 h-6 text-brand-orange" />;
        case 'blue':
        case 'briefcase': return <Briefcase className="w-6 h-6 text-blue-500" />;
        case 'emerald':
        case 'euro': return <Euro className="w-6 h-6 text-teal-500" />;
        default: return <Users className="w-6 h-6 text-emerald-500" />;
      }
    }
    return <Users className="w-6 h-6 text-slate-500" />;
  };
  
  // Get role label
  const getRoleLabel = (role) => {
    const roleConfig = allRoles.find(r => r.value === role);
    return roleConfig ? roleConfig.label : role;
  };

  useEffect(() => {
    fetchUsers();
    loadCustomRoles();
  }, []);
  
  const loadCustomRoles = () => {
    const saved = localStorage.getItem('custom_roles');
    if (saved) {
      setCustomRoles(JSON.parse(saved));
    }
  };
  
  const saveCustomRoles = (roles) => {
    localStorage.setItem('custom_roles', JSON.stringify(roles));
    setCustomRoles(roles);
  };
  
  const addCustomRole = () => {
    if (!newRoleName.trim()) return;
    const newRole = {
      value: newRoleName.toLowerCase().replace(/\s+/g, '_'),
      label: newRoleName,
      color: newRoleColor,
      isDefault: false
    };
    const updated = [...customRoles, newRole];
    saveCustomRoles(updated);
    setNewRoleName('');
    setNewRoleColor('gray');
    toast.success('Roli u shtua');
  };
  
  const deleteCustomRole = (roleValue) => {
    const updated = customRoles.filter(r => r.value !== roleValue);
    saveCustomRoles(updated);
    toast.success('Roli u fshi');
  };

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
        tariffa_valuta: formData.tariffa_valuta || 'EUR',
        stipendio_mensile: formData.stipendio_mensile ? parseFloat(formData.stipendio_mensile) : null,
        stipendio_valuta: formData.stipendio_valuta || 'EUR'
      };
      await axios.post(`${API}/users`, payload);
      toast.success('Përdoruesi u krijua');
      setShowNewDialog(false);
      setFormData({
        username: '', password: '', full_name: '',
        role: 'operaio', email: '', phone: '',
        tipo_dipendente: '', tariffa_oraria: '', tariffa_valuta: 'EUR',
        specializzazione: '', stipendio_mensile: '', stipendio_valuta: 'EUR',
        ruolo_admin: ''
      });
      fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.detail);
    }
  };

  const openConfirmDialog = (type, userId, userName) => {
    setConfirmDialog({ open: true, type, userId, userName });
  };

  const closeConfirmDialog = () => {
    setConfirmDialog({ open: false, type: null, userId: null, userName: '' });
  };

  const handleConfirmAction = async () => {
    const { type, userId } = confirmDialog;
    closeConfirmDialog();
    
    try {
      if (type === 'deactivate') {
        await axios.delete(`${API}/users/${userId}`);
        toast.success(t('user_deactivated_msg'));
      } else if (type === 'delete') {
        await axios.delete(`${API}/users/${userId}/permanent`);
        toast.success('Përdoruesi u fshi përgjithmonë');
      } else if (type === 'reactivate') {
        await axios.put(`${API}/users/${userId}/reactivate`);
        toast.success('Përdoruesi u riaktivizua');
      }
      fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const filteredUsers = users.filter(u => {
    const matchesSearch = u.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          u.username.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    const matchesStatus = statusFilter === 'all' || 
                          (statusFilter === 'active' && u.active !== false) ||
                          (statusFilter === 'inactive' && u.active === false);
    return matchesSearch && matchesRole && matchesStatus;
  }).sort((a, b) => {
    // Utenti inattivi in fondo alla lista
    if (a.active === false && b.active !== false) return 1;
    if (a.active !== false && b.active === false) return -1;
    // Poi ordina alfabeticamente per nome
    return a.full_name.localeCompare(b.full_name);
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
        
        <div className="flex gap-2 flex-wrap">
          <Button 
            variant="outline"
            onClick={() => setShowRolesDialog(true)}
            data-testid="manage-roles-btn"
          >
            <Settings className="w-4 h-4 mr-2" />
            Menaxho Rolet
          </Button>
          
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
                link.download = `Dosja_Kompanise_${new Date().toISOString().split('T')[0]}.pdf`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                toast.success('Dosja e kompanisë u shkarkua');
              } catch (err) {
                toast.error(t('error'));
              }
            }}
            data-testid="download-dossier-azienda-btn"
          >
            <FileText className="w-4 h-4 mr-2" />
            Dosja e Kompanisë
          </Button>
          
          <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
          <DialogTrigger asChild>
            <Button className="bg-brand-blue hover:bg-brand-blue/90 font-barlow uppercase tracking-wide" data-testid="new-user-btn">
              <Plus className="w-4 h-4 mr-2" />
              {t('new_user')}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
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
                    {allRoles.map(role => (
                      <SelectItem key={role.value} value={role.value}>
                        <span className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${
                            role.color === 'purple' ? 'bg-purple-500' :
                            role.color === 'yellow' ? 'bg-yellow-500' :
                            role.color === 'orange' ? 'bg-brand-orange' :
                            role.color === 'green' ? 'bg-emerald-500' :
                            role.color === 'blue' ? 'bg-blue-500' :
                            role.color === 'emerald' ? 'bg-teal-500' :
                            role.color === 'red' ? 'bg-red-500' :
                            role.color === 'pink' ? 'bg-pink-500' :
                            'bg-slate-500'
                          }`} />
                          {role.label}
                        </span>
                      </SelectItem>
                    ))}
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
                    <Label>Tarifa për Orë</Label>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        step="0.01"
                        value={formData.tariffa_oraria}
                        onChange={(e) => setFormData({...formData, tariffa_oraria: e.target.value})}
                        placeholder="15.00"
                        className="flex-1"
                      />
                      <Select value={formData.tariffa_valuta} onValueChange={(v) => setFormData({...formData, tariffa_valuta: v})}>
                        <SelectTrigger className="w-24">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="EUR">EUR</SelectItem>
                          <SelectItem value="LEK">LEK</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div>
                    <Label>Specializimi</Label>
                    <Select value={formData.specializzazione} onValueChange={(v) => setFormData({...formData, specializzazione: v === 'none' ? '' : v})}>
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
                    <Label>Paga Mujore</Label>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        step="0.01"
                        value={formData.stipendio_mensile}
                        onChange={(e) => setFormData({...formData, stipendio_mensile: e.target.value})}
                        placeholder="1500.00"
                        className="flex-1"
                      />
                      <Select value={formData.stipendio_valuta} onValueChange={(v) => setFormData({...formData, stipendio_valuta: v})}>
                        <SelectTrigger className="w-24">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="EUR">EUR</SelectItem>
                          <SelectItem value="LEK">LEK</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div>
                    <Label>Roli Administrativ</Label>
                    <Select value={formData.ruolo_admin} onValueChange={(v) => setFormData({...formData, ruolo_admin: v === 'none' ? '' : v})}>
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
            {allRoles.map(role => (
              <SelectItem key={role.value} value={role.value}>{role.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full md:w-36">
            <SelectValue placeholder="Statusi" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Të gjithë</SelectItem>
            <SelectItem value="active">Aktivë</SelectItem>
            <SelectItem value="inactive">Joaktivë</SelectItem>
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
                  <div className={`w-12 h-12 rounded-sm flex items-center justify-center ${getRoleBadgeColor(user.role).split(' ')[0]}`}>
                    {getRoleIcon(user.role)}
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
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge className={getRoleBadgeColor(user.role)}>
                    {getRoleLabel(user.role)}
                  </Badge>
                  {user.tipo_dipendente && (
                    <Badge className={user.tipo_dipendente === 'teknik' 
                      ? 'bg-amber-500/10 text-amber-600 border-amber-500/30' 
                      : 'bg-indigo-500/10 text-indigo-500 border-indigo-500/30'
                    }>
                      {user.tipo_dipendente === 'teknik' ? '👷 Teknik' : '🏢 Admin'}
                    </Badge>
                  )}
                </div>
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
              
              {user.active !== false && user.role !== 'dirigente' && (
                <div className="flex justify-end gap-2 mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
                  <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); openConfirmDialog('deactivate', user.id, user.full_name); }} title="Çaktivizo" data-testid={`deactivate-btn-${user.id}`}>
                    <UserMinus className="w-4 h-4 text-amber-500" />
                  </Button>
                </div>
              )}
              
              {user.active === false && user.role !== 'dirigente' && (
                <div className="flex justify-end gap-2 mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
                  <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); openConfirmDialog('reactivate', user.id, user.full_name); }} title="Riaktivizo" data-testid={`reactivate-btn-${user.id}`}>
                    <UserPlus className="w-4 h-4 text-green-500" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); openConfirmDialog('delete', user.id, user.full_name); }} title="Fshi përgjithmonë" data-testid={`delete-btn-${user.id}`}>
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
      
      {/* Roles Management Dialog */}
      <Dialog open={showRolesDialog} onOpenChange={setShowRolesDialog}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-barlow uppercase flex items-center gap-2">
              <Settings className="w-5 h-5" />
              Menaxho Rolet
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4 pt-4">
            {/* Default Roles */}
            <div>
              <Label className="text-sm font-semibold text-slate-500 uppercase tracking-wide">
                Rolet e Sistemit (të palëvizshme)
              </Label>
              <div className="mt-2 space-y-2">
                {DEFAULT_ROLES.map(role => (
                  <div 
                    key={role.value}
                    className={`flex items-center justify-between p-3 rounded-ios ${isDark ? 'bg-ios-dark-secondary-bg' : 'bg-ios-bg'}`}
                  >
                    <div className="flex items-center gap-3">
                      <span className={`w-3 h-3 rounded-full ${
                        role.color === 'purple' ? 'bg-purple-500' :
                        role.color === 'yellow' ? 'bg-yellow-500' :
                        role.color === 'orange' ? 'bg-brand-orange' :
                        role.color === 'green' ? 'bg-emerald-500' :
                        role.color === 'blue' ? 'bg-blue-500' :
                        role.color === 'emerald' ? 'bg-teal-500' :
                        'bg-slate-500'
                      }`} />
                      <span className="font-medium">{role.label}</span>
                    </div>
                    <Badge variant="secondary" className="text-xs">Default</Badge>
                  </div>
                ))}
              </div>
            </div>
            
            {/* Custom Roles */}
            <div>
              <Label className="text-sm font-semibold text-slate-500 uppercase tracking-wide">
                Rolet e Personalizuara
              </Label>
              <div className="mt-2 space-y-2">
                {customRoles.length === 0 ? (
                  <p className="text-sm text-slate-500 italic py-2">Asnjë rol i personalizuar</p>
                ) : (
                  customRoles.map(role => (
                    <div 
                      key={role.value}
                      className={`flex items-center justify-between p-3 rounded-ios ${isDark ? 'bg-ios-dark-secondary-bg' : 'bg-ios-bg'}`}
                    >
                      <div className="flex items-center gap-3">
                        <span className={`w-3 h-3 rounded-full ${
                          role.color === 'purple' ? 'bg-purple-500' :
                          role.color === 'yellow' ? 'bg-yellow-500' :
                          role.color === 'orange' ? 'bg-brand-orange' :
                          role.color === 'green' ? 'bg-emerald-500' :
                          role.color === 'blue' ? 'bg-blue-500' :
                          role.color === 'red' ? 'bg-red-500' :
                          role.color === 'pink' ? 'bg-pink-500' :
                          'bg-slate-500'
                        }`} />
                        <span className="font-medium">{role.label}</span>
                      </div>
                      <Button 
                        size="sm" 
                        variant="ghost" 
                        onClick={() => deleteCustomRole(role.value)}
                        className="text-red-500 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </div>
            
            {/* Add New Role */}
            <div className={`p-4 rounded-ios border-2 border-dashed ${isDark ? 'border-ios-dark-separator' : 'border-ios-separator'}`}>
              <Label className="text-sm font-semibold">Shto Rol të Ri</Label>
              <div className="flex gap-2 mt-2">
                <Input
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="Emri i rolit..."
                  className="flex-1"
                />
                <Select value={newRoleColor} onValueChange={setNewRoleColor}>
                  <SelectTrigger className="w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="gray">
                      <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-slate-500" />Gri</span>
                    </SelectItem>
                    <SelectItem value="red">
                      <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-red-500" />Kuq</span>
                    </SelectItem>
                    <SelectItem value="pink">
                      <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-pink-500" />Rozë</span>
                    </SelectItem>
                    <SelectItem value="purple">
                      <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-purple-500" />Vjollcë</span>
                    </SelectItem>
                    <SelectItem value="blue">
                      <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-blue-500" />Blu</span>
                    </SelectItem>
                    <SelectItem value="green">
                      <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-emerald-500" />Gjelbër</span>
                    </SelectItem>
                    <SelectItem value="yellow">
                      <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-yellow-500" />Verdhë</span>
                    </SelectItem>
                    <SelectItem value="orange">
                      <span className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-brand-orange" />Portokall</span>
                    </SelectItem>
                  </SelectContent>
                </Select>
                <Button onClick={addCustomRole} className="bg-brand-blue hover:bg-brand-blue/90">
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
            </div>
            
            <div className="flex justify-end pt-2">
              <Button variant="outline" onClick={() => setShowRolesDialog(false)}>
                Mbyll
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirmation Dialog */}
      <Dialog open={confirmDialog.open} onOpenChange={(open) => !open && closeConfirmDialog()}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-barlow uppercase">
              <AlertTriangle className={`w-5 h-5 ${
                confirmDialog.type === 'delete' ? 'text-red-500' :
                confirmDialog.type === 'deactivate' ? 'text-amber-500' :
                'text-green-500'
              }`} />
              {confirmDialog.type === 'delete' ? 'Fshi Përdoruesin' :
               confirmDialog.type === 'deactivate' ? 'Çaktivizo Përdoruesin' :
               'Riaktivizo Përdoruesin'}
            </DialogTitle>
            <DialogDescription className="pt-2">
              {confirmDialog.type === 'delete' && (
                <>Jeni i sigurt që dëshironi të fshini përgjithmonë <strong>{confirmDialog.userName}</strong>? Ky veprim nuk mund të kthehet!</>
              )}
              {confirmDialog.type === 'deactivate' && (
                <>Jeni i sigurt që dëshironi të çaktivizoni <strong>{confirmDialog.userName}</strong>?</>
              )}
              {confirmDialog.type === 'reactivate' && (
                <>Dëshironi të riaktivizoni <strong>{confirmDialog.userName}</strong>?</>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={closeConfirmDialog}>
              Anulo
            </Button>
            <Button 
              onClick={handleConfirmAction}
              className={
                confirmDialog.type === 'delete' ? 'bg-red-600 hover:bg-red-700' :
                confirmDialog.type === 'deactivate' ? 'bg-amber-500 hover:bg-amber-600' :
                'bg-green-600 hover:bg-green-700'
              }
            >
              {confirmDialog.type === 'delete' ? 'Fshi' :
               confirmDialog.type === 'deactivate' ? 'Çaktivizo' :
               'Riaktivizo'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default UsersPage;
