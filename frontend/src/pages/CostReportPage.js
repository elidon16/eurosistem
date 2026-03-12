import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { Progress } from '../components/ui/progress';
import { 
  TrendingUp, TrendingDown, Euro, Building2, Package, Users,
  FileText, Calendar, Download, ArrowUpRight, ArrowDownRight
} from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const CostReportPage = () => {
  const { t } = useLanguage();
  const { canViewFinances } = useAuth();
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedCantiere, setSelectedCantiere] = useState('all');
  const [cantieri, setCantieri] = useState([]);

  useEffect(() => {
    fetchCantieri();
  }, []);

  useEffect(() => {
    fetchReport();
  }, [selectedMonth, selectedYear, selectedCantiere]);

  const fetchCantieri = async () => {
    try {
      const res = await axios.get(`${API}/cantieri`);
      setCantieri(res.data);
    } catch (err) {
      console.error('Error:', err);
    }
  };

  const fetchReport = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        month: selectedMonth,
        year: selectedYear
      });
      if (selectedCantiere !== 'all') {
        params.append('cantiere_id', selectedCantiere);
      }
      const res = await axios.get(`${API}/reports/costs?${params}`);
      setReportData(res.data);
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (value) => {
    return new Intl.NumberFormat('sq-AL', { style: 'currency', currency: 'EUR' }).format(value || 0);
  };

  const months = [
    'Janar', 'Shkurt', 'Mars', 'Prill', 'Maj', 'Qershor',
    'Korrik', 'Gusht', 'Shtator', 'Tetor', 'Nëntor', 'Dhjetor'
  ];

  if (!canViewFinances) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-slate-500">Nuk jeni i autorizuar</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }

  const netProfit = (reportData?.total_revenue || 0) - (reportData?.total_costs || 0);
  const isProfit = netProfit >= 0;

  return (
    <div className="space-y-6" data-testid="cost-report-page">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">
            {t('cost_report')}
          </h1>
          <p className="font-manrope text-slate-500">{t('monthly_report')}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-4">
        <Select value={selectedMonth.toString()} onValueChange={(v) => setSelectedMonth(parseInt(v))}>
          <SelectTrigger className="w-40">
            <Calendar className="w-4 h-4 mr-2" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {months.map((month, idx) => (
              <SelectItem key={idx} value={(idx + 1).toString()}>{month}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={selectedYear.toString()} onValueChange={(v) => setSelectedYear(parseInt(v))}>
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[2024, 2025, 2026].map(year => (
              <SelectItem key={year} value={year.toString()}>{year}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={selectedCantiere} onValueChange={setSelectedCantiere}>
          <SelectTrigger className="w-48">
            <Building2 className="w-4 h-4 mr-2" />
            <SelectValue placeholder={t('all_statuses')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('all_statuses')} {t('cantieri')}</SelectItem>
            {cantieri.map((c) => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-500 uppercase tracking-tight">{t('total_revenue')}</p>
                <p className="font-mono text-2xl font-bold text-emerald-500">
                  {formatCurrency(reportData?.total_revenue)}
                </p>
              </div>
              <ArrowUpRight className="w-10 h-10 text-emerald-500/20" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-500 uppercase tracking-tight">{t('total_costs')}</p>
                <p className="font-mono text-2xl font-bold text-red-500">
                  {formatCurrency(reportData?.total_costs)}
                </p>
              </div>
              <ArrowDownRight className="w-10 h-10 text-red-500/20" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-500 uppercase tracking-tight">{t('net_profit')}</p>
                <p className={`font-mono text-2xl font-bold ${isProfit ? 'text-emerald-500' : 'text-red-500'}`}>
                  {formatCurrency(netProfit)}
                </p>
              </div>
              {isProfit ? (
                <TrendingUp className="w-10 h-10 text-emerald-500/20" />
              ) : (
                <TrendingDown className="w-10 h-10 text-red-500/20" />
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-500 uppercase tracking-tight">{isProfit ? t('surplus') : t('deficit')}</p>
                <p className={`font-mono text-2xl font-bold ${isProfit ? 'text-brand-blue' : 'text-amber-500'}`}>
                  {((Math.abs(netProfit) / (reportData?.total_revenue || 1)) * 100).toFixed(1)}%
                </p>
              </div>
              <Euro className="w-10 h-10 text-brand-blue/20" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Cost Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Costs by Type */}
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardHeader>
            <CardTitle className="font-barlow text-lg uppercase tracking-tight">
              {t('cost_report')} - Detaje
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Package className="w-5 h-5 text-blue-500" />
                  <span>{t('material_costs')}</span>
                </div>
                <span className="font-mono font-bold">{formatCurrency(reportData?.material_costs)}</span>
              </div>
              <Progress value={(reportData?.material_costs / (reportData?.total_costs || 1)) * 100} className="h-2" />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="w-5 h-5 text-green-500" />
                  <span>{t('employee_costs')}</span>
                </div>
                <span className="font-mono font-bold">{formatCurrency(reportData?.employee_costs)}</span>
              </div>
              <Progress value={(reportData?.employee_costs / (reportData?.total_costs || 1)) * 100} className="h-2" />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-purple-500" />
                  <span>{t('fixed_costs')}</span>
                </div>
                <span className="font-mono font-bold">{formatCurrency(reportData?.fixed_costs)}</span>
              </div>
              <Progress value={(reportData?.fixed_costs / (reportData?.total_costs || 1)) * 100} className="h-2" />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-amber-500" />
                  <span>Pagat Administrative</span>
                </div>
                <span className="font-mono font-bold">{formatCurrency(reportData?.operative_costs)}</span>
              </div>
              <Progress value={(reportData?.operative_costs / (reportData?.total_costs || 1)) * 100} className="h-2" />
            </div>
          </CardContent>
        </Card>

        {/* Cantieri Performance */}
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardHeader>
            <CardTitle className="font-barlow text-lg uppercase tracking-tight">
              {t('cantieri')} - {t('actual_vs_estimated')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {reportData?.cantieri_performance?.map((cantiere) => {
                const variance = cantiere.actual_cost - cantiere.estimated_cost;
                const isOverBudget = variance > 0;
                return (
                  <div key={cantiere.id} className="p-3 bg-slate-50 dark:bg-slate-800 rounded-sm">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-manrope font-medium">{cantiere.name}</span>
                      <Badge className={isOverBudget ? 'bg-red-500' : 'bg-emerald-500'}>
                        {isOverBudget ? t('deficit') : t('surplus')}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-sm">
                      <div>
                        <p className="text-slate-400">{t('preventivo')}</p>
                        <p className="font-mono">{formatCurrency(cantiere.estimated_cost)}</p>
                      </div>
                      <div>
                        <p className="text-slate-400">Aktuale</p>
                        <p className="font-mono">{formatCurrency(cantiere.actual_cost)}</p>
                      </div>
                      <div>
                        <p className="text-slate-400">Diff.</p>
                        <p className={`font-mono ${isOverBudget ? 'text-red-500' : 'text-emerald-500'}`}>
                          {isOverBudget ? '+' : ''}{formatCurrency(variance)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
              {(!reportData?.cantieri_performance || reportData?.cantieri_performance.length === 0) && (
                <p className="text-center text-slate-500 py-4">Asnjë e dhënë e disponueshme</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Invoice Summary */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
        <CardHeader>
          <CardTitle className="font-barlow text-lg uppercase tracking-tight">
            {t('invoices')} - Përmbledhje Mujore
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center p-4 bg-slate-50 dark:bg-slate-800 rounded-sm">
              <p className="text-3xl font-bold text-brand-blue">{reportData?.invoices_count?.draft || 0}</p>
              <p className="text-sm text-slate-500">{t('draft')}</p>
            </div>
            <div className="text-center p-4 bg-slate-50 dark:bg-slate-800 rounded-sm">
              <p className="text-3xl font-bold text-amber-500">{reportData?.invoices_count?.sent || 0}</p>
              <p className="text-sm text-slate-500">{t('sent')}</p>
            </div>
            <div className="text-center p-4 bg-slate-50 dark:bg-slate-800 rounded-sm">
              <p className="text-3xl font-bold text-emerald-500">{reportData?.invoices_count?.paid || 0}</p>
              <p className="text-sm text-slate-500">{t('paid')}</p>
            </div>
            <div className="text-center p-4 bg-slate-50 dark:bg-slate-800 rounded-sm">
              <p className="text-3xl font-bold text-purple-500">{reportData?.invoices_count?.klering || 0}</p>
              <p className="text-sm text-slate-500">{t('klering')}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default CostReportPage;
