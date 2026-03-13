import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { 
  Bell, AlertTriangle, CheckCircle, Clock, RefreshCw, Loader2,
  AlertCircle, FileCheck, Car, Building2, Euro, Trash2, Check,
  Filter, ChevronRight
} from 'lucide-react';
import { toast } from 'sonner';
import { useTheme } from '../contexts/ThemeContext';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const SmartNotificationsPage = () => {
  const { theme } = useTheme();
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState([]);
  const [summary, setSummary] = useState(null);
  const [filter, setFilter] = useState('all');
  const [refreshing, setRefreshing] = useState(false);

  const fetchNotifications = useCallback(async () => {
    try {
      const token = localStorage.getItem('token');
      const [notifRes, summaryRes] = await Promise.all([
        axios.get(`${API}/smart-notifications?limit=100`, {
          headers: { Authorization: `Bearer ${token}` }
        }),
        axios.get(`${API}/smart-notifications/summary`, {
          headers: { Authorization: `Bearer ${token}` }
        })
      ]);
      setNotifications(notifRes.data);
      setSummary(summaryRes.data);
    } catch (err) {
      console.error('Fetch error:', err);
      toast.error('Gabim në ngarkimin e njoftimeve');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchNotifications();
    setRefreshing(false);
    toast.success('Njoftimet u rifreskuan');
  };

  const triggerAlertCheck = async () => {
    try {
      const token = localStorage.getItem('token');
      await axios.post(`${API}/smart-alerts/check`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success('Kontrolli i alerteve u krye');
      fetchNotifications();
    } catch (err) {
      toast.error('Gabim në kontrollin e alerteve');
    }
  };

  const markAsRead = async (notificationId) => {
    try {
      const token = localStorage.getItem('token');
      await axios.put(`${API}/smart-notifications/${notificationId}/read`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setNotifications(prev => prev.map(n => 
        n.id === notificationId ? { ...n, is_read: true } : n
      ));
    } catch (err) {
      toast.error('Gabim');
    }
  };

  const markAllAsRead = async () => {
    try {
      const token = localStorage.getItem('token');
      const unreadIds = notifications.filter(n => !n.is_read).map(n => n.id);
      for (const id of unreadIds) {
        await axios.put(`${API}/smart-notifications/${id}/read`, {}, {
          headers: { Authorization: `Bearer ${token}` }
        });
      }
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      toast.success('Të gjitha njoftimet u shënuan si të lexuara');
      fetchNotifications();
    } catch (err) {
      toast.error('Gabim');
    }
  };

  const getPriorityBadge = (priority) => {
    switch (priority) {
      case 'critical':
        return <Badge variant="destructive">KRITIK</Badge>;
      case 'high':
        return <Badge className="bg-orange-500">I Lartë</Badge>;
      case 'medium':
        return <Badge className="bg-yellow-500">Mesatar</Badge>;
      default:
        return <Badge variant="secondary">I Ulët</Badge>;
    }
  };

  const getTypeIcon = (type) => {
    switch (type) {
      case 'certificate_expiry':
        return <FileCheck className="w-5 h-5 text-orange-500" />;
      case 'vehicle_alert':
      case 'vehicle_maintenance':
        return <Car className="w-5 h-5 text-blue-500" />;
      case 'budget_alert':
        return <Euro className="w-5 h-5 text-red-500" />;
      default:
        return <Bell className="w-5 h-5 text-slate-400" />;
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    try {
      const date = new Date(dateStr);
      const now = new Date();
      const diff = now - date;
      const minutes = Math.floor(diff / 60000);
      const hours = Math.floor(diff / 3600000);
      const days = Math.floor(diff / 86400000);

      if (minutes < 60) return `${minutes} min më parë`;
      if (hours < 24) return `${hours} orë më parë`;
      if (days < 7) return `${days} ditë më parë`;
      return date.toLocaleDateString('sq-AL');
    } catch {
      return '-';
    }
  };

  const filteredNotifications = notifications.filter(n => {
    if (filter === 'unread') return !n.is_read;
    if (filter === 'critical') return n.priority === 'critical' || n.priority === 'high';
    return true;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="w-12 h-12 text-brand-orange animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="font-barlow text-2xl md:text-3xl font-bold uppercase tracking-tight text-slate-800 dark:text-white flex items-center gap-2">
            <Bell className="w-8 h-8 text-brand-orange" />
            Njoftimet Inteligjente
            {summary?.total_unread > 0 && (
              <Badge variant="destructive" className="ml-2">{summary.total_unread}</Badge>
            )}
          </h1>
          <p className="text-slate-500 text-sm mt-1">Paralajmërime automatike për certifikata, buxhete dhe automjete</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={triggerAlertCheck}>
            <AlertTriangle className="w-4 h-4 mr-2" />
            Kontrollo Tani
          </Button>
          <Button 
            onClick={handleRefresh}
            disabled={refreshing}
            variant="outline"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
            Rifresko
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800">
            <CardContent className="p-4 text-center">
              <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
              <p className="text-2xl font-bold text-red-600">{summary.by_priority?.critical || 0}</p>
              <p className="text-xs text-red-500">Kritike</p>
            </CardContent>
          </Card>
          <Card className="bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800">
            <CardContent className="p-4 text-center">
              <AlertTriangle className="w-8 h-8 text-orange-500 mx-auto mb-2" />
              <p className="text-2xl font-bold text-orange-600">{summary.by_priority?.high || 0}</p>
              <p className="text-xs text-orange-500">Të Larta</p>
            </CardContent>
          </Card>
          <Card className="bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800">
            <CardContent className="p-4 text-center">
              <Clock className="w-8 h-8 text-yellow-500 mx-auto mb-2" />
              <p className="text-2xl font-bold text-yellow-600">{summary.by_priority?.medium || 0}</p>
              <p className="text-xs text-yellow-500">Mesatare</p>
            </CardContent>
          </Card>
          <Card className="bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800">
            <CardContent className="p-4 text-center">
              <Bell className="w-8 h-8 text-blue-500 mx-auto mb-2" />
              <p className="text-2xl font-bold text-blue-600">{summary.total_unread || 0}</p>
              <p className="text-xs text-blue-500">Të Palexuara</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters and Actions */}
      <Card className="bg-white dark:bg-slate-900">
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div className="flex gap-2">
              <Button 
                variant={filter === 'all' ? 'default' : 'outline'} 
                size="sm"
                onClick={() => setFilter('all')}
              >
                Të Gjitha
              </Button>
              <Button 
                variant={filter === 'unread' ? 'default' : 'outline'} 
                size="sm"
                onClick={() => setFilter('unread')}
              >
                Të Palexuara ({summary?.total_unread || 0})
              </Button>
              <Button 
                variant={filter === 'critical' ? 'default' : 'outline'} 
                size="sm"
                onClick={() => setFilter('critical')}
              >
                Prioritet i Lartë
              </Button>
            </div>
            <Button 
              variant="ghost" 
              size="sm"
              onClick={markAllAsRead}
              disabled={summary?.total_unread === 0}
            >
              <Check className="w-4 h-4 mr-2" />
              Shëno të gjitha si të lexuara
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Notifications by Type */}
      {summary?.by_type && Object.keys(summary.by_type).length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Object.entries(summary.by_type).map(([type, count]) => (
            <Card key={type} className="bg-white dark:bg-slate-900">
              <CardContent className="p-4 flex items-center justify-between">
                {getTypeIcon(type)}
                <div className="text-right">
                  <p className="font-bold">{count}</p>
                  <p className="text-xs text-slate-500 capitalize">{type.replace(/_/g, ' ')}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Notifications List */}
      <Card className="bg-white dark:bg-slate-900">
        <CardHeader>
          <CardTitle className="text-lg">Njoftimet ({filteredNotifications.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {filteredNotifications.length === 0 ? (
            <div className="text-center py-12 text-slate-500">
              <CheckCircle className="w-12 h-12 mx-auto mb-4 text-green-500 opacity-50" />
              <p>Nuk ka njoftime</p>
              <p className="text-xs mt-1">Gjithçka është në rregull!</p>
            </div>
          ) : (
            <div className="divide-y dark:divide-slate-700">
              {filteredNotifications.map((notification) => (
                <div
                  key={notification.id}
                  className={`p-4 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors ${
                    !notification.is_read ? 'bg-blue-50/50 dark:bg-blue-900/10' : ''
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <div className="shrink-0 mt-1">
                      {getTypeIcon(notification.type)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        {getPriorityBadge(notification.priority)}
                        {!notification.is_read && (
                          <Badge variant="outline" className="bg-blue-100 text-blue-600 border-blue-200">
                            I Ri
                          </Badge>
                        )}
                        <span className="text-xs text-slate-400 ml-auto">
                          {formatDate(notification.created_at)}
                        </span>
                      </div>
                      <h4 className="font-medium text-slate-800 dark:text-white">
                        {notification.title}
                      </h4>
                      <p className="text-sm text-slate-500 mt-1">
                        {notification.message}
                      </p>
                    </div>
                    <div className="shrink-0 flex gap-2">
                      {!notification.is_read && (
                        <Button 
                          size="sm" 
                          variant="ghost"
                          onClick={() => markAsRead(notification.id)}
                        >
                          <Check className="w-4 h-4" />
                        </Button>
                      )}
                      {notification.entity_id && (
                        <Button size="sm" variant="ghost">
                          <ChevronRight className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default SmartNotificationsPage;
