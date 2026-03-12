import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { ScrollArea } from '../components/ui/scroll-area';
import { 
  Bell, Package, Users, FileText, AlertTriangle, 
  CheckCircle, Clock, Building2, X, Trash2, ExternalLink,
  Euro, Wallet, MessageSquare
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const NotificationsPage = () => {
  const { t } = useLanguage();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchNotifications();
  }, []);

  const fetchNotifications = async () => {
    try {
      const res = await axios.get(`${API}/notifiche`);
      setNotifications(res.data);
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const markAsRead = async (id) => {
    try {
      await axios.put(`${API}/notifiche/${id}/read`);
      setNotifications(notifications.map(n => 
        n.id === id ? {...n, read: true} : n
      ));
    } catch (err) {
      console.error('Error:', err);
    }
  };

  const markAllAsRead = async () => {
    try {
      await axios.put(`${API}/notifiche/read-all`);
      setNotifications(notifications.map(n => ({...n, read: true})));
      toast.success(t('saved_successfully'));
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const deleteNotification = async (id) => {
    try {
      await axios.delete(`${API}/notifiche/${id}`);
      setNotifications(notifications.filter(n => n.id !== id));
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'material': 
      case 'materiale': return <Package className="w-5 h-5 text-amber-500" />;
      case 'assignment': 
      case 'assegnazione': return <Users className="w-5 h-5 text-blue-500" />;
      case 'invoice': 
      case 'fattura': return <FileText className="w-5 h-5 text-emerald-500" />;
      case 'alert': return <AlertTriangle className="w-5 h-5 text-red-500" />;
      case 'progress': 
      case 'avanzamento': return <CheckCircle className="w-5 h-5 text-green-500" />;
      case 'cantiere': return <Building2 className="w-5 h-5 text-purple-500" />;
      case 'presenza': return <Clock className="w-5 h-5 text-blue-500" />;
      case 'payroll':
      case 'stipendio': return <Wallet className="w-5 h-5 text-green-500" />;
      case 'chat':
      case 'message': return <MessageSquare className="w-5 h-5 text-indigo-500" />;
      default: return <Bell className="w-5 h-5 text-slate-500" />;
    }
  };

  // Determina il link di navigazione in base al tipo di notifica
  const getNavigationLink = (notification) => {
    const type = notification.type?.toLowerCase();
    const cantiereId = notification.cantiere_id;
    
    switch (type) {
      case 'material':
      case 'materiale':
        return cantiereId ? `/cantieri/${cantiereId}` : '/cantieri';
      case 'assignment':
      case 'assegnazione':
        return '/assignments';
      case 'invoice':
      case 'fattura':
        return '/invoices';
      case 'purchase_invoice':
      case 'fattura_acquisto':
        return '/purchase-invoices';
      case 'progress':
      case 'avanzamento':
        return cantiereId ? `/cantieri/${cantiereId}` : '/cantieri';
      case 'cantiere':
        return cantiereId ? `/cantieri/${cantiereId}` : '/cantieri';
      case 'presenza':
        return cantiereId ? `/cantieri/${cantiereId}` : '/attendance-report';
      case 'payroll':
      case 'stipendio':
        return '/payroll';
      case 'chat':
      case 'message':
        return '/chat';
      case 'alert':
        return '/alerts';
      case 'feedback':
        return '/feedback';
      case 'user':
      case 'utente':
        return '/users';
      default:
        return null;
    }
  };

  // Gestisce il click sulla notifica
  const handleNotificationClick = async (notification) => {
    // Segna come letta
    if (!notification.read) {
      await markAsRead(notification.id);
    }
    
    // Naviga alla pagina correlata
    const link = getNavigationLink(notification);
    if (link) {
      navigate(link);
    }
  };

  const unreadCount = notifications.filter(n => !n.read).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-orange border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="notifications-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight flex items-center gap-3">
            <Bell className="w-7 h-7 text-brand-orange" />
            {t('notifications')}
            {unreadCount > 0 && (
              <Badge className="bg-brand-orange">{unreadCount}</Badge>
            )}
          </h1>
          <p className="font-manrope text-slate-500">{notifications.length} {t('notifications').toLowerCase()}</p>
        </div>
        
        {unreadCount > 0 && (
          <Button onClick={markAllAsRead} variant="outline" className="font-barlow uppercase tracking-wide">
            <CheckCircle className="w-4 h-4 mr-2" />
            {t('mark_all_read') || 'Shëno të gjitha si të lexuara'}
          </Button>
        )}
      </div>

      {/* Notifications List */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
        <CardContent className="p-0">
          {notifications.length > 0 ? (
            <ScrollArea className="h-[600px]">
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {notifications.map((notification) => {
                  const navigationLink = getNavigationLink(notification);
                  
                  return (
                    <div 
                      key={notification.id}
                      className={`p-4 flex items-start gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer ${
                        !notification.read ? 'bg-brand-orange/5' : ''
                      }`}
                      onClick={() => handleNotificationClick(notification)}
                      data-testid={`notification-${notification.id}`}
                    >
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                        !notification.read ? 'bg-brand-orange/10' : 'bg-slate-100 dark:bg-slate-800'
                      }`}>
                        {getNotificationIcon(notification.type)}
                      </div>
                      
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className={`font-manrope ${!notification.read ? 'font-semibold text-slate-800 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}>
                              {notification.title}
                            </p>
                            <p className="text-sm text-slate-500 mt-1">
                              {notification.message}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {!notification.read && (
                              <div className="w-2 h-2 bg-brand-orange rounded-full flex-shrink-0"></div>
                            )}
                            {navigationLink && (
                              <ExternalLink className="w-4 h-4 text-slate-400" />
                            )}
                          </div>
                        </div>
                        
                        <div className="flex items-center gap-4 mt-2">
                          <span className="flex items-center gap-1 text-xs text-slate-400">
                            <Clock className="w-3 h-3" />
                            {new Date(notification.created_at).toLocaleString()}
                          </span>
                          {notification.cantiere_name && (
                            <span className="flex items-center gap-1 text-xs text-brand-blue">
                              <Building2 className="w-3 h-3" />
                              {notification.cantiere_name}
                            </span>
                          )}
                        </div>
                      </div>
                      
                      <Button 
                        size="sm" 
                        variant="ghost" 
                        className="text-slate-400 hover:text-red-500"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteNotification(notification.id);
                        }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          ) : (
            <div className="p-12 text-center">
              <Bell className="w-16 h-16 mx-auto text-slate-300 dark:text-slate-600 mb-4" />
              <p className="text-slate-500">Nessuna notifica</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default NotificationsPage;
