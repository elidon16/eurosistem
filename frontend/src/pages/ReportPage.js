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
  Package, TrendingUp, Download, FileText, FileSpreadsheet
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
      toast.error(`Errore nell'esportazione ${format.toUpperCase()}`);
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
    { name: 'Tasse', value: summaryReport.total_labor_tax || 0 },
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
          <p className="font-manrope text-slate-500">Analisi ore e {canViewFinances ? 'costi' : 'attività'}</p>
        </div>
        
        <div className="flex items-center gap-4">
          <div>
            <Label className="text-xs text-slate-500">Mese</Label>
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
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="summary" className="font-barlow uppercase">Riepilogo Generale</TabsTrigger>
          <TabsTrigger value="cantiere" className="font-barlow uppercase">Dettaglio Cantiere</TabsTrigger>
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
                          Ore Totali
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
                              Costo Manodopera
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
                              Tasse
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
                              Totale Costi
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
                          Cantieri Attivi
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
                      {canViewFinances ? 'Costi per Cantiere' : 'Ore per Cantiere'}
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
                            formatter={(value, name) => [canViewFinances ? formatCurrency(value) : `${value}h`, name === 'costo' ? 'Costo' : 'Ore']}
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
                  <CardTitle className="font-barlow text-lg uppercase tracking-tight">Dettaglio per Cantiere</CardTitle>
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
                              <th className="text-right py-3 px-4 font-barlow uppercase text-xs text-slate-500">Tasse</th>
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
                  <Label>Seleziona Cantiere</Label>
                  <Select value={selectedCantiere} onValueChange={setSelectedCantiere}>
                    <SelectTrigger data-testid="report-cantiere-select">
                      <SelectValue placeholder="Seleziona un cantiere" />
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
                    <p className="font-manrope text-xs text-slate-500 uppercase mb-2">Ore Lavorate</p>
                    <p className="font-mono text-3xl font-bold">{(cantiereReport.total_hours || 0).toFixed(1)}h</p>
                    <p className="text-sm text-slate-500 mt-1">{cantiereReport.presenze_count} presenze</p>
                  </CardContent>
                </Card>
                {canViewFinances && (
                  <>
                    <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
                      <CardContent className="p-6">
                        <p className="font-manrope text-xs text-slate-500 uppercase mb-2">Costo Manodopera</p>
                        <p className="font-mono text-3xl font-bold">{formatCurrency(cantiereReport.labor_cost)}</p>
                        <p className="text-sm text-slate-500 mt-1">+ {formatCurrency(cantiereReport.labor_tax)} tasse</p>
                      </CardContent>
                    </Card>
                    <Card className="bg-brand-blue/10 border-2 border-brand-blue/30 rounded-sm">
                      <CardContent className="p-6">
                        <p className="font-manrope text-xs text-brand-blue uppercase mb-2">Costo Totale</p>
                        <p className="font-mono text-3xl font-bold text-brand-blue">{formatCurrency(cantiereReport.total_cost)}</p>
                      </CardContent>
                    </Card>
                  </>
                )}
              </div>

              <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
                <CardHeader>
                  <CardTitle className="font-barlow text-lg uppercase">Informazioni Cantiere</CardTitle>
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
                <p className="text-slate-500">Seleziona un cantiere per vedere il report dettagliato</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ReportPage;
