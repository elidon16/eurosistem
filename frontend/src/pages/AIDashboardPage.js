import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { 
  Brain, TrendingUp, TrendingDown, Euro, Users, Building2, 
  AlertTriangle, CheckCircle, Clock, FileCheck, Car, RefreshCw,
  Loader2, Sparkles, Calendar, Target, AlertCircle, ArrowRight
} from 'lucide-react';
import { toast } from 'sonner';
import { useTheme } from '../contexts/ThemeContext';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const AIDashboardPage = () => {
  const { theme } = useTheme();
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState(null);
  const [predictiveAlerts, setPredictiveAlerts] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchDashboard = useCallback(async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API}/ai/dashboard`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setDashboard(res.data);
    } catch (err) {
      console.error('Dashboard error:', err);
      toast.error('Gabim në ngarkimin e dashboard');
    }
  }, []);

  const fetchAlerts = useCallback(async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API}/ai/predictive-alerts`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setPredictiveAlerts(res.data);
    } catch (err) {
      console.error('Alerts error:', err);
    }
  }, []);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.all([fetchDashboard(), fetchAlerts()]);
      setLoading(false);
    };
    loadData();
  }, [fetchDashboard, fetchAlerts]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchDashboard(), fetchAlerts()]);
    setRefreshing(false);
    toast.success('Dashboard u rifreskua');
  };

  const getSeverityColor = (severity) => {
    switch (severity) {
      case 'critical': return 'bg-red-500';
      case 'high': return 'bg-orange-500';
      case 'medium': return 'bg-yellow-500';
      default: return 'bg-blue-500';
    }
  };

  const getSeverityBadge = (severity) => {
    switch (severity) {
      case 'critical': return 'destructive';
      case 'high': return 'default';
      default: return 'secondary';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-brand-orange animate-spin mx-auto mb-4" />
          <p className="text-slate-500">Duke ngarkuar dashboard AI...</p>
        </div>
      </div>
    );
  }

  const COLORS = ['#f97316', '#3b82f6', '#22c55e', '#eab308'];

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="font-barlow text-2xl md:text-3xl font-bold uppercase tracking-tight text-slate-800 dark:text-white flex items-center gap-2">
            <Brain className="w-8 h-8 text-brand-orange" />
            AI Dashboard
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Analiza dhe parashikime inteligjente • {dashboard?.date}
          </p>
        </div>
        <Button 
          onClick={handleRefresh}
          disabled={refreshing}
          variant="outline"
        >
          <RefreshCw className={`w-4 h-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
          Rifresko
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-900/30 dark:to-green-800/20 border-green-200 dark:border-green-800">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-green-600 uppercase font-medium">Të Ardhura Mujore</p>
                <p className="text-2xl font-bold text-green-700 dark:text-green-400">
                  €{(dashboard?.kpis?.revenue_month || 0).toLocaleString()}
                </p>
                <div className={`flex items-center gap-1 text-xs ${dashboard?.kpis?.revenue_trend >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  {dashboard?.kpis?.revenue_trend >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                  {dashboard?.kpis?.revenue_trend?.toFixed(1)}% vs muaji kaluar
                </div>
              </div>
              <Euro className="w-10 h-10 text-green-500 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/30 dark:to-blue-800/20 border-blue-200 dark:border-blue-800">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-blue-600 uppercase font-medium">Fitim Bruto</p>
                <p className="text-2xl font-bold text-blue-700 dark:text-blue-400">
                  €{(dashboard?.kpis?.gross_profit || 0).toLocaleString()}
                </p>
                <p className="text-xs text-blue-600">
                  {dashboard?.kpis?.margin_pct?.toFixed(1)}% margjinë
                </p>
              </div>
              <Target className="w-10 h-10 text-blue-500 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-900/30 dark:to-purple-800/20 border-purple-200 dark:border-purple-800">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-purple-600 uppercase font-medium">Kantiere Aktive</p>
                <p className="text-2xl font-bold text-purple-700 dark:text-purple-400">
                  {dashboard?.operations?.active_sites || 0}
                </p>
                <p className="text-xs text-purple-600">
                  {dashboard?.operations?.sites_over_budget || 0} mbi buxhet
                </p>
              </div>
              <Building2 className="w-10 h-10 text-purple-500 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-900/30 dark:to-orange-800/20 border-orange-200 dark:border-orange-800">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-orange-600 uppercase font-medium">Punëtorë Sot</p>
                <p className="text-2xl font-bold text-orange-700 dark:text-orange-400">
                  {dashboard?.operations?.workers_today || 0}/{dashboard?.operations?.total_workers || 0}
                </p>
                <p className="text-xs text-orange-600">
                  {dashboard?.operations?.attendance_rate?.toFixed(0)}% prezencë
                </p>
              </div>
              <Users className="w-10 h-10 text-orange-500 opacity-50" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* AI Insights */}
        <Card className="lg:col-span-2 bg-white dark:bg-slate-900">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-brand-orange" />
              Analiza AI e Ditës
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="prose prose-sm dark:prose-invert max-w-none">
              <div className="whitespace-pre-wrap text-slate-700 dark:text-slate-300 text-sm leading-relaxed">
                {dashboard?.ai_insights}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Certificate Status */}
        <Card className="bg-white dark:bg-slate-900">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <FileCheck className="w-5 h-5 text-brand-orange" />
              Certifikatat
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between p-3 bg-red-50 dark:bg-red-900/20 rounded-lg">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-red-500" />
                <span className="text-sm font-medium">Skaduar</span>
              </div>
              <Badge variant="destructive">{dashboard?.certificates?.expired || 0}</Badge>
            </div>
            <div className="flex items-center justify-between p-3 bg-orange-50 dark:bg-orange-900/20 rounded-lg">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-orange-500" />
                <span className="text-sm font-medium">Kritike (7 ditë)</span>
              </div>
              <Badge className="bg-orange-500">{dashboard?.certificates?.critical || 0}</Badge>
            </div>
            <div className="flex items-center justify-between p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-yellow-500" />
                <span className="text-sm font-medium">30 ditë</span>
              </div>
              <Badge variant="secondary">{dashboard?.certificates?.expiring_30_days || 0}</Badge>
            </div>
            <Button 
              variant="outline" 
              className="w-full mt-2"
              onClick={() => window.location.href = '/certificates'}
            >
              Menaxho Certifikatat
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Predictive Alerts */}
      <Card className="bg-white dark:bg-slate-900">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-brand-orange" />
            Paralajmërime Parashikuese
            {predictiveAlerts?.total_alerts > 0 && (
              <Badge variant="destructive" className="ml-2">{predictiveAlerts?.total_alerts}</Badge>
            )}
          </CardTitle>
          <CardDescription>
            Probleme potenciale të identifikuara nga AI
          </CardDescription>
        </CardHeader>
        <CardContent>
          {predictiveAlerts?.alerts?.length > 0 ? (
            <div className="space-y-3">
              {predictiveAlerts.alerts.slice(0, 8).map((alert, idx) => (
                <div 
                  key={idx}
                  className={`p-4 rounded-lg border-l-4 ${
                    alert.severity === 'critical' ? 'bg-red-50 dark:bg-red-900/20 border-red-500' :
                    alert.severity === 'high' ? 'bg-orange-50 dark:bg-orange-900/20 border-orange-500' :
                    'bg-yellow-50 dark:bg-yellow-900/20 border-yellow-500'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant={getSeverityBadge(alert.severity)} className="text-xs">
                          {alert.severity === 'critical' ? 'KRITIK' : alert.severity === 'high' ? 'I LARTË' : 'MESATAR'}
                        </Badge>
                        <span className="text-xs text-slate-500 capitalize">{alert.type.replace(/_/g, ' ')}</span>
                      </div>
                      <p className="text-sm font-medium text-slate-800 dark:text-white">{alert.message}</p>
                      {alert.recommendation && (
                        <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                          <Sparkles className="w-3 h-3" />
                          {alert.recommendation}
                        </p>
                      )}
                    </div>
                    {alert.entity && (
                      <Button size="sm" variant="outline" className="shrink-0">
                        Shiko
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-slate-500">
              <CheckCircle className="w-12 h-12 mx-auto mb-4 text-green-500 opacity-50" />
              <p>Nuk ka paralajmërime aktive</p>
              <p className="text-xs mt-1">Gjithçka duket në rregull!</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Alerts Summary */}
      {dashboard?.alerts && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Sites Over Budget */}
          {dashboard.alerts.sites_over_budget?.length > 0 && (
            <Card className="bg-white dark:bg-slate-900">
              <CardHeader>
                <CardTitle className="text-lg text-red-600 flex items-center gap-2">
                  <Building2 className="w-5 h-5" />
                  Kantiere Mbi Buxhet
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {dashboard.alerts.sites_over_budget.map((site, idx) => (
                    <div key={idx} className="flex justify-between items-center p-2 bg-red-50 dark:bg-red-900/20 rounded">
                      <span className="text-sm font-medium">{site.name}</span>
                      <div className="text-right text-xs">
                        <p className="text-red-600">€{site.actual?.toLocaleString()}</p>
                        <p className="text-slate-500">Buxhet: €{site.budget?.toLocaleString()}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Expiring Certificates */}
          {dashboard.alerts.expiring_certificates?.length > 0 && (
            <Card className="bg-white dark:bg-slate-900">
              <CardHeader>
                <CardTitle className="text-lg text-orange-600 flex items-center gap-2">
                  <FileCheck className="w-5 h-5" />
                  Certifikata që Skadojnë
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {dashboard.alerts.expiring_certificates.map((cert, idx) => (
                    <div key={idx} className="flex justify-between items-center p-2 bg-orange-50 dark:bg-orange-900/20 rounded">
                      <div>
                        <p className="text-sm font-medium">{cert.entity}</p>
                        <p className="text-xs text-slate-500">{cert.type}</p>
                      </div>
                      <Badge variant="secondary">{cert.expiry}</Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Predictions */}
      <Card className="bg-gradient-to-r from-purple-50 to-blue-50 dark:from-purple-900/20 dark:to-blue-900/20">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Brain className="w-5 h-5 text-purple-600" />
            Parashikimet AI
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-3 bg-white dark:bg-slate-800 rounded-lg">
              <p className="text-xs text-slate-500 mb-1">Të ardhura të parashikuara</p>
              <p className="text-lg font-bold text-purple-600">
                €{(dashboard?.predictions?.monthly_revenue_forecast || 0).toLocaleString()}
              </p>
            </div>
            <div className="p-3 bg-white dark:bg-slate-800 rounded-lg">
              <p className="text-xs text-slate-500 mb-1">Kantiere afër përfundimit</p>
              <p className="text-lg font-bold text-blue-600">
                {dashboard?.predictions?.completion_estimate}
              </p>
            </div>
            <div className="p-3 bg-white dark:bg-slate-800 rounded-lg">
              <p className="text-xs text-slate-500 mb-1">Cash Flow</p>
              <p className={`text-lg font-bold ${dashboard?.predictions?.cash_flow_warning ? 'text-red-600' : 'text-green-600'}`}>
                {dashboard?.predictions?.cash_flow_warning ? 'Kujdes!' : 'OK'}
              </p>
            </div>
            <div className="p-3 bg-white dark:bg-slate-800 rounded-lg">
              <p className="text-xs text-slate-500 mb-1">Personeli</p>
              <p className={`text-lg font-bold ${dashboard?.predictions?.staffing_adequate ? 'text-green-600' : 'text-orange-600'}`}>
                {dashboard?.predictions?.staffing_adequate ? 'Adekuat' : 'Mungon'}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default AIDashboardPage;
