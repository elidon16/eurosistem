import React, { useState, useEffect } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { NotificationButton } from '../hooks/usePushNotifications';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import EuroSistemLogo from './EuroSistemLogo';
import { 
  LayoutDashboard, Building2, Users, Package, Clock,
  FileText, Settings, LogOut, Menu, X, Bell, Zap,
  MessageSquare, ChevronDown, ChevronRight, AlertTriangle, CalendarDays,
  Euro, DollarSign, TrendingUp, Wallet, ClipboardList,
  Truck, Warehouse, ShoppingCart, Bot, Banknote, Calendar, MapPin, Shield,
  Home, Briefcase, CreditCard, Boxes, Cog
} from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const MainLayout = ({ children }) => {
  const { user, logout, isDirigente, isSupervisor, isFinanze, isCapoCantiere, isOperaio, canViewFinances } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadAlerts, setUnreadAlerts] = useState(0);
  const [expandedGroups, setExpandedGroups] = useState({});

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

  // Auto-expand the group containing the current route
  useEffect(() => {
    const currentPath = location.pathname;
    const groups = getNavGroups();
    
    groups.forEach(group => {
      if (group.items) {
        const hasActiveItem = group.items.some(item => currentPath === item.to || currentPath.startsWith(item.to + '/'));
        if (hasActiveItem) {
          setExpandedGroups(prev => ({ ...prev, [group.id]: true }));
        }
      }
    });
  }, [location.pathname]);

  const fetchNotifications = async () => {
    try {
      const res = await axios.get(`${API}/notifiche`);
      setUnreadNotifications(res.data.filter(n => !n.read).length);
      
      if (isDirigente || isSupervisor) {
        const alertsRes = await axios.get(`${API}/alerts?resolved=false`);
        setUnreadAlerts(alertsRes.data.length);
      }
    } catch (err) {
      console.error('Error fetching notifications:', err);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const toggleGroup = (groupId) => {
    setExpandedGroups(prev => ({
      ...prev,
      [groupId]: !prev[groupId]
    }));
  };

  // Define navigation groups based on role
  const getNavGroups = () => {
    const groups = [];

    // 1. Dashboard - Always visible
    groups.push({
      id: 'dashboard',
      label: 'Paneli',
      icon: Home,
      to: '/dashboard',
      single: true
    });

    // 2. Menaxhimi (Gestione)
    const menaxhimiItems = [];
    menaxhimiItems.push({ to: '/cantieri', icon: Building2, label: 'Kantieret' });
    
    if (isDirigente || isSupervisor) {
      menaxhimiItems.push({ to: '/users', icon: Users, label: 'Përdoruesit' });
    }
    
    if (isDirigente || isFinanze) {
      menaxhimiItems.push({ to: '/suppliers', icon: Truck, label: 'Furnitorët' });
      menaxhimiItems.push({ to: '/subappalti', icon: Briefcase, label: 'Nënkontraktimet' });
    }

    if (menaxhimiItems.length > 0) {
      groups.push({
        id: 'menaxhimi',
        label: 'Menaxhimi',
        icon: Users,
        items: menaxhimiItems
      });
    }

    // 3. Financiar
    if (isDirigente || isFinanze) {
      groups.push({
        id: 'financiar',
        label: 'Financiar',
        icon: CreditCard,
        items: [
          { to: '/preventivi', icon: FileText, label: 'Preventivat' },
          { to: '/invoices', icon: Euro, label: 'Faturat' },
          { to: '/purchase-invoices', icon: ShoppingCart, label: 'Faturat e Blerjes' },
          { to: '/cassa', icon: Banknote, label: 'Arka' },
          { to: '/fixed-costs', icon: DollarSign, label: 'Shpenzimet Administrative' },
          { to: '/payroll', icon: Wallet, label: 'Pagat' },
          { to: '/cost-report', icon: TrendingUp, label: 'Raporti i Kostove' },
        ]
      });
    }

    // 4. Operativ
    const operativItems = [];
    
    if (isDirigente || isFinanze) {
      operativItems.push({ to: '/products', icon: Package, label: 'Produktet' });
    }
    
    if (isDirigente || isSupervisor) {
      operativItems.push({ to: '/assignments', icon: CalendarDays, label: 'Caktimet' });
    }
    
    if (isDirigente || isFinanze || isSupervisor) {
      operativItems.push({ to: '/warehouses', icon: Warehouse, label: 'Magazinat' });
    }
    
    if (isDirigente || isFinanze) {
      operativItems.push({ to: '/checkin-map', icon: MapPin, label: 'Harta GPS' });
      operativItems.push({ to: '/vehicles', icon: Truck, label: 'Automjetet' });
      operativItems.push({ to: '/equipment', icon: Package, label: 'Pajisjet' });
      operativItems.push({ to: '/scadenzario', icon: Calendar, label: 'Kalendari i Afateve' });
      operativItems.push({ to: '/attendance-report', icon: ClipboardList, label: 'Raporti i Prezencave' });
      operativItems.push({ to: '/documenti-completezza', icon: Shield, label: 'Dokumentet e Inspektimit' });
    }

    if (operativItems.length > 0) {
      groups.push({
        id: 'operativ',
        label: 'Operativ',
        icon: Boxes,
        items: operativItems
      });
    }

    // 5. Sistem
    const sistemItems = [];
    
    if (isDirigente || isSupervisor || isFinanze) {
      sistemItems.push({ to: '/report', icon: FileText, label: 'Raporti' });
    }
    
    if (isDirigente || isFinanze) {
      sistemItems.push({ to: '/ai-assistant', icon: Bot, label: 'Asistenti IA' });
    }
    
    if (isDirigente || isSupervisor) {
      sistemItems.push({ to: '/alerts', icon: AlertTriangle, label: 'Alerte', badge: unreadAlerts });
    }
    
    sistemItems.push({ to: '/chat', icon: MessageSquare, label: 'Bisedë' });
    sistemItems.push({ to: '/notifications', icon: Bell, label: 'Njoftimet', badge: unreadNotifications });
    
    if (isDirigente || isSupervisor) {
      sistemItems.push({ to: '/feedback', icon: MessageSquare, label: 'Përshtypjet' });
    }
    
    if (isDirigente || isSupervisor || isFinanze) {
      sistemItems.push({ to: '/settings', icon: Settings, label: 'Cilësimet' });
    }

    if (sistemItems.length > 0) {
      groups.push({
        id: 'sistem',
        label: 'Sistemi',
        icon: Cog,
        items: sistemItems
      });
    }

    return groups;
  };

  const navGroups = getNavGroups();

  const NavItem = ({ item, onClick }) => (
    <NavLink
      to={item.to}
      onClick={onClick}
      className={({ isActive }) => `
        flex items-center justify-between px-4 py-2.5 rounded-sm font-manrope text-sm transition-colors ml-4
        ${isActive 
          ? 'bg-brand-blue text-white' 
          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}
      `}
      data-testid={`nav-${item.to.replace('/', '')}`}
    >
      <div className="flex items-center gap-3">
        <item.icon className="w-4 h-4" />
        <span className="text-sm">{item.label}</span>
      </div>
      {item.badge > 0 && (
        <Badge className="bg-red-500 text-white text-xs px-1.5 py-0.5 min-w-[20px] text-center">{item.badge}</Badge>
      )}
    </NavLink>
  );

  const NavGroup = ({ group }) => {
    const isExpanded = expandedGroups[group.id];
    const hasActiveItem = group.items?.some(item => 
      location.pathname === item.to || location.pathname.startsWith(item.to + '/')
    );
    const totalBadge = group.items?.reduce((sum, item) => sum + (item.badge || 0), 0) || 0;

    // Single item (Dashboard)
    if (group.single) {
      return (
        <NavLink
          to={group.to}
          onClick={() => setSidebarOpen(false)}
          className={({ isActive }) => `
            flex items-center gap-3 px-4 py-3 rounded-sm font-manrope text-sm transition-colors
            ${isActive 
              ? 'bg-brand-blue text-white' 
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}
          `}
          data-testid={`nav-${group.to.replace('/', '')}`}
        >
          <group.icon className="w-5 h-5" />
          <span className="font-medium">{group.label}</span>
        </NavLink>
      );
    }

    return (
      <div className="mb-1">
        {/* Group Header */}
        <button
          onClick={() => toggleGroup(group.id)}
          className={`
            w-full flex items-center justify-between px-4 py-3 rounded-sm font-manrope text-sm transition-colors
            ${hasActiveItem 
              ? 'bg-brand-blue/10 text-brand-blue dark:bg-brand-blue/20' 
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}
          `}
          data-testid={`nav-group-${group.id}`}
        >
          <div className="flex items-center gap-3">
            <group.icon className="w-5 h-5" />
            <span className="font-semibold">{group.label}</span>
          </div>
          <div className="flex items-center gap-2">
            {totalBadge > 0 && !isExpanded && (
              <Badge className="bg-red-500 text-white text-xs px-1.5 py-0.5">{totalBadge}</Badge>
            )}
            <ChevronDown 
              className={`w-4 h-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} 
            />
          </div>
        </button>

        {/* Group Items */}
        <div className={`
          overflow-hidden transition-all duration-200 ease-in-out
          ${isExpanded ? 'max-h-[500px] opacity-100' : 'max-h-0 opacity-0'}
        `}>
          <div className="py-1 space-y-0.5">
            {group.items?.map((item) => (
              <NavItem 
                key={item.to} 
                item={item} 
                onClick={() => setSidebarOpen(false)} 
              />
            ))}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950">
      {/* Top Header - Mobile */}
      <header className="lg:hidden fixed top-0 left-0 right-0 h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 z-50 px-4 flex items-center justify-between">
        <button 
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-sm"
          data-testid="mobile-menu-btn"
        >
          {sidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
        
        <div className="flex items-center gap-2">
          <EuroSistemLogo size="sm" showText={true} />
        </div>
        
        {/* Push notification toggle */}
        <NotificationButton className="hidden sm:flex" />
        
        <NavLink to="/notifications" className="relative p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-sm">
          <Bell className="w-6 h-6" />
          {unreadNotifications > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-xs rounded-full flex items-center justify-center">
              {unreadNotifications}
            </span>
          )}
        </NavLink>
      </header>

      {/* Sidebar */}
      <aside className={`
        fixed top-0 left-0 h-full w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 z-40
        transform transition-transform duration-200 ease-in-out
        lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        {/* Logo */}
        <div className="h-16 border-b border-slate-200 dark:border-slate-800 flex items-center px-4 gap-3">
          <EuroSistemLogo size="md" showText={true} />
          <span className="text-xs text-slate-500 ml-auto">v3.1</span>
        </div>

        {/* User Info */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-brand-blue/10 rounded-sm flex items-center justify-center">
              <Users className="w-5 h-5 text-brand-blue" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-manrope font-medium text-sm truncate">{t(user?.full_name) || user?.full_name}</p>
              <Badge variant="secondary" className="text-xs mt-1">
                {t(user?.role)}
              </Badge>
            </div>
          </div>
        </div>

        {/* Navigation with Accordion Groups */}
        <nav className="p-3 space-y-1 overflow-y-auto" style={{ maxHeight: 'calc(100vh - 280px)' }}>
          {navGroups.map((group) => (
            <NavGroup key={group.id} group={group} />
          ))}
        </nav>

        {/* Bottom Section - Logout */}
        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <Button 
            variant="ghost" 
            className="w-full justify-start text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
            onClick={handleLogout}
            data-testid="logout-btn"
          >
            <LogOut className="w-5 h-5 mr-3" />
            Dil
          </Button>
        </div>
      </aside>

      {/* Overlay */}
      {sidebarOpen && (
        <div 
          className="lg:hidden fixed inset-0 bg-black/50 z-30"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main Content */}
      <main className="lg:ml-64 pt-16 lg:pt-0 min-h-screen">
        <div className="p-4 md:p-6 lg:p-8">
          {children}
        </div>
      </main>
    </div>
  );
};

export default MainLayout;
