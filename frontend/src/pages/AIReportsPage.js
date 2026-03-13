import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Badge } from '../components/ui/badge';
import { 
  Sparkles, FileText, TrendingUp, Building2, Users, Package,
  Truck, Download, Mail, Loader2, RefreshCw, AlertTriangle,
  Euro, Clock, Calendar
} from 'lucide-react';
import { toast } from 'sonner';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell, Legend } from 'recharts';
import { useTheme } from '../contexts/ThemeContext';
import jsPDF from 'jspdf';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

const AIReportsPage = () => {
  const { theme } = useTheme();
  const [loading, setLoading] = useState(false);
  const [financialReport, setFinancialReport] = useState(null);
  const [insights, setInsights] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));
  const [selectedCantiere, setSelectedCantiere] = useState('');
  const [cantiereReport, setCantiereReport] = useState(null);
  const [cantieri, setCantieri] = useState([]);

  useEffect(() => {
    fetchCantieri();
    fetchInsights();
  }, []);

  useEffect(() => {
    if (selectedMonth) {
      fetchFinancialReport();
    }
  }, [selectedMonth]);

  useEffect(() => {
    if (selectedCantiere) {
      fetchCantiereReport();
    }
  }, [selectedCantiere]);

  const fetchCantieri = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API}/cantieri`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setCantieri(res.data);
    } catch (err) {
      console.error('Error:', err);
    }
  };

  const fetchInsights = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API}/ai/insights`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setInsights(res.data);
    } catch (err) {
      console.error('Insights error:', err);
    }
  };

  const fetchFinancialReport = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API}/ai/report/financial?month=${selectedMonth}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setFinancialReport(res.data);
    } catch (err) {
      console.error('Error:', err);
      toast.error('Gabim në gjenerimin e raportit');
    } finally {
      setLoading(false);
    }
  };

  const fetchCantiereReport = async () => {
    if (!selectedCantiere) return;
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API}/ai/report/cantiere/${selectedCantiere}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setCantiereReport(res.data);
    } catch (err) {
      console.error('Error:', err);
      toast.error('Gabim në gjenerimin e raportit');
    } finally {
      setLoading(false);
    }
  };

  const sendEmailReport = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      await axios.post(`${API}/ai/send-monthly-report`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success('Raporti u dërgua me email');
    } catch (err) {
      toast.error('Gabim në dërgimin e email');
    } finally {
      setLoading(false);
    }
  };

  const exportPDF = () => {
    if (!financialReport) return;
    
    const doc = new jsPDF();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.text('EUROSISTEM - Raport Financiar', 20, 20);
    
    doc.setFontSize(12);
    doc.setFont('helvetica', 'normal');
    doc.text(`Muaji: ${selectedMonth}`, 20, 35);
    
    doc.setFont('helvetica', 'bold');
    doc.text('Permbledhje:', 20, 50);
    doc.setFont('helvetica', 'normal');
    
    const data = [
      ['Te ardhura:', `€${financialReport.revenue?.toLocaleString()}`],
      ['Blerje:', `€${financialReport.purchases?.toLocaleString()}`],
      ['Kosto pune:', `€${financialReport.labor_costs?.toLocaleString()}`],
      ['Administrative:', `€${financialReport.admin_costs?.toLocaleString()}`],
      ['Fitimi Neto:', `€${financialReport.net_profit?.toLocaleString()}`],
      ['Marzhi:', `${financialReport.margin_pct}%`]
    ];
    
    let y = 60;
    data.forEach(([label, value]) => {
      doc.text(label, 20, y);
      doc.text(value, 80, y);
      y += 10;
    });
    
    y += 10;
    doc.setFont('helvetica', 'bold');
    doc.text('Analiza AI:', 20, y);
    doc.setFont('helvetica', 'normal');
    
    const lines = doc.splitTextToSize(financialReport.ai_summary || '', 170);
    doc.text(lines, 20, y + 10);
    
    doc.save(`Raport_Financiar_${selectedMonth}.pdf`);
    toast.success('PDF u shkarkua');
  };

  // Prepare chart data
  const revenueChartData = financialReport?.revenue_by_client 
    ? Object.entries(financialReport.revenue_by_client).map(([name, value]) => ({
        name: name.substring(0, 15),
        value: value
      }))
    : [];

  const expensesChartData = financialReport?.expenses_by_category
    ? Object.entries(financialReport.expenses_by_category).map(([name, value]) => ({
        name,
        value
      }))
    : [];

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="font-barlow text-2xl md:text-3xl font-bold uppercase tracking-tight text-slate-800 dark:text-white flex items-center gap-2">
            <Sparkles className="w-8 h-8 text-brand-orange" />
            Raporte AI
          </h1>
          <p className="text-slate-500 text-sm mt-1">Raporte inteligjente të gjeneruara nga AI</p>
        </div>
      </div>

      {/* AI Insights */}
      {insights && (
        <Card className="bg-gradient-to-r from-brand-orange/10 to-orange-500/10 border-brand-orange/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm uppercase flex items-center gap-2 text-brand-orange">
              <Sparkles className="w-4 h-4" />
              AI Insights - Sot
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="prose prose-sm dark:prose-invert max-w-none">
              <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-300">{insights.insights}</p>
            </div>
            {(insights.alerts?.expiring_certificates > 0 || insights.alerts?.sites_over_budget > 0) && (
              <div className="flex gap-4 mt-4">
                {insights.alerts?.expiring_certificates > 0 && (
                  <Badge variant="destructive" className="flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" />
                    {insights.alerts.expiring_certificates} certifikata që skadojnë
                  </Badge>
                )}
                {insights.alerts?.sites_over_budget > 0 && (
                  <Badge variant="destructive" className="flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" />
                    {insights.alerts.sites_over_budget} kantiere mbi buxhet
                  </Badge>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="financial" className="space-y-4">
        <TabsList>
          <TabsTrigger value="financial" className="flex items-center gap-1">
            <Euro className="w-4 h-4" />
            Financiar
          </TabsTrigger>
          <TabsTrigger value="cantiere" className="flex items-center gap-1">
            <Building2 className="w-4 h-4" />
            Kantieri
          </TabsTrigger>
        </TabsList>

        {/* Financial Report Tab */}
        <TabsContent value="financial">
          <div className="space-y-4">
            {/* Controls */}
            <div className="flex flex-wrap items-center gap-3">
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
              <Button onClick={fetchFinancialReport} disabled={loading} variant="outline">
                <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
                Rifresko
              </Button>
              <Button onClick={exportPDF} disabled={!financialReport} variant="outline">
                <Download className="w-4 h-4 mr-2" />
                PDF
              </Button>
              <Button onClick={sendEmailReport} disabled={loading} className="bg-brand-orange hover:bg-brand-orange/90">
                <Mail className="w-4 h-4 mr-2" />
                Dërgo Email
              </Button>
            </div>

            {financialReport && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Summary Cards */}
                <Card className="bg-white dark:bg-slate-900">
                  <CardHeader>
                    <CardTitle className="text-sm uppercase">Përmbledhje Financiare</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-4 bg-green-50 dark:bg-green-900/20 rounded-lg">
                        <p className="text-xs text-green-600 uppercase">Të Ardhura</p>
                        <p className="text-2xl font-bold text-green-700">€{financialReport.revenue?.toLocaleString()}</p>
                      </div>
                      <div className="p-4 bg-red-50 dark:bg-red-900/20 rounded-lg">
                        <p className="text-xs text-red-600 uppercase">Blerje</p>
                        <p className="text-2xl font-bold text-red-700">€{financialReport.purchases?.toLocaleString()}</p>
                      </div>
                      <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                        <p className="text-xs text-blue-600 uppercase">Kosto Pune</p>
                        <p className="text-2xl font-bold text-blue-700">€{financialReport.labor_costs?.toLocaleString()}</p>
                      </div>
                      <div className="p-4 bg-purple-50 dark:bg-purple-900/20 rounded-lg">
                        <p className="text-xs text-purple-600 uppercase">Administrative</p>
                        <p className="text-2xl font-bold text-purple-700">€{financialReport.admin_costs?.toLocaleString()}</p>
                      </div>
                    </div>
                    <div className={`p-4 rounded-lg ${financialReport.net_profit >= 0 ? 'bg-emerald-100 dark:bg-emerald-900/30' : 'bg-red-100 dark:bg-red-900/30'}`}>
                      <p className="text-xs uppercase">Fitimi Neto</p>
                      <div className="flex items-baseline gap-2">
                        <p className={`text-3xl font-bold ${financialReport.net_profit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                          €{financialReport.net_profit?.toLocaleString()}
                        </p>
                        <span className="text-sm">({financialReport.margin_pct}% marzh)</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* AI Summary */}
                <Card className="bg-white dark:bg-slate-900">
                  <CardHeader>
                    <CardTitle className="text-sm uppercase flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-brand-orange" />
                      Analiza AI
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="prose prose-sm dark:prose-invert max-w-none">
                      <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                        {financialReport.ai_summary}
                      </p>
                    </div>
                  </CardContent>
                </Card>

                {/* Revenue Chart */}
                <Card className="bg-white dark:bg-slate-900">
                  <CardHeader>
                    <CardTitle className="text-sm uppercase">Të Ardhura për Klient</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {revenueChartData.length > 0 ? (
                      <ResponsiveContainer width="100%" height={250}>
                        <BarChart data={revenueChartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#374151' : '#e5e7eb'} />
                          <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                          <YAxis tick={{ fontSize: 10 }} />
                          <Tooltip />
                          <Bar dataKey="value" fill="#10b981" name="Të Ardhura" />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-48 flex items-center justify-center text-slate-500">Nuk ka të dhëna</div>
                    )}
                  </CardContent>
                </Card>

                {/* Expenses Chart */}
                <Card className="bg-white dark:bg-slate-900">
                  <CardHeader>
                    <CardTitle className="text-sm uppercase">Shpenzime Administrative</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {expensesChartData.length > 0 ? (
                      <ResponsiveContainer width="100%" height={250}>
                        <PieChart>
                          <Pie
                            data={expensesChartData}
                            cx="50%"
                            cy="50%"
                            labelLine={false}
                            label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                            outerRadius={80}
                            dataKey="value"
                          >
                            {expensesChartData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-48 flex items-center justify-center text-slate-500">Nuk ka të dhëna</div>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </TabsContent>

        {/* Cantiere Report Tab */}
        <TabsContent value="cantiere">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Select value={selectedCantiere} onValueChange={setSelectedCantiere}>
                <SelectTrigger className="w-64">
                  <SelectValue placeholder="Zgjidh kantierin" />
                </SelectTrigger>
                <SelectContent>
                  {cantieri.map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedCantiere && (
                <Button onClick={fetchCantiereReport} disabled={loading} variant="outline">
                  <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
                  Gjenero Raport
                </Button>
              )}
            </div>

            {cantiereReport && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Cantiere Info */}
                <Card className="bg-white dark:bg-slate-900">
                  <CardHeader>
                    <CardTitle className="text-sm uppercase">{cantiereReport.cantiere?.name}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center gap-2">
                      <Badge>{cantiereReport.cantiere?.status}</Badge>
                      <span className="text-sm text-slate-500">
                        Avancim: {cantiereReport.cantiere?.progress_percentage || 0}%
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded">
                        <p className="text-xs text-slate-500">Buxhet Total</p>
                        <p className="text-lg font-bold">€{cantiereReport.summary?.budget?.toLocaleString()}</p>
                      </div>
                      <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded">
                        <p className="text-xs text-slate-500">Buxhet Pune</p>
                        <p className="text-lg font-bold">€{cantiereReport.summary?.labor_budget?.toLocaleString()}</p>
                      </div>
                      <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded">
                        <p className="text-xs text-slate-500">Kosto Pune Reale</p>
                        <p className="text-lg font-bold">€{cantiereReport.summary?.total_labor_cost?.toLocaleString()}</p>
                      </div>
                      <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded">
                        <p className="text-xs text-slate-500">Orë Pune</p>
                        <p className="text-lg font-bold">{cantiereReport.summary?.total_hours}h</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 text-sm text-slate-500">
                      <span>{cantiereReport.presenze_count} prezenca</span>
                      <span>{cantiereReport.avanzamenti_count} avancime</span>
                    </div>
                  </CardContent>
                </Card>

                {/* AI Analysis */}
                <Card className="bg-white dark:bg-slate-900">
                  <CardHeader>
                    <CardTitle className="text-sm uppercase flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-brand-orange" />
                      Analiza AI
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="prose prose-sm dark:prose-invert max-w-none">
                      <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-300">
                        {cantiereReport.ai_summary}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default AIReportsPage;
