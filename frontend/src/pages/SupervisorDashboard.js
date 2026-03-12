import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Progress } from '../components/ui/progress';
import { Badge } from '../components/ui/badge';
import { 
  Building2, Users, Package, MessageSquare, TrendingUp, TrendingDown,
  AlertTriangle, Clock, Euro, ChevronRight, Plus, Warehouse,
  ShoppingCart, DollarSign, Bot, Sparkles, Lightbulb, CheckCircle, Info
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, LineChart, Line, Legend, Area, AreaChart
} from 'recharts';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const SupervisorDashboard = () => {
  const { t } = useLanguage();
  const { user, isDirigente, isFinanze } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [financialStats, setFinancialStats] = useState(null);
  const [profitMargins, setProfitMargins] = useState(null);
  const [aiSuggestions, setAiSuggestions] = useState(null);
  const [cantieri, setCantieri] = useState([]);
  const [materialiPending, setMaterialiPending] = useState([]);
  const [recentFeedback, setRecentFeedback] = useState([]);
  const [loading, setLoading] = useState(true);

  const canViewFinancials = isDirigente || isFinanze;

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const requests = [
        axios.get(`${API}/stats/dashboard`),
        axios.get(`${API}/cantieri?status=attivo`),
        axios.get(`${API}/materiali?is_missing=true`),
        axios.get(`${API}/feedback`)
      ];
      
      // Add financial stats request for dirigente/finanze
      if (canViewFinancials) {
        requests.push(axios.get(`${API}/stats/financial-dashboard`));
        requests.push(axios.get(`${API}/ai/suggestions`).catch(() => ({ data: null })));
        requests.push(axios.get(`${API}/stats/cantieri-profit-margin`).catch(() => ({ data: null })));
      }
      
      const results = await Promise.all(requests);
      
      setStats(results[0].data);
      setCantieri(results[1].data);
      setMaterialiPending(results[2].data.filter(m => m.status === 'pending').slice(0, 5));
      setRecentFeedback(results[3].data.slice(0, 5));
      
      if (canViewFinancials && results[4]) {
        setFinancialStats(results[4].data);
      }
      if (canViewFinancials && results[5]?.data) {
        setAiSuggestions(results[5].data);
      }
      if (canViewFinancials && results[6]?.data) {
        setProfitMargins(results[6].data);
      }
    } catch (err) {
      console.error('Error fetching dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  const COLORS = ['#0066FF', '#FF5722', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899'];
  const STOCK_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'];

  const progressData = cantieri.map(c => ({
    name: c.name.substring(0, 15),
    progress: c.progress
  }));

  const statusData = [
    { name: t('active_status'), value: cantieri.filter(c => c.status === 'attivo').length },
    { name: t('paused_status'), value: cantieri.filter(c => c.status === 'pausa').length || 0 },
    { name: t('completed_status'), value: cantieri.filter(c => c.progress === 100).length }
  ].filter(d => d.value > 0);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="supervisor-dashboard">
      {/* Welcome Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">
            {t('dashboard')}
          </h1>
          <p className="font-manrope text-slate-500 dark:text-slate-400 mt-1">
            {t('welcome')}, {t(user?.full_name) || user?.full_name}
          </p>
        </div>
        <Button 
          onClick={() => navigate('/cantieri/new')}
          data-testid="new-cantiere-btn"
          className="bg-brand-blue hover:bg-brand-blue/90 font-barlow uppercase tracking-wide"
        >
          <Plus className="w-4 h-4 mr-2" />
          {t('new_cantiere')}
        </Button>
      </div>

      {/* Stats Grid - Bento Style */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm hover:border-brand-blue/50 transition-colors cursor-pointer"
              onClick={() => navigate('/cantieri')}>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-manrope text-xs font-medium text-slate-500 uppercase tracking-wider">
                  {t('active_sites')}
                </p>
                <p className="font-barlow text-4xl font-bold text-slate-800 dark:text-white mt-2">
                  {stats?.cantieri_attivi || 0}
                </p>
              </div>
              <div className="w-14 h-14 bg-brand-blue/10 rounded-sm flex items-center justify-center">
                <Building2 className="w-7 h-7 text-brand-blue" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm hover:border-brand-blue/50 transition-colors cursor-pointer"
              onClick={() => navigate('/users')}>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-manrope text-xs font-medium text-slate-500 uppercase tracking-wider">
                  {t('active_workers')}
                </p>
                <p className="font-barlow text-4xl font-bold text-slate-800 dark:text-white mt-2">
                  {stats?.operai_attivi || 0}
                </p>
              </div>
              <div className="w-14 h-14 bg-emerald-500/10 rounded-sm flex items-center justify-center">
                <Users className="w-7 h-7 text-emerald-500" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm hover:border-brand-blue/50 transition-colors cursor-pointer"
              onClick={() => navigate('/materials')}>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-manrope text-xs font-medium text-slate-500 uppercase tracking-wider">
                  {t('pending_materials')}
                </p>
                <p className="font-barlow text-4xl font-bold text-slate-800 dark:text-white mt-2">
                  {stats?.materiali_pending || 0}
                </p>
              </div>
              <div className="w-14 h-14 bg-amber-500/10 rounded-sm flex items-center justify-center">
                <Package className="w-7 h-7 text-amber-500" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm hover:border-brand-blue/50 transition-colors cursor-pointer"
              onClick={() => navigate('/feedback')}>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-manrope text-xs font-medium text-slate-500 uppercase tracking-wider">
                  {t('feedbacks')}
                </p>
                <p className="font-barlow text-4xl font-bold text-slate-800 dark:text-white mt-2">
                  {stats?.feedback_count || 0}
                </p>
              </div>
              <div className="w-14 h-14 bg-purple-500/10 rounded-sm flex items-center justify-center">
                <MessageSquare className="w-7 h-7 text-purple-500" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Progress Chart - 2 cols */}
        <Card className="md:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardHeader className="pb-2">
            <CardTitle className="font-barlow text-lg font-bold text-slate-800 dark:text-white uppercase tracking-tight flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-brand-blue" />
              {t('site_progress')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {progressData.length > 0 ? (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={progressData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#64748b' }} domain={[0, 100]} />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: '#0f172a', 
                      border: '1px solid #334155',
                      borderRadius: '2px'
                    }}
                  />
                  <Bar dataKey="progress" fill="#0066FF" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[200px] flex items-center justify-center text-slate-500">
                {t('no_sites')}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Status Pie - 1 col */}
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardHeader className="pb-2">
            <CardTitle className="font-barlow text-lg font-bold text-slate-800 dark:text-white uppercase tracking-tight">
              {t('status')} {t('cantieri')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {statusData.length > 0 ? (
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    data={statusData}
                    cx="50%"
                    cy="50%"
                    innerRadius={40}
                    outerRadius={70}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {statusData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[200px] flex items-center justify-center text-slate-500">
                {t('no_data')}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions - 1 col */}
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardHeader className="pb-2">
            <CardTitle className="font-barlow text-lg font-bold text-slate-800 dark:text-white uppercase tracking-tight">
              {t('quick_actions')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Button 
              variant="outline" 
              className="w-full justify-start border-slate-200 dark:border-slate-700"
              onClick={() => navigate('/users/new')}
              data-testid="quick-new-user"
            >
              <Users className="w-4 h-4 mr-2 text-brand-blue" />
              {t('new_user')}
            </Button>
            <Button 
              variant="outline" 
              className="w-full justify-start border-slate-200 dark:border-slate-700"
              onClick={() => navigate('/products')}
            >
              <Package className="w-4 h-4 mr-2 text-amber-500" />
              {t('products')}
            </Button>
            <Button 
              variant="outline" 
              className="w-full justify-start border-slate-200 dark:border-slate-700"
              onClick={() => navigate('/report')}
            >
              <Euro className="w-4 h-4 mr-2 text-emerald-500" />
              {t('report')}
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Financial Charts Row - Only for Dirigente/Finanze */}
      {canViewFinancials && financialStats && (
        <div className="space-y-4">
          {/* Financial Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card className="bg-gradient-to-br from-blue-500 to-blue-600 text-white rounded-sm">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium opacity-80 uppercase">{t('stock_value') || 'Valore Stock'}</p>
                    <p className="text-2xl font-bold mt-1">€{financialStats.totals?.stock_value?.toLocaleString()}</p>
                  </div>
                  <Warehouse className="w-8 h-8 opacity-80" />
                </div>
              </CardContent>
            </Card>
            
            <Card className="bg-gradient-to-br from-emerald-500 to-emerald-600 text-white rounded-sm">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium opacity-80 uppercase">{t('sales_6m') || 'Vendite 6 Mesi'}</p>
                    <p className="text-2xl font-bold mt-1">€{financialStats.totals?.vendite_6m?.toLocaleString()}</p>
                  </div>
                  <Euro className="w-8 h-8 opacity-80" />
                </div>
              </CardContent>
            </Card>
            
            <Card className="bg-gradient-to-br from-orange-500 to-orange-600 text-white rounded-sm">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium opacity-80 uppercase">{t('purchases_6m') || 'Acquisti 6 Mesi'}</p>
                    <p className="text-2xl font-bold mt-1">€{financialStats.totals?.acquisti_6m?.toLocaleString()}</p>
                  </div>
                  <ShoppingCart className="w-8 h-8 opacity-80" />
                </div>
              </CardContent>
            </Card>
            
            <Card className={`bg-gradient-to-br ${financialStats.totals?.margine_6m >= 0 ? 'from-green-500 to-green-600' : 'from-red-500 to-red-600'} text-white rounded-sm`}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium opacity-80 uppercase">{t('margin_6m') || 'Margine 6 Mesi'}</p>
                    <p className="text-2xl font-bold mt-1">€{financialStats.totals?.margine_6m?.toLocaleString()}</p>
                  </div>
                  <DollarSign className="w-8 h-8 opacity-80" />
                </div>
              </CardContent>
            </Card>
          </div>
          
          {/* Financial Charts */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Stock per Magazzino */}
            <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
              <CardHeader className="pb-2">
                <CardTitle className="font-barlow text-lg font-bold text-slate-800 dark:text-white uppercase tracking-tight flex items-center gap-2">
                  <Warehouse className="w-5 h-5 text-blue-500" />
                  {t('stock_per_warehouse') || 'Stock per Magazzino'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {financialStats.stock_per_magazzino?.length > 0 ? (
                  <ResponsiveContainer width="100%" height={200}>
                    <PieChart>
                      <Pie
                        data={financialStats.stock_per_magazzino}
                        cx="50%"
                        cy="50%"
                        innerRadius={40}
                        outerRadius={70}
                        paddingAngle={5}
                        dataKey="value"
                        label={({ name, value }) => `${name}: €${value}`}
                        labelLine={false}
                      >
                        {financialStats.stock_per_magazzino.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={STOCK_COLORS[index % STOCK_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value) => `€${value.toLocaleString()}`} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-[200px] flex items-center justify-center text-slate-500">
                    {t('no_stock') || 'Nessun stock'}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Acquisti per Fornitore */}
            <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
              <CardHeader className="pb-2">
                <CardTitle className="font-barlow text-lg font-bold text-slate-800 dark:text-white uppercase tracking-tight flex items-center gap-2">
                  <ShoppingCart className="w-5 h-5 text-orange-500" />
                  {t('purchases_per_supplier') || 'Acquisti per Fornitore'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {financialStats.acquisti_per_fornitore?.length > 0 ? (
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={financialStats.acquisti_per_fornitore} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis type="number" tick={{ fill: '#64748b', fontSize: 10 }} />
                      <YAxis dataKey="name" type="category" tick={{ fill: '#64748b', fontSize: 10 }} width={80} />
                      <Tooltip formatter={(value) => `€${value.toLocaleString()}`} />
                      <Bar dataKey="value" fill="#F59E0B" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-[200px] flex items-center justify-center text-slate-500">
                    {t('no_data') || 'Nessun dato'}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Trend Vendite vs Acquisti */}
            <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
              <CardHeader className="pb-2">
                <CardTitle className="font-barlow text-lg font-bold text-slate-800 dark:text-white uppercase tracking-tight flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-emerald-500" />
                  {t('sales_vs_purchases') || 'Vendite vs Acquisti'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {financialStats.trend_vendite_acquisti?.length > 0 ? (
                  <ResponsiveContainer width="100%" height={200}>
                    <AreaChart data={financialStats.trend_vendite_acquisti}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis dataKey="month" tick={{ fill: '#64748b', fontSize: 10 }} />
                      <YAxis tick={{ fill: '#64748b', fontSize: 10 }} />
                      <Tooltip formatter={(value) => `€${value.toLocaleString()}`} />
                      <Legend />
                      <Area type="monotone" dataKey="vendite" stackId="1" stroke="#10B981" fill="#10B981" fillOpacity={0.6} name={t('sales') || 'Vendite'} />
                      <Area type="monotone" dataKey="acquisti" stackId="2" stroke="#F59E0B" fill="#F59E0B" fillOpacity={0.6} name={t('purchases') || 'Acquisti'} />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-[200px] flex items-center justify-center text-slate-500">
                    {t('no_data') || 'Nessun dato'}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
          
          {/* Profit Margin per Cantiere */}
          {profitMargins && (
            <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="font-barlow text-lg font-bold text-slate-800 dark:text-white uppercase tracking-tight flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-green-500" />
                    Margine Profitto Cantieri
                  </CardTitle>
                  <div className="flex items-center gap-4 text-sm">
                    <span className="text-green-600 font-medium">
                      ✅ {profitMargins.summary?.cantieri_profittevoli || 0} Profittevoli
                    </span>
                    <span className="text-red-600 font-medium">
                      ❌ {profitMargins.summary?.cantieri_in_perdita || 0} In Perdita
                    </span>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {/* Summary Row */}
                <div className="grid grid-cols-4 gap-4 mb-4">
                  <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                    <p className="text-xs text-blue-600 dark:text-blue-400 uppercase">Ricavi Totali</p>
                    <p className="text-xl font-bold text-blue-700 dark:text-blue-300">
                      €{profitMargins.summary?.totale_ricavi?.toLocaleString('it-IT') || 0}
                    </p>
                  </div>
                  <div className="p-3 bg-orange-50 dark:bg-orange-900/20 rounded-lg">
                    <p className="text-xs text-orange-600 dark:text-orange-400 uppercase">Costi Totali</p>
                    <p className="text-xl font-bold text-orange-700 dark:text-orange-300">
                      €{profitMargins.summary?.totale_costi?.toLocaleString('it-IT') || 0}
                    </p>
                  </div>
                  <div className={`p-3 rounded-lg ${profitMargins.summary?.margine_complessivo >= 0 ? 'bg-green-50 dark:bg-green-900/20' : 'bg-red-50 dark:bg-red-900/20'}`}>
                    <p className={`text-xs uppercase ${profitMargins.summary?.margine_complessivo >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>Margine Complessivo</p>
                    <p className={`text-xl font-bold ${profitMargins.summary?.margine_complessivo >= 0 ? 'text-green-700 dark:text-green-300' : 'text-red-700 dark:text-red-300'}`}>
                      €{profitMargins.summary?.margine_complessivo?.toLocaleString('it-IT') || 0}
                    </p>
                  </div>
                  <div className="p-3 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
                    <p className="text-xs text-purple-600 dark:text-purple-400 uppercase">Margine %</p>
                    <p className="text-xl font-bold text-purple-700 dark:text-purple-300">
                      {profitMargins.summary?.margine_percentuale || 0}%
                    </p>
                  </div>
                </div>
                
                {/* Cantieri List */}
                <div className="space-y-2 max-h-[300px] overflow-y-auto">
                  {profitMargins.cantieri?.map((c) => (
                    <div 
                      key={c.cantiere_id}
                      className={`flex items-center justify-between p-3 rounded-lg cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 ${
                        c.is_profitable ? 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700' : 'bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800'
                      }`}
                      onClick={() => navigate(`/cantieri/${c.cantiere_id}`)}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          c.is_profitable ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'
                        }`}>
                          {c.is_profitable ? <TrendingUp className="w-5 h-5" /> : <TrendingDown className="w-5 h-5" />}
                        </div>
                        <div>
                          <p className="font-medium text-slate-800 dark:text-white">{c.cantiere_name}</p>
                          <p className="text-xs text-slate-500">
                            Ricavi: €{c.ricavi?.totale?.toLocaleString('it-IT')} | Costi: €{c.costi?.totale?.toLocaleString('it-IT')}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className={`font-bold text-lg ${c.is_profitable ? 'text-green-600' : 'text-red-600'}`}>
                          €{c.margine?.toLocaleString('it-IT')}
                        </p>
                        <Badge className={c.is_profitable ? 'bg-green-500' : 'bg-red-500'}>
                          {c.margine_percentuale}%
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* AI Suggestions Widget - Only for Dirigente/Finanze */}
      {canViewFinancials && aiSuggestions?.suggestions && (
        <Card className="bg-gradient-to-br from-purple-50 to-blue-50 dark:from-purple-900/20 dark:to-blue-900/20 border border-purple-200 dark:border-purple-800 rounded-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="font-barlow text-lg font-bold text-purple-800 dark:text-purple-200 uppercase tracking-tight flex items-center gap-2">
                <Bot className="w-5 h-5" />
                {t('ai_suggestions') || 'Suggerimenti IA'}
                <Sparkles className="w-4 h-4 text-yellow-500" />
              </CardTitle>
              <Button 
                variant="outline" 
                size="sm"
                onClick={() => navigate('/ai-assistant')}
                className="border-purple-300 text-purple-700 hover:bg-purple-100"
              >
                <MessageSquare className="w-4 h-4 mr-1" />
                {t('chat_with_ai') || 'Chatta con IA'}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {aiSuggestions.suggestions.map((suggestion, idx) => {
                const icons = {
                  warning: <AlertTriangle className="w-5 h-5 text-amber-500" />,
                  success: <CheckCircle className="w-5 h-5 text-green-500" />,
                  info: <Info className="w-5 h-5 text-blue-500" />,
                  tip: <Lightbulb className="w-5 h-5 text-yellow-500" />
                };
                const colors = {
                  warning: 'bg-amber-50 border-amber-200 dark:bg-amber-900/20 dark:border-amber-800',
                  success: 'bg-green-50 border-green-200 dark:bg-green-900/20 dark:border-green-800',
                  info: 'bg-blue-50 border-blue-200 dark:bg-blue-900/20 dark:border-blue-800',
                  tip: 'bg-yellow-50 border-yellow-200 dark:bg-yellow-900/20 dark:border-yellow-800'
                };
                return (
                  <div 
                    key={idx}
                    className={`p-3 rounded-lg border ${colors[suggestion.type] || colors.info}`}
                  >
                    <div className="flex items-start gap-2">
                      {icons[suggestion.type] || icons.info}
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm text-slate-800 dark:text-white">{suggestion.title}</p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{suggestion.message}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Bottom Row - Lists */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Pending Materials - Hazard Style */}
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardHeader className="pb-2 border-b border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between">
              <CardTitle className="font-barlow text-lg font-bold text-slate-800 dark:text-white uppercase tracking-tight flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-500" />
                {t('missing_materials')}
              </CardTitle>
              <Button variant="ghost" size="sm" onClick={() => navigate('/materials')}>
                {t('view_all')} <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {materialiPending.length > 0 ? (
              <div className="divide-y divide-slate-200 dark:divide-slate-700">
                {materialiPending.map((m) => (
                  <div key={m.id} className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-manrope font-medium text-slate-800 dark:text-white">
                          {m.product_name}
                        </p>
                        <p className="text-sm text-slate-500">{m.cantiere_name}</p>
                      </div>
                      <div className="text-right">
                        <Badge className={m.urgency === 'urgente' ? 'bg-red-500/10 text-red-500 border-red-500/30' : 'bg-amber-500/10 text-amber-500 border-amber-500/30'}>
                          {m.urgency === 'urgente' ? t('urgent').toUpperCase() : t('normal').toUpperCase()}
                        </Badge>
                        <p className="text-sm text-slate-500 mt-1">{m.quantity} {m.unit}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center text-slate-500">
                <Package className="w-12 h-12 mx-auto mb-2 opacity-30" />
                {t('no_missing_materials')}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Feedback */}
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardHeader className="pb-2 border-b border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between">
              <CardTitle className="font-barlow text-lg font-bold text-slate-800 dark:text-white uppercase tracking-tight flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-purple-500" />
                {t('recent_feedback')}
              </CardTitle>
              <Button variant="ghost" size="sm" onClick={() => navigate('/feedback')}>
                {t('view_all')} <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {recentFeedback.length > 0 ? (
              <div className="divide-y divide-slate-200 dark:divide-slate-700">
                {recentFeedback.map((f) => (
                  <div key={f.id} className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <Badge variant="outline" className="mb-2">
                          {f.category}
                        </Badge>
                        <p className="font-manrope text-sm text-slate-600 dark:text-slate-300 line-clamp-2">
                          {f.message}
                        </p>
                      </div>
                      <span className="text-xs text-slate-400 whitespace-nowrap">
                        {new Date(f.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-8 text-center text-slate-500">
                <MessageSquare className="w-12 h-12 mx-auto mb-2 opacity-30" />
                {t('no_feedback')}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default SupervisorDashboard;
