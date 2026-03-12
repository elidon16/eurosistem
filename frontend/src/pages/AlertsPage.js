import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { 
  AlertTriangle, AlertCircle, CheckCircle, RefreshCw,
  Building2, Package, TrendingUp, Euro, Users, Wallet,
  FileText, Warehouse, Clock
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const AlertsPage = () => {
  const { t } = useLanguage();
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [showResolved, setShowResolved] = useState(false);

  useEffect(() => {
    fetchAlerts();
  }, [showResolved]);

  const fetchAlerts = async () => {
    try {
      const res = await axios.get(`${API}/alerts?resolved=${showResolved}`);
      setAlerts(res.data);
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const checkAnomalies = async () => {
    setChecking(true);
    try {
      const res = await axios.post(`${API}/alerts/check`);
      toast.success(res.data.message);
      fetchAlerts();
    } catch (err) {
      toast.error(t('error'));
    } finally {
      setChecking(false);
    }
  };

  const resolveAlert = async (alertId) => {
    try {
      await axios.put(`${API}/alerts/${alertId}/resolve`);
      toast.success(t('alert_resolved'));
      fetchAlerts();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const getAlertIcon = (type) => {
    switch (type) {
      case 'missing_progress': return <TrendingUp className="w-5 h-5" />;
      case 'urgent_material_pending': return <Package className="w-5 h-5" />;
      case 'over_budget': return <Euro className="w-5 h-5" />;
      case 'budget_warning_80': return <Wallet className="w-5 h-5" />;
      case 'payment_overdue': return <FileText className="w-5 h-5" />;
      case 'stock_low': return <Warehouse className="w-5 h-5" />;
      case 'worker_absent': return <Users className="w-5 h-5" />;
      default: return <AlertCircle className="w-5 h-5" />;
    }
  };

  const getSeverityColor = (severity) => {
    switch (severity) {
      case 'high': return 'bg-red-500/10 text-red-500 border-red-500/30';
      case 'warning': return 'bg-amber-500/10 text-amber-500 border-amber-500/30';
      default: return 'bg-slate-500/10 text-slate-500 border-slate-500/30';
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
    <div className="space-y-6" data-testid="alerts-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">
            {t('alerts')}
          </h1>
          <p className="font-manrope text-slate-500">
            {alerts.length} alert {showResolved ? 'të zgjidhura' : 'aktive'}
          </p>
        </div>
        
        <div className="flex flex-wrap gap-3">
          <Button
            variant={showResolved ? 'default' : 'outline'}
            onClick={() => setShowResolved(!showResolved)}
            className="text-sm"
          >
            {showResolved ? 'Shfaq Aktive' : 'Shfaq të Zgjidhura'}
          </Button>
          <Button 
            onClick={checkAnomalies}
            disabled={checking}
            className="bg-brand-blue hover:bg-brand-blue/90 font-barlow uppercase tracking-wide text-sm"
            data-testid="check-anomalies-btn"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${checking ? 'animate-spin' : ''}`} />
            {t('check_anomalies')}
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      {!showResolved && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="bg-red-500/5 border-2 border-red-500/30 rounded-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-red-500 uppercase font-medium">Prioritet i Lartë</p>
                  <p className="font-barlow text-3xl font-bold text-red-500">
                    {alerts.filter(a => a.severity === 'high').length}
                  </p>
                </div>
                <AlertTriangle className="w-10 h-10 text-red-500/30" />
              </div>
            </CardContent>
          </Card>
          
          <Card className="bg-amber-500/5 border-2 border-amber-500/30 rounded-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-amber-500 uppercase font-medium">Paralajmërime</p>
                  <p className="font-barlow text-3xl font-bold text-amber-500">
                    {alerts.filter(a => a.severity === 'warning').length}
                  </p>
                </div>
                <AlertCircle className="w-10 h-10 text-amber-500/30" />
              </div>
            </CardContent>
          </Card>
          
          <Card className="bg-emerald-500/5 border-2 border-emerald-500/30 rounded-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-emerald-500 uppercase font-medium">{t('total_alerts')}</p>
                  <p className="font-barlow text-3xl font-bold text-emerald-500">
                    {alerts.length}
                  </p>
                </div>
                <CheckCircle className="w-10 h-10 text-emerald-500/30" />
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Alerts List */}
      <div className="space-y-4">
        {alerts.length > 0 ? (
          alerts.map((alert) => (
            <Card 
              key={alert.id} 
              className={`bg-white dark:bg-slate-900 border-2 rounded-sm ${getSeverityColor(alert.severity).replace('bg-', 'border-').replace('/10', '/30')}`}
            >
              <CardContent className="p-4 md:p-6">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="flex items-start gap-3 md:gap-4 min-w-0">
                    <div className={`w-10 h-10 md:w-12 md:h-12 rounded-sm flex items-center justify-center flex-shrink-0 ${getSeverityColor(alert.severity)}`}>
                      {getAlertIcon(alert.type)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <h3 className="font-barlow text-base md:text-lg font-bold text-slate-800 dark:text-white uppercase break-words">
                          {alert.title}
                        </h3>
                        <Badge className={getSeverityColor(alert.severity)}>
                          {alert.severity === 'high' ? 'LARTË' : 'PARALAJMËRIM'}
                        </Badge>
                      </div>
                      <p className="text-sm md:text-base text-slate-600 dark:text-slate-300 break-words">{alert.message}</p>
                      {alert.cantiere_name && (
                        <p className="text-sm text-slate-500 mt-2 flex items-center gap-1">
                          <Building2 className="w-4 h-4 flex-shrink-0" />
                          <span className="truncate">{alert.cantiere_name}</span>
                        </p>
                      )}
                      <p className="text-xs text-slate-400 mt-2">
                        {new Date(alert.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  
                  {!alert.resolved && (
                    <Button 
                      variant="outline" 
                      size="sm"
                      onClick={() => resolveAlert(alert.id)}
                      className="flex-shrink-0 self-start md:self-auto"
                    >
                      <CheckCircle className="w-4 h-4 mr-2" />
                      Zgjidh
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))
        ) : (
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardContent className="p-12 text-center">
              <CheckCircle className="w-16 h-16 mx-auto text-emerald-500 mb-4" />
              <p className="text-slate-500">
                {showResolved ? (t('no_resolved_alerts')) : (t('no_active_alerts'))}
              </p>
              {!showResolved && (
                <Button onClick={checkAnomalies} variant="outline" className="mt-4">
                  <RefreshCw className="w-4 h-4 mr-2" />
                  {t('run_check')}
                </Button>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};

export default AlertsPage;
