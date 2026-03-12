import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { 
  Euro, Calendar, Building2, Users, Clock, 
  Package, TrendingUp, Download, FileText, FileSpreadsheet,
  Sparkles, RefreshCw, ArrowUp, ArrowDown, Lightbulb, AlertTriangle,
  CheckCircle, Wallet
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const ReportPage = () => {
  const { t } = useLanguage();
  const { canViewFinances } = useAuth();
  const [summaryReport, setSummaryReport] = useState(null);
  const [cantieri, setCantieri] = useState([]);
  const [selectedCantiere, setSelectedCantiere] = useState('');
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));
  const [cantiereReport, setCantiereReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  
  // Monthly Report state
  const [monthlyReport, setMonthlyReport] = useState(null);
  const [monthlyReportLoading, setMonthlyReportLoading] = useState(false);
  const [monthlyReportHistory, setMonthlyReportHistory] = useState([]);
  
  // Fiscal Export state
  const [fiscalData, setFiscalData] = useState(null);
  const [fiscalLoading, setFiscalLoading] = useState(false);
  const [fiscalMonth, setFiscalMonth] = useState(new Date().getMonth() + 1);
  const [fiscalYear, setFiscalYear] = useState(new Date().getFullYear());

  useEffect(() => {
    fetchInitialData();
  }, []);

  useEffect(() => {
    if (selectedMonth) {
      fetchSummaryReport();
    }
  }, [selectedMonth]);

  useEffect(() => {
    if (selectedCantiere && selectedMonth) {
      fetchCantiereReport();
    }
  }, [selectedCantiere, selectedMonth]);

  const fetchInitialData = async () => {
    try {
      const [cantieriRes] = await Promise.all([
        axios.get(`${API}/cantieri`)
      ]);
      setCantieri(cantieriRes.data);
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchSummaryReport = async () => {
    try {
      const res = await axios.get(`${API}/report/summary?month=${selectedMonth}`);
      setSummaryReport(res.data);
    } catch (err) {
      console.error('Error:', err);
    }
  };

  const fetchCantiereReport = async () => {
    try {
      const res = await axios.get(`${API}/report/cantiere/${selectedCantiere}?month=${selectedMonth}`);
      setCantiereReport(res.data);
    } catch (err) {
      console.error('Error:', err);
    }
  };

  // Monthly Report functions
  const fetchMonthlyReport = async (withAI = true) => {
    setMonthlyReportLoading(true);
    try {
      const [year, month] = selectedMonth.split('-');
      const endpoint = withAI ? 'reports/monthly/with-ai' : 'reports/monthly';
      const res = await axios.get(`${API}/${endpoint}?month=${month}&year=${year}`);
      setMonthlyReport(res.data);
    } catch (err) {
      console.error('Error fetching monthly report:', err);
      if (err.response?.status === 401) {
        toast.error('Sessione scaduta, effettua nuovamente il login');
      } else if (err.response?.status === 403) {
        toast.error('Non hai i permessi per visualizzare i report');
      } else {
        toast.error('Gabim në ngarkimin e raportit mujor');
      }
    } finally {
      setMonthlyReportLoading(false);
    }
  };

  const fetchMonthlyReportHistory = async () => {
    try {
      const res = await axios.get(`${API}/reports/monthly/history`);
      setMonthlyReportHistory(res.data);
    } catch (err) {
      console.error('Error:', err);
    }
  };

  const downloadMonthlyReportPDF = async (reportId) => {
    try {
      const response = await axios.get(`${API}/reports/monthly/${reportId}/pdf`, {
        responseType: 'blob'
      });
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `report_mensile.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success('PDF scaricato');
    } catch (err) {
      toast.error('Gabim në shkarkimin e PDF');
    }
  };

  // Fiscal Export functions
  const fetchFiscalData = async () => {
    setFiscalLoading(true);
    try {
      const res = await axios.get(`${API}/export/fiscale-albania?month=${fiscalMonth}&year=${fiscalYear}`);
      setFiscalData(res.data);
    } catch (err) {
      toast.error('Gabim në ngarkimin e të dhënave fiskale');
    } finally {
      setFiscalLoading(false);
    }
  };

  const downloadFiscalExcel = async () => {
    try {
      const response = await axios.get(
        `${API}/export/fiscale-albania/excel?month=${fiscalMonth}&year=${fiscalYear}`,
        { responseType: 'blob' }
      );
      const blob = new Blob([response.data], { 
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Deklarata_TVSh_${fiscalYear}-${String(fiscalMonth).padStart(2, '0')}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success('Excel scaricato');
    } catch (err) {
      toast.error('Gabim në shkarkimin Excel');
    }
  };

  const exportReport = async (format) => {
    setExporting(true);
    try {
      const url = selectedCantiere 
        ? `${API}/report/export/${format}?month=${selectedMonth}&cantiere_id=${selectedCantiere}`
        : `${API}/report/export/${format}?month=${selectedMonth}`;
      
      const response = await axios.get(url, { responseType: 'blob' });
      
      const blob = new Blob([response.data]);
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      
      const extension = format === 'excel' ? 'xlsx' : format;
      link.download = `report_${selectedMonth || 'all'}.${extension}`;
      
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);
      
      toast.success(`Report ${format.toUpperCase()} scaricato`);
    } catch (err) {
      toast.error(`Gabim në eksportim ${format.toUpperCase()}`);
    } finally {
      setExporting(false);
    }
  };

  const formatCurrency = (value) => {
    if (!canViewFinances || value === null || value === undefined) return '—';
    return new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(value || 0);
  };

  const costBreakdownData = summaryReport && canViewFinances ? [
    { name: 'Manodopera', value: summaryReport.total_labor_cost || 0 },
    { name: 'Taksat', value: summaryReport.total_labor_tax || 0 },
    { name: 'Materiali', value: summaryReport.total_material_cost || 0 }
  ] : [];

  const cantieriCostData = summaryReport?.cantieri?.map(c => ({
    name: c.cantiere?.name?.substring(0, 12) || 'N/A',
    costo: canViewFinances ? (c.total_cost || 0) : 0,
    ore: c.total_hours || 0
  })) || [];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="report-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">
            {t('report')}
          </h1>
          <p className="font-manrope text-slate-500">Analiza e orëve dhe {canViewFinances ? 'kostove' : 'aktivitetit'}</p>
        </div>
        
        <div className="flex items-center gap-4">
          <div>
            <Label className="text-xs text-slate-500">Muaji</Label>
            <Input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="w-40"
              data-testid="report-month-input"
            />
          </div>
          
          {canViewFinances && (
            <div className="flex gap-2">
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => exportReport('csv')}
                disabled={exporting}
                data-testid="export-csv-btn"
              >
                <Download className="w-4 h-4 mr-1" />
                CSV
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => exportReport('excel')}
                disabled={exporting}
                data-testid="export-excel-btn"
              >
                <FileSpreadsheet className="w-4 h-4 mr-1" />
                Excel
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => exportReport('pdf')}
                disabled={exporting}
                data-testid="export-pdf-btn"
              >
                <FileText className="w-4 h-4 mr-1" />
                PDF
              </Button>
            </div>
          )}
        </div>
      </div>

      <Tabs defaultValue="summary" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="summary" className="font-barlow uppercase">Përmbledhje</TabsTrigger>
          <TabsTrigger value="cantiere" className="font-barlow uppercase">Kantieri</TabsTrigger>
          <TabsTrigger value="monthly" className="font-barlow uppercase" onClick={() => !monthlyReport && fetchMonthlyReport()}>
            <Sparkles className="w-4 h-4 mr-1" />
            Mujore
          </TabsTrigger>
          <TabsTrigger value="fiscale" className="font-barlow uppercase" onClick={() => !fiscalData && fetchFiscalData()}>
            <FileSpreadsheet className="w-4 h-4 mr-1" />
            Fiskale
          </TabsTrigger>
        </TabsList>

        {/* Summary Tab */}
        <TabsContent value="summary" className="mt-6 space-y-6">
          {summaryReport && (
            <>
              {/* Stats Cards */}
              <div className={`grid grid-cols-1 gap-4 ${canViewFinances ? 'md:grid-cols-4' : 'md:grid-cols-2'}`}>
                <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-manrope text-xs font-medium text-slate-500 uppercase tracking-wider">
                          Orët Totale
                        </p>
                        <p className="font-mono text-3xl font-bold text-slate-800 dark:text-white mt-2">
                          {(summaryReport.total_hours || 0).toFixed(1)}h
                        </p>
                      </div>
                      <Clock className="w-10 h-10 text-brand-blue opacity-50" />
                    </div>
                  </CardContent>
                </Card>

                {canViewFinances && (
                  <>
                    <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
                      <CardContent className="p-6">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-manrope text-xs font-medium text-slate-500 uppercase tracking-wider">
                              Kosto e Punës
                            </p>
                            <p className="font-mono text-2xl font-bold text-slate-800 dark:text-white mt-2">
                              {formatCurrency(summaryReport.total_labor_cost)}
                            </p>
                          </div>
                          <Users className="w-10 h-10 text-emerald-500 opacity-50" />
                        </div>
                      </CardContent>
                    </Card>

                    <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
                      <CardContent className="p-6">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-manrope text-xs font-medium text-slate-500 uppercase tracking-wider">
                              Taksat
                            </p>
                            <p className="font-mono text-2xl font-bold text-slate-800 dark:text-white mt-2">
                              {formatCurrency(summaryReport.total_labor_tax)}
                            </p>
                          </div>
                          <FileText className="w-10 h-10 text-amber-500 opacity-50" />
                        </div>
                      </CardContent>
                    </Card>

                    <Card className="bg-brand-blue/10 border-2 border-brand-blue/30 rounded-sm">
                      <CardContent className="p-6">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-manrope text-xs font-medium text-brand-blue uppercase tracking-wider">
                              Totali i Kostove
                            </p>
                            <p className="font-mono text-2xl font-bold text-brand-blue mt-2">
                              {formatCurrency(summaryReport.grand_total)}
                            </p>
                          </div>
                          <Euro className="w-10 h-10 text-brand-blue" />
                        </div>
                      </CardContent>
                    </Card>
                  </>
                )}

                <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-manrope text-xs font-medium text-slate-500 uppercase tracking-wider">
                          Kantieret Aktive
                        </p>
                        <p className="font-mono text-3xl font-bold text-slate-800 dark:text-white mt-2">
                          {summaryReport.cantieri_count || 0}
                        </p>
                      </div>
                      <Building2 className="w-10 h-10 text-purple-500 opacity-50" />
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Charts */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {canViewFinances && costBreakdownData.length > 0 && (
                  <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
                    <CardHeader>
                      <CardTitle className="font-barlow text-lg uppercase tracking-tight">Distribuzione Costi</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={250}>
                        <BarChart data={costBreakdownData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                          <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }} />
                          <YAxis tick={{ fill: '#64748b' }} tickFormatter={(v) => `€${v}`} />
                          <Tooltip 
                            formatter={(value) => formatCurrency(value)}
                            contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155' }}
                          />
                          <Bar dataKey="value" fill="#0066FF" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>
                )}

                <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
                  <CardHeader>
                    <CardTitle className="font-barlow text-lg uppercase tracking-tight">
                      {canViewFinances ? 'Kostot për Kantier' : 'Orët për Kantier'}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {cantieriCostData.length > 0 ? (
                      <ResponsiveContainer width="100%" height={250}>
                        <BarChart data={cantieriCostData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                          <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 10 }} />
                          <YAxis tick={{ fill: '#64748b' }} tickFormatter={(v) => canViewFinances ? `€${v}` : `${v}h`} />
                          <Tooltip 
                            formatter={(value, name) => [canViewFinances ? formatCurrency(value) : `${value}h`, name === 'costo' ? 'Kosto' : 'Orët']}
                            contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155' }}
                          />
                          <Bar dataKey={canViewFinances ? "costo" : "ore"} fill="#10B981" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-[250px] flex items-center justify-center text-slate-500">
                        Nessun dato disponibile
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Cantieri Table */}
              <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
                <CardHeader>
                  <CardTitle className="font-barlow text-lg uppercase tracking-tight">Detajet për Kantier</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700">
                          <th className="text-left py-3 px-4 font-barlow uppercase text-xs text-slate-500">Cantiere</th>
                          <th className="text-right py-3 px-4 font-barlow uppercase text-xs text-slate-500">Ore</th>
                          {canViewFinances && (
                            <>
                              <th className="text-right py-3 px-4 font-barlow uppercase text-xs text-slate-500">Manodopera</th>
                              <th className="text-right py-3 px-4 font-barlow uppercase text-xs text-slate-500">Taksat</th>
                              <th className="text-right py-3 px-4 font-barlow uppercase text-xs text-slate-500">Materiali</th>
                              <th className="text-right py-3 px-4 font-barlow uppercase text-xs text-slate-500">Totale</th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {summaryReport.cantieri?.map((c) => (
                          <tr key={c.cantiere?.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2">
                                <Building2 className="w-4 h-4 text-brand-blue" />
                                <span className="font-manrope font-medium">{c.cantiere?.name}</span>
                              </div>
                            </td>
                            <td className="text-right py-3 px-4 font-mono">{(c.total_hours || 0).toFixed(1)}h</td>
                            {canViewFinances && (
                              <>
                                <td className="text-right py-3 px-4 font-mono">{formatCurrency(c.labor_cost)}</td>
                                <td className="text-right py-3 px-4 font-mono">{formatCurrency(c.labor_tax)}</td>
                                <td className="text-right py-3 px-4 font-mono">{formatCurrency(c.material_cost)}</td>
                                <td className="text-right py-3 px-4 font-mono font-bold text-brand-blue">{formatCurrency(c.total_cost)}</td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        {/* Cantiere Detail Tab */}
        <TabsContent value="cantiere" className="mt-6 space-y-6">
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardContent className="p-6">
              <div className="flex flex-col md:flex-row gap-4">
                <div className="flex-1">
                  <Label>Zgjidh Kantierin</Label>
                  <Select value={selectedCantiere} onValueChange={setSelectedCantiere}>
                    <SelectTrigger data-testid="report-cantiere-select">
                      <SelectValue placeholder="Zgjidh një kantier" />
                    </SelectTrigger>
                    <SelectContent>
                      {cantieri.map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {cantiereReport && (
            <>
              <div className={`grid grid-cols-1 gap-4 ${canViewFinances ? 'md:grid-cols-3' : 'md:grid-cols-1'}`}>
                <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
                  <CardContent className="p-6">
                    <p className="font-manrope text-xs text-slate-500 uppercase mb-2">Orët e Punuara</p>
                    <p className="font-mono text-3xl font-bold">{(cantiereReport.total_hours || 0).toFixed(1)}h</p>
                    <p className="text-sm text-slate-500 mt-1">{cantiereReport.presenze_count} prezenca</p>
                  </CardContent>
                </Card>
                {canViewFinances && (
                  <>
                    <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
                      <CardContent className="p-6">
                        <p className="font-manrope text-xs text-slate-500 uppercase mb-2">Kosto e Punës</p>
                        <p className="font-mono text-3xl font-bold">{formatCurrency(cantiereReport.labor_cost)}</p>
                        <p className="text-sm text-slate-500 mt-1">+ {formatCurrency(cantiereReport.labor_tax)} taksa</p>
                      </CardContent>
                    </Card>
                    <Card className="bg-brand-blue/10 border-2 border-brand-blue/30 rounded-sm">
                      <CardContent className="p-6">
                        <p className="font-manrope text-xs text-brand-blue uppercase mb-2">Kosto Totale</p>
                        <p className="font-mono text-3xl font-bold text-brand-blue">{formatCurrency(cantiereReport.total_cost)}</p>
                      </CardContent>
                    </Card>
                  </>
                )}
              </div>

              <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
                <CardHeader>
                  <CardTitle className="font-barlow text-lg uppercase">Informacionet e Kantierit</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <p className="text-xs text-slate-500 uppercase">Nome</p>
                      <p className="font-manrope font-medium">{cantiereReport.cantiere?.name}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 uppercase">Cliente</p>
                      <p className="font-manrope font-medium">{cantiereReport.cantiere?.client_name}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 uppercase">Avanzamento</p>
                      <p className="font-manrope font-medium">{cantiereReport.cantiere?.progress}%</p>
                    </div>
                    {canViewFinances && (
                      <div>
                        <p className="text-xs text-slate-500 uppercase">Budget</p>
                        <p className="font-manrope font-medium">{cantiereReport.cantiere?.budget ? formatCurrency(cantiereReport.cantiere.budget) : 'N/D'}</p>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </>
          )}

          {!selectedCantiere && (
            <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
              <CardContent className="p-12 text-center">
                <Building2 className="w-16 h-16 mx-auto text-slate-300 mb-4" />
                <p className="text-slate-500">Zgjidh një kantier për të parë raportin e detajuar</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Monthly Report Tab */}
        <TabsContent value="monthly" className="mt-6 space-y-6">
          {/* Header with actions */}
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-purple-500" />
                Report Mujor {selectedMonth && new Date(selectedMonth + '-01').toLocaleDateString('sq-AL', { month: 'long', year: 'numeric' })}
              </h2>
              <p className="text-sm text-slate-500">Analizë e plotë me këshilla IA</p>
            </div>
            <div className="flex gap-2">
              <Button 
                variant="outline" 
                onClick={() => fetchMonthlyReport(true)}
                disabled={monthlyReportLoading}
              >
                {monthlyReportLoading ? (
                  <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4 mr-2" />
                )}
                Rifresko
              </Button>
            </div>
          </div>

          {monthlyReportLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-center">
                <RefreshCw className="w-8 h-8 mx-auto mb-3 animate-spin text-purple-500" />
                <p className="text-slate-500">{t('generating_report') || 'Duke gjeneruar raportin me analizë IA...'}</p>
              </div>
            </div>
          ) : monthlyReport ? (
            <>
              {/* Revenue Comparison */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card className="bg-gradient-to-br from-green-50 to-emerald-100 dark:from-green-900/20 dark:to-emerald-900/30 border-green-200">
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-green-600 font-medium">{t('month_revenue') || 'Të ardhurat e Muajit'}</p>
                        <p className="text-3xl font-bold text-green-700">€{monthlyReport.revenue?.current?.toLocaleString('it-IT', { minimumFractionDigits: 0 }) || 0}</p>
                      </div>
                      <Euro className="w-10 h-10 text-green-500 opacity-50" />
                    </div>
                    <div className="mt-2 flex items-center gap-1">
                      {monthlyReport.revenue?.change >= 0 ? (
                        <ArrowUp className="w-4 h-4 text-green-600" />
                      ) : (
                        <ArrowDown className="w-4 h-4 text-red-600" />
                      )}
                      <span className={`text-sm font-medium ${monthlyReport.revenue?.change >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {monthlyReport.revenue?.change_pct > 0 ? '+' : ''}{monthlyReport.revenue?.change_pct || 0}% {t('vs_previous') || 'vs muaji i kaluar'}
                      </span>
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-gradient-to-br from-blue-50 to-cyan-100 dark:from-blue-900/20 dark:to-cyan-900/30 border-blue-200">
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-blue-600 font-medium">Saldo Cassa EUR</p>
                        <p className="text-3xl font-bold text-blue-700">€{monthlyReport.cash_balance?.eur?.toLocaleString('it-IT', { minimumFractionDigits: 0 }) || 0}</p>
                      </div>
                      <Wallet className="w-10 h-10 text-blue-500 opacity-50" />
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-gradient-to-br from-amber-50 to-orange-100 dark:from-amber-900/20 dark:to-orange-900/30 border-amber-200">
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-amber-600 font-medium">Saldo Cassa LEK</p>
                        <p className="text-3xl font-bold text-amber-700">{monthlyReport.cash_balance?.lek?.toLocaleString('it-IT', { minimumFractionDigits: 0 }) || 0} L</p>
                      </div>
                      <Wallet className="w-10 h-10 text-amber-500 opacity-50" />
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Cantieri Performance */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-green-500" />
                      Kantieri Më Fitimprurës
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {monthlyReport.most_profitable_cantiere ? (
                      <div className="space-y-2">
                        <p className="font-bold text-lg">{monthlyReport.most_profitable_cantiere.name}</p>
                        <div className="grid grid-cols-3 gap-2 text-sm">
                          <div>
                            <p className="text-slate-500">Të Ardhura</p>
                            <p className="font-medium text-green-600">€{monthlyReport.most_profitable_cantiere.revenue?.toLocaleString('it-IT', { minimumFractionDigits: 0 })}</p>
                          </div>
                          <div>
                            <p className="text-slate-500">Kosto</p>
                            <p className="font-medium text-red-600">€{monthlyReport.most_profitable_cantiere.costs?.toLocaleString('it-IT', { minimumFractionDigits: 0 })}</p>
                          </div>
                          <div>
                            <p className="text-slate-500">Fitimi</p>
                            <p className="font-bold text-green-700">€{monthlyReport.most_profitable_cantiere.profit?.toLocaleString('it-IT', { minimumFractionDigits: 0 })}</p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-slate-500">Nuk ka të dhëna</p>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-red-500" />
                      Kantieri Më Pak Fitimprurës
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {monthlyReport.least_profitable_cantiere ? (
                      <div className="space-y-2">
                        <p className="font-bold text-lg">{monthlyReport.least_profitable_cantiere.name}</p>
                        <div className="grid grid-cols-3 gap-2 text-sm">
                          <div>
                            <p className="text-slate-500">Të Ardhura</p>
                            <p className="font-medium text-green-600">€{monthlyReport.least_profitable_cantiere.revenue?.toLocaleString('it-IT', { minimumFractionDigits: 0 })}</p>
                          </div>
                          <div>
                            <p className="text-slate-500">Kosto</p>
                            <p className="font-medium text-red-600">€{monthlyReport.least_profitable_cantiere.costs?.toLocaleString('it-IT', { minimumFractionDigits: 0 })}</p>
                          </div>
                          <div>
                            <p className="text-slate-500">Profitto</p>
                            <p className={`font-bold ${monthlyReport.least_profitable_cantiere.profit >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                              €{monthlyReport.least_profitable_cantiere.profit?.toLocaleString('it-IT', { minimumFractionDigits: 0 })}
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-slate-500">Nessun dato disponibile</p>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Top Worker & Unpaid Invoices */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Users className="w-4 h-4 text-blue-500" />
                      Top Operaio del Mese
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {monthlyReport.top_worker ? (
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                          <Users className="w-6 h-6 text-blue-600" />
                        </div>
                        <div>
                          <p className="font-bold text-lg">{monthlyReport.top_worker.name}</p>
                          <p className="text-slate-500">{monthlyReport.top_worker.hours?.toFixed(1)} ore lavorate</p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-slate-500">Nessun dato disponibile</p>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <FileText className="w-4 h-4 text-amber-500" />
                      Fatture Non Pagate
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <p className="text-2xl font-bold text-amber-600">
                          €{monthlyReport.unpaid_invoices?.total?.toLocaleString('it-IT', { minimumFractionDigits: 0 }) || 0}
                        </p>
                        <p className="text-sm text-slate-500">{monthlyReport.unpaid_invoices?.count || 0} fatture in sospeso</p>
                      </div>
                    </div>
                    {monthlyReport.unpaid_invoices?.list?.length > 0 && (
                      <div className="space-y-1 text-sm">
                        {monthlyReport.unpaid_invoices.list.slice(0, 3).map((inv, idx) => (
                          <div key={idx} className="flex justify-between text-slate-600">
                            <span className="truncate">{inv.number} - {inv.client_name}</span>
                            <span className="font-medium">€{inv.total?.toFixed(0)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* AI Tips */}
              {monthlyReport.ai_tips && monthlyReport.ai_tips.length > 0 && (
                <Card className="bg-gradient-to-br from-purple-50 to-indigo-100 dark:from-purple-900/20 dark:to-indigo-900/30 border-purple-200">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-purple-500" />
                      {t('ai_tips_title') || 'Këshilla IA'} për {monthlyReport.month_name}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {monthlyReport.ai_tips.map((tip, idx) => (
                        <div key={idx} className="bg-white dark:bg-slate-800 p-4 rounded-lg shadow-sm">
                          <div className="flex items-start gap-3">
                            <span className="text-2xl">{tip.icon}</span>
                            <div>
                              <p className="font-semibold text-slate-800 dark:text-white">{tip.title}</p>
                              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{tip.description}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </>
          ) : (
            <Card>
              <CardContent className="py-12 text-center">
                <Sparkles className="w-16 h-16 mx-auto text-slate-300 mb-4" />
                <p className="text-slate-500 mb-4">{t('click_to_generate') || "Kliko 'Rifresko' për të gjeneruar raportin mujor me analizë IA"}</p>
                <Button onClick={() => fetchMonthlyReport(true)} className="bg-purple-500 hover:bg-purple-600">
                  <Sparkles className="w-4 h-4 mr-2" />
                  {t('generate_report') || 'Gjenero Raportin Mujor'}
                </Button>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Fiscale Tab - Albanian Tax Export */}
        <TabsContent value="fiscale" className="mt-6 space-y-6">
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="font-barlow uppercase flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-green-500" />
                  Export Fiscale Albania (TVSh)
                </CardTitle>
                <div className="flex items-center gap-2">
                  <Select value={fiscalMonth.toString()} onValueChange={(v) => setFiscalMonth(parseInt(v))}>
                    <SelectTrigger className="w-32">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[1,2,3,4,5,6,7,8,9,10,11,12].map(m => (
                        <SelectItem key={m} value={m.toString()}>
                          {new Date(2000, m-1, 1).toLocaleString('it-IT', { month: 'long' })}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={fiscalYear.toString()} onValueChange={(v) => setFiscalYear(parseInt(v))}>
                    <SelectTrigger className="w-24">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[2024, 2025, 2026, 2027].map(y => (
                        <SelectItem key={y} value={y.toString()}>{y}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button onClick={fetchFiscalData} variant="outline" size="sm">
                    <RefreshCw className={`w-4 h-4 mr-1 ${fiscalLoading ? 'animate-spin' : ''}`} />
                    Carica
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {fiscalLoading ? (
                <div className="text-center py-8">
                  <RefreshCw className="w-8 h-8 mx-auto animate-spin text-blue-500" />
                  <p className="mt-2 text-slate-500">Caricamento dati fiscali...</p>
                </div>
              ) : fiscalData ? (
                <div className="space-y-6">
                  {/* Company Info */}
                  <div className="p-4 bg-slate-100 dark:bg-slate-800 rounded-lg">
                    <p className="font-bold text-lg">{fiscalData.azienda?.nome}</p>
                    <p className="text-sm text-slate-500">NIPT: {fiscalData.azienda?.nipt}</p>
                    <p className="text-sm text-slate-500">{fiscalData.azienda?.indirizzo}</p>
                    <p className="text-xs text-blue-600 mt-2">Periodo: {fiscalData.periodo}</p>
                  </div>
                  
                  {/* Summary Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Vendite */}
                    <Card className="border-l-4 border-l-green-500">
                      <CardContent className="p-4">
                        <p className="text-xs text-slate-500 uppercase mb-2">Shitjet (Vendite)</p>
                        <p className="text-2xl font-bold text-green-600">
                          €{fiscalData.riepilogo?.vendite?.totale?.toLocaleString('it-IT')}
                        </p>
                        <div className="mt-2 text-sm space-y-1">
                          <p>Fatture: {fiscalData.riepilogo?.vendite?.numero_fatture}</p>
                          <p>Imponibile: €{fiscalData.riepilogo?.vendite?.imponibile?.toLocaleString('it-IT')}</p>
                          <p className="font-medium">TVSh: €{fiscalData.riepilogo?.vendite?.tvsh?.toLocaleString('it-IT')}</p>
                        </div>
                      </CardContent>
                    </Card>
                    
                    {/* Acquisti */}
                    <Card className="border-l-4 border-l-orange-500">
                      <CardContent className="p-4">
                        <p className="text-xs text-slate-500 uppercase mb-2">Blerjet (Acquisti)</p>
                        <p className="text-2xl font-bold text-orange-600">
                          €{fiscalData.riepilogo?.acquisti?.totale?.toLocaleString('it-IT')}
                        </p>
                        <div className="mt-2 text-sm space-y-1">
                          <p>Fatture: {fiscalData.riepilogo?.acquisti?.numero_fatture}</p>
                          <p>Imponibile: €{fiscalData.riepilogo?.acquisti?.imponibile?.toLocaleString('it-IT')}</p>
                          <p className="font-medium">TVSh Credito: €{fiscalData.riepilogo?.acquisti?.tvsh_credito?.toLocaleString('it-IT')}</p>
                        </div>
                      </CardContent>
                    </Card>
                    
                    {/* TVSh Dovuta */}
                    <Card className={`border-l-4 ${fiscalData.riepilogo?.tvsh_dovuta >= 0 ? 'border-l-red-500' : 'border-l-blue-500'}`}>
                      <CardContent className="p-4">
                        <p className="text-xs text-slate-500 uppercase mb-2">TVSh da Versare</p>
                        <p className={`text-2xl font-bold ${fiscalData.riepilogo?.tvsh_dovuta >= 0 ? 'text-red-600' : 'text-blue-600'}`}>
                          €{fiscalData.riepilogo?.tvsh_dovuta?.toLocaleString('it-IT')}
                        </p>
                        {fiscalData.riepilogo?.tvsh_dovuta < 0 && (
                          <p className="text-sm text-blue-600 mt-2">
                            Credito TVSh da riportare
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                  
                  {/* Detail Tables */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Vendite Detail */}
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm uppercase text-green-600">Dettaglio Vendite</CardTitle>
                      </CardHeader>
                      <CardContent className="max-h-64 overflow-y-auto">
                        {fiscalData.fatture_vendita?.length === 0 ? (
                          <p className="text-center text-slate-500 py-4">Nessuna fattura</p>
                        ) : (
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="border-b">
                                <th className="text-left p-1">Nr.</th>
                                <th className="text-left p-1">Cliente</th>
                                <th className="text-right p-1">Totale</th>
                              </tr>
                            </thead>
                            <tbody>
                              {fiscalData.fatture_vendita?.map((f, i) => (
                                <tr key={i} className="border-b border-slate-100">
                                  <td className="p-1">{f.numero}</td>
                                  <td className="p-1">{f.cliente?.substring(0, 20)}</td>
                                  <td className="p-1 text-right">€{f.totale?.toLocaleString('it-IT')}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </CardContent>
                    </Card>
                    
                    {/* Acquisti Detail */}
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm uppercase text-orange-600">Dettaglio Acquisti</CardTitle>
                      </CardHeader>
                      <CardContent className="max-h-64 overflow-y-auto">
                        {fiscalData.fatture_acquisto?.length === 0 ? (
                          <p className="text-center text-slate-500 py-4">Nessuna fattura</p>
                        ) : (
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="border-b">
                                <th className="text-left p-1">Nr.</th>
                                <th className="text-left p-1">Fornitore</th>
                                <th className="text-right p-1">Totale</th>
                              </tr>
                            </thead>
                            <tbody>
                              {fiscalData.fatture_acquisto?.map((f, i) => (
                                <tr key={i} className="border-b border-slate-100">
                                  <td className="p-1">{f.numero}</td>
                                  <td className="p-1">{f.fornitore?.substring(0, 20)}</td>
                                  <td className="p-1 text-right">€{f.totale?.toLocaleString('it-IT')}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                  
                  {/* Download Button */}
                  <div className="flex justify-center">
                    <Button onClick={downloadFiscalExcel} className="bg-green-600 hover:bg-green-700">
                      <Download className="w-4 h-4 mr-2" />
                      Scarica Excel per Dichiarazione TVSh
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="text-center py-8 text-slate-500">
                  <FileSpreadsheet className="w-12 h-12 mx-auto mb-4 opacity-30" />
                  <p>Seleziona mese e anno, poi clicca "Carica"</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ReportPage;
