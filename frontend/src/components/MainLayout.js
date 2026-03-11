import React, { useState, useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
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
  MessageSquare, ChevronDown, AlertTriangle, CalendarDays,
  Euro, DollarSign, TrendingUp, Wallet, ClipboardList,
  Truck, Warehouse, ShoppingCart, Bot, Banknote, Calendar, MapPin, Shield
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const MainLayout = ({ children }) => {
  const { user, logout, isDirigente, isSupervisor, isFinanze, isCapoCantiere, isOperaio, canViewFinances } = useAuth();
  const { t, language, setLanguage } = useLanguage();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadAlerts, setUnreadAlerts] = useState(0);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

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

  // Define navigation links based on role
  const getNavLinks = () => {
    const links = [
      { to: '/dashboard', icon: LayoutDashboard, label: t('dashboard'), roles: ['dirigente', 'supervisor', 'finanze', 'capo_cantiere', 'operaio'] },
    ];

    // Cantieri visibili a tutti
    links.push({ to: '/cantieri', icon: Building2, label: t('cantieri') });

    if (isDirigente || isSupervisor) {
      links.push({ to: '/users', icon: Users, label: t('users') });
      links.push({ to: '/assignments', icon: CalendarDays, label: t('assignments') });
    }

    if (isDirigente || isFinanze) {
      links.push({ to: '/products', icon: Package, label: t('products') });
      links.push({ to: '/suppliers', icon: Truck, label: t('suppliers') });
      links.push({ to: '/preventivi', icon: FileText, label: t('preventivi') });
      links.push({ to: '/invoices', icon: Euro, label: t('invoices') });
      links.push({ to: '/purchase-invoices', icon: ShoppingCart, label: t('purchase_invoices') });
      links.push({ to: '/cassa', icon: Banknote, label: t('cassa') });
      links.push({ to: '/scadenzario', icon: Calendar, label: t('scadenzario') || 'Scadenzario' });
      links.push({ to: '/fixed-costs', icon: DollarSign, label: t('fixed_costs') });
      links.push({ to: '/payroll', icon: Wallet, label: t('payroll') });
      links.push({ to: '/attendance-report', icon: ClipboardList, label: t('attendance_report') });
      links.push({ to: '/checkin-map', icon: MapPin, label: 'Mappa GPS' });
      links.push({ to: '/documenti-completezza', icon: Shield, label: 'Documenti Ispezione' });
      links.push({ to: '/subappalti', icon: Users, label: 'Subappalti' });
      links.push({ to: '/cost-report', icon: TrendingUp, label: t('cost_report') });
      links.push({ to: '/ai-assistant', icon: Bot, label: t('ai_assistant') });
    }

    if (isDirigente || isFinanze || isSupervisor) {
      links.push({ to: '/warehouses', icon: Warehouse, label: t('warehouses') });
    }

    if (isDirigente || isSupervisor || isFinanze) {
      links.push({ to: '/report', icon: FileText, label: t('report') });
    }

    if (isDirigente || isSupervisor) {
      links.push({ to: '/feedback', icon: MessageSquare, label: t('feedback') });
      links.push({ to: '/alerts', icon: AlertTriangle, label: t('alerts'), badge: unreadAlerts });
    }

    // Chat for everyone
    links.push({ to: '/chat', icon: MessageSquare, label: t('chat') });
    
    // Notifications for everyone
    links.push({ to: '/notifications', icon: Bell, label: t('notifications'), badge: unreadNotifications });

    if (isDirigente || isSupervisor || isFinanze) {
      links.push({ to: '/settings', icon: Settings, label: t('settings') });
    }

    return links;
  };

  const links = getNavLinks();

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
          <span className="text-xs text-slate-500 ml-auto">v3.0</span>
        </div>

        {/* User Info */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-brand-blue/10 rounded-sm flex items-center justify-center">
              <Users className="w-5 h-5 text-brand-blue" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-manrope font-medium text-sm truncate">{user?.full_name}</p>
              <Badge variant="secondary" className="text-xs mt-1">
                {t(user?.role)}
              </Badge>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="p-4 space-y-1 overflow-y-auto" style={{ maxHeight: 'calc(100vh - 280px)' }}>
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) => `
                flex items-center justify-between px-4 py-3 rounded-sm font-manrope text-sm transition-colors
                ${isActive 
                  ? 'bg-brand-blue text-white' 
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}
              `}
              data-testid={`nav-${link.to.replace('/', '')}`}
            >
              <div className="flex items-center gap-3">
                <link.icon className="w-5 h-5" />
                {link.label}
              </div>
              {link.badge > 0 && (
                <Badge className="bg-red-500 text-white text-xs">{link.badge}</Badge>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Bottom Section */}
        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-slate-200 dark:border-slate-800">
          {/* Language Selector */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="w-full justify-between mb-2">
                <span className="flex items-center gap-2">
                  <span className="text-lg">{language === 'it' ? '🇮🇹' : language === 'al' ? '🇦🇱' : '🇬🇧'}</span>
                  <span>{language === 'it' ? 'Italiano' : language === 'al' ? 'Shqip' : 'English'}</span>
                </span>
                <ChevronDown className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuItem onClick={() => setLanguage('it')}>
                <span className="mr-2">🇮🇹</span> Italiano
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setLanguage('al')}>
                <span className="mr-2">🇦🇱</span> Shqip (Albanese)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setLanguage('en')}>
                <span className="mr-2">🇬🇧</span> English
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button 
            variant="ghost" 
            className="w-full justify-start text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
            onClick={handleLogout}
            data-testid="logout-btn"
          >
            <LogOut className="w-5 h-5 mr-3" />
            {t('logout')}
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
