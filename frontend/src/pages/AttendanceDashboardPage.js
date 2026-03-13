import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { 
  Users, Clock, Euro, AlertTriangle, CheckCircle, XCircle,
  TrendingUp, TrendingDown, Calendar, MapPin, RefreshCw,
  FileText, Download, Building2, UserCheck, UserX
} from 'lucide-react';
import { toast } from 'sonner';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell } from 'recharts';
import { useTheme } from '../contexts/ThemeContext';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

const AttendanceDashboardPage = () => {
  const { theme } = useTheme();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dashboard, setDashboard] = useState(null);
  const [laborBudget, setLaborBudget] = useState(null);
  const [monthlyReport, setMonthlyReport] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));

  useEffect(() => {
    fetchData();
    // Auto-refresh every 30 seconds
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, [selectedMonth]);

  const fetchData = async () => {
    try {
      const token = localStorage.getItem('token');
      const headers = { Authorization: `Bearer ${token}` };
      
      const [dashRes, budgetRes, payrollRes] = await Promise.all([
        axios.get(`${API}/attendance/dashboard`, { headers }),
        axios.get(`${API}/report/labor-budget?month=${selectedMonth}`, { headers }),
        axios.get(`${API}/report/monthly-payroll?month=${selectedMonth}`, { headers })
      ]);
      
      setDashboard(dashRes.data);
      setLaborBudget(budgetRes.data);
      setMonthlyReport(payrollRes.data);
    } catch (err) {
      console.error('Error fetching data:', err);
      toast.error('Gabim në ngarkimin e të dhënave');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="w-8 h-8 animate-spin text-brand-orange" />
      </div>
    );
  }

  const { today, month, per_cantiere, work_schedule } = dashboard || {};

  // Prepare chart data for labor costs per cantiere
  const cantiereChartData = (laborBudget?.cantieri || []).slice(0, 8).map(c => ({
    name: c.cantiere_name?.substring(0, 15) || 'N/A',
    budget: c.budget,
    actual: c.actual_cost,
    variance: c.variance
  }));

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="font-barlow text-2xl md:text-3xl font-bold uppercase tracking-tight text-slate-800 dark:text-white">
            Dashboard Presenze
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Monitoraggio in tempo reale • Orario: {work_schedule?.morning_start}-{work_schedule?.morning_end}, {work_schedule?.afternoon_start}-{work_schedule?.afternoon_end}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Select value={selectedMonth} onValueChange={setSelectedMonth}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: 12 }, (_, i) => {
                const date = new Date();
                date.setMonth(date.getMonth() - i);
                const value = date.toISOString().slice(0, 7);
                return (
                  <SelectItem key={value} value={value}>
                    {date.toLocaleDateString('sq-AL', { month: 'long', year: 'numeric' })}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
          <Button onClick={handleRefresh} disabled={refreshing} variant="outline">
            <RefreshCw className={`w-4 h-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
            Përditëso
          </Button>
        </div>
      </div>

      {/* Today's Stats */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card className="bg-gradient-to-br from-blue-500 to-blue-600 text-white">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-blue-100 uppercase">Sot Aktiv</p>
                <p className="text-3xl font-bold">{today?.active_count || 0}</p>
              </div>
              <UserCheck className="w-8 h-8 text-blue-200" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-green-500 to-green-600 text-white">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-green-100 uppercase">Përfunduar</p>
                <p className="text-3xl font-bold">{today?.completed_count || 0}</p>
              </div>
              <CheckCircle className="w-8 h-8 text-green-200" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-red-500 to-red-600 text-white">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-red-100 uppercase">Mungojnë</p>
                <p className="text-3xl font-bold">{today?.absent_count || 0}</p>
              </div>
              <UserX className="w-8 h-8 text-red-200" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-amber-500 to-amber-600 text-white">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-amber-100 uppercase">Paralajmërime</p>
                <p className="text-3xl font-bold">{today?.warnings?.length || 0}</p>
              </div>
              <AlertTriangle className="w-8 h-8 text-amber-200" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-500 to-purple-600 text-white">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-purple-100 uppercase">Kosto Sot</p>
                <p className="text-2xl font-bold">€{today?.labor_cost?.toFixed(0) || 0}</p>
              </div>
              <Euro className="w-8 h-8 text-purple-200" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Monthly Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                <Clock className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase">Orë Totale Muaji</p>
                <p className="text-xl font-bold">{month?.total_hours?.toFixed(0) || 0}h</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-orange-600" />
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase">Orë Shtesë</p>
                <p className="text-xl font-bold">{month?.overtime_hours?.toFixed(1) || 0}h</p>
                <p className="text-[10px] text-slate-400">+{((work_schedule?.overtime_rate - 1) * 100).toFixed(0)}% tarifë</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
                <Euro className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase">Kosto Totale</p>
                <p className="text-xl font-bold">€{month?.total_cost?.toFixed(0) || 0}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center">
                <Calendar className="w-5 h-5 text-purple-600" />
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase">Ditë Pune</p>
                <p className="text-xl font-bold">{month?.work_days || 0}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList>
          <TabsTrigger value="overview">Përmbledhje</TabsTrigger>
          <TabsTrigger value="budget">Budget vs Aktual</TabsTrigger>
          <TabsTrigger value="cantieri">Per Kantier</TabsTrigger>
          <TabsTrigger value="warnings">Paralajmërime</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Budget vs Actual Chart */}
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
              <CardHeader>
                <CardTitle className="text-sm uppercase flex items-center gap-2">
                  <TrendingUp className="w-4 h-4" />
                  Budget vs Kosto Aktuale per Kantier
                </CardTitle>
              </CardHeader>
              <CardContent>
                {cantiereChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={cantiereChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#374151' : '#e5e7eb'} />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="budget" name="Budget" fill="#3b82f6" />
                      <Bar dataKey="actual" name="Aktual" fill="#10b981" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-64 flex items-center justify-center text-slate-500">
                    Nuk ka të dhëna
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Monthly Summary */}
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
              <CardHeader>
                <CardTitle className="text-sm uppercase flex items-center gap-2">
                  <Euro className="w-4 h-4" />
                  Përmbledhja Mujore
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                    <p className="text-xs text-blue-600 dark:text-blue-400 uppercase">Kosto Kantierësh</p>
                    <p className="text-2xl font-bold">€{monthlyReport?.summary?.cantieri_total?.toFixed(2) || 0}</p>
                  </div>
                  <div className="p-4 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
                    <p className="text-xs text-purple-600 dark:text-purple-400 uppercase">Paga Administrative</p>
                    <p className="text-2xl font-bold">€{monthlyReport?.summary?.admin_total?.toFixed(2) || 0}</p>
                  </div>
                  <div className="p-4 bg-green-50 dark:bg-green-900/20 rounded-lg border-2 border-green-200 dark:border-green-800">
                    <p className="text-xs text-green-600 dark:text-green-400 uppercase">Totali i Përgjithshëm</p>
                    <p className="text-3xl font-bold text-green-700 dark:text-green-400">
                      €{monthlyReport?.summary?.grand_total?.toFixed(2) || 0}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Budget Tab */}
        <TabsContent value="budget">
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-sm uppercase">Confronto Budget vs Kosto Reale</CardTitle>
              <div className="flex items-center gap-2">
                <Badge variant={laborBudget?.summary?.cantieri_over_budget > 0 ? 'destructive' : 'default'}>
                  {laborBudget?.summary?.cantieri_over_budget || 0} mbi budget
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b dark:border-slate-700">
                      <th className="text-left py-2 px-3">Kantier</th>
                      <th className="text-right py-2 px-3">Budget</th>
                      <th className="text-right py-2 px-3">Aktual</th>
                      <th className="text-right py-2 px-3">Variancë</th>
                      <th className="text-right py-2 px-3">Orë</th>
                      <th className="text-right py-2 px-3">Punëtorë</th>
                      <th className="text-center py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(laborBudget?.cantieri || []).map((c, idx) => (
                      <tr key={idx} className={`border-b dark:border-slate-800 ${c.over_budget ? 'bg-red-50 dark:bg-red-900/10' : ''}`}>
                        <td className="py-2 px-3 font-medium">{c.cantiere_name}</td>
                        <td className="py-2 px-3 text-right font-mono">€{c.budget?.toFixed(0)}</td>
                        <td className="py-2 px-3 text-right font-mono">€{c.actual_cost?.toFixed(0)}</td>
                        <td className={`py-2 px-3 text-right font-mono ${c.variance < 0 ? 'text-red-500' : 'text-green-500'}`}>
                          {c.variance >= 0 ? '+' : ''}{c.variance?.toFixed(0)}
                          <span className="text-xs ml-1">({c.variance_pct?.toFixed(0)}%)</span>
                        </td>
                        <td className="py-2 px-3 text-right font-mono">{c.total_hours?.toFixed(1)}h</td>
                        <td className="py-2 px-3 text-right">{c.workers_count}</td>
                        <td className="py-2 px-3 text-center">
                          {c.over_budget ? (
                            <Badge variant="destructive">Mbi Budget</Badge>
                          ) : (
                            <Badge variant="outline" className="text-green-600">OK</Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 dark:bg-slate-800 font-bold">
                      <td className="py-2 px-3">TOTALI</td>
                      <td className="py-2 px-3 text-right font-mono">€{laborBudget?.summary?.total_budget?.toFixed(0)}</td>
                      <td className="py-2 px-3 text-right font-mono">€{laborBudget?.summary?.total_actual?.toFixed(0)}</td>
                      <td className={`py-2 px-3 text-right font-mono ${laborBudget?.summary?.total_variance < 0 ? 'text-red-500' : 'text-green-500'}`}>
                        {laborBudget?.summary?.total_variance >= 0 ? '+' : ''}{laborBudget?.summary?.total_variance?.toFixed(0)}
                      </td>
                      <td colSpan={3}></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Per Cantiere Tab */}
        <TabsContent value="cantieri">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(per_cantiere || []).map((c, idx) => (
              <Card key={idx} className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold text-sm">{c.name || 'N/A'}</h3>
                      <p className="text-xs text-slate-500">{c.worker_count} punëtorë</p>
                    </div>
                    <Building2 className="w-5 h-5 text-slate-400" />
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <p className="text-slate-500">Orë</p>
                      <p className="font-mono font-semibold">{c.hours?.toFixed(1)}h</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Kosto</p>
                      <p className="font-mono font-semibold">€{c.cost?.toFixed(0)}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Warnings Tab */}
        <TabsContent value="warnings">
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader>
              <CardTitle className="text-sm uppercase flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                Paralajmërime të Sotme
              </CardTitle>
            </CardHeader>
            <CardContent>
              {(today?.warnings || []).length > 0 ? (
                <div className="space-y-3">
                  {today.warnings.map((w, idx) => (
                    <div key={idx} className="flex items-center gap-3 p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg">
                      <AlertTriangle className="w-5 h-5 text-amber-500" />
                      <div className="flex-1">
                        <p className="font-medium">{w.user_name}</p>
                        <p className="text-xs text-slate-500">{w.warning_message}</p>
                      </div>
                      <Badge variant="outline" className="text-amber-600">
                        {w.cantiere_name}
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-slate-500">
                  <CheckCircle className="w-12 h-12 mx-auto mb-2 text-green-500 opacity-50" />
                  <p>Asnjë paralajmërim sot</p>
                </div>
              )}

              {/* Absent Workers */}
              {(today?.absent_workers || []).length > 0 && (
                <div className="mt-6">
                  <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
                    <UserX className="w-4 h-4 text-red-500" />
                    Punëtorë që Mungojnë
                  </h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    {today.absent_workers.map((w, idx) => (
                      <div key={idx} className="p-2 bg-red-50 dark:bg-red-900/20 rounded text-sm">
                        {w.name}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default AttendanceDashboardPage;
