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
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { 
  Users, Euro, Clock, Calendar, FileText, Download,
  Plus, Edit, Trash2, Check, RefreshCw, Wallet
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const PayrollPage = () => {
  const { t } = useLanguage();
  const { canEditFinances } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [salaryConfigs, setSalaryConfigs] = useState([]);
  const [payslips, setPayslips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showConfigDialog, setShowConfigDialog] = useState(false);
  const [showPaymentDialog, setShowPaymentDialog] = useState(false);
  const [selectedPayslip, setSelectedPayslip] = useState(null);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  
  // Lista banche
  const BANCHE = [
    "OTP Bank",
    "Raiffeisen Bank",
    "BKT",
    "Union Bank",
    "Credins Bank",
    "Intesa San Paolo"
  ];
  
  // Payment form
  const [paymentForm, setPaymentForm] = useState({
    importo_banca: '',
    banca_nome: '',
    importo_contanti: '',
    valuta: 'EUR',
    data_pagamento: new Date().toISOString().split('T')[0],
    notes: ''
  });
  
  const [configForm, setConfigForm] = useState({
    user_id: '',
    salary_type: 'hourly',
    currency: 'EUR',
    hourly_rate: '',
    monthly_salary: '',
    tax_percentage: '30'
  });

  const [exchangeRate, setExchangeRate] = useState(100);

  useEffect(() => {
    fetchData();
    fetchExchangeRate();
  }, []);

  useEffect(() => {
    fetchPayslips();
  }, [selectedMonth, selectedYear]);

  const fetchExchangeRate = async () => {
    try {
      const res = await axios.get(`${API}/exchange-rate/current`);
      if (res.data?.rate) {
        setExchangeRate(res.data.rate);
      }
    } catch (err) {
      console.log('Using default exchange rate');
    }
  };

  const fetchData = async () => {
    try {
      const [usersRes, salariesRes] = await Promise.all([
        axios.get(`${API}/users`),
        axios.get(`${API}/employee-salaries`)
      ]);
      setEmployees(usersRes.data.filter(u => u.role !== 'dirigente'));
      setSalaryConfigs(salariesRes.data);
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchPayslips = async () => {
    try {
      const res = await axios.get(`${API}/payslips?month=${selectedMonth}&year=${selectedYear}`);
      setPayslips(res.data);
    } catch (err) {
      console.error('Error:', err);
    }
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API}/employee-salaries`, {
        user_id: configForm.user_id,
        salary_type: configForm.salary_type,
        currency: configForm.currency,
        hourly_rate: configForm.salary_type === 'hourly' ? parseFloat(configForm.hourly_rate) : null,
        monthly_salary: configForm.salary_type === 'monthly' ? parseFloat(configForm.monthly_salary) : null,
        tax_percentage: parseFloat(configForm.tax_percentage)
      });
      toast.success(t('saved_successfully'));
      setShowConfigDialog(false);
      resetConfigForm();
      fetchData();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const resetConfigForm = () => {
    setConfigForm({
      user_id: '',
      salary_type: 'hourly',
      currency: 'EUR',
      hourly_rate: '',
      monthly_salary: '',
      tax_percentage: '30'
    });
    setSelectedEmployee(null);
  };

  const openEditConfig = (config) => {
    setSelectedEmployee(config);
    setConfigForm({
      user_id: config.user_id,
      salary_type: config.salary_type,
      currency: config.currency,
      hourly_rate: config.hourly_rate?.toString(),
      monthly_salary: config.monthly_salary?.toString(),
      tax_percentage: config.tax_percentage?.toString()
    });
    setShowConfigDialog(true);
  };

  const deleteConfig = async (userId) => {
    if (!window.confirm(t('delete_confirm'))) return;
    try {
      await axios.delete(`${API}/employee-salaries/${userId}`);
      toast.success(t('deleted'));
      fetchData();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const generatePayslips = async () => {
    try {
      const res = await axios.post(`${API}/payslips/generate`, {
        month: selectedMonth,
        year: selectedYear
      });
      toast.success(`${res.data.generated} ${t('payslips_generated')}`);
      fetchPayslips();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const updatePayslipStatus = async (payslipId, status) => {
    if (status === 'paid') {
      // Open payment dialog instead of direct status change
      const payslip = payslips.find(p => p.id === payslipId);
      openPaymentDialog(payslip);
      return;
    }
    
    try {
      await axios.put(`${API}/payslips/${payslipId}/status?status=${status}`);
      toast.success(t('saved_successfully'));
      fetchPayslips();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const openPaymentDialog = (payslip) => {
    setSelectedPayslip(payslip);
    const netSalary = payslip.net_salary || 0;
    setPaymentForm({
      importo_banca: netSalary.toString(),
      banca_nome: '',
      importo_contanti: '0',
      valuta: payslip.currency,
      data_pagamento: new Date().toISOString().split('T')[0],
      notes: ''
    });
    setShowPaymentDialog(true);
  };

  const handleRegisterPayment = async (e) => {
    e.preventDefault();
    if (!selectedPayslip) return;
    
    const importoBanca = parseFloat(paymentForm.importo_banca) || 0;
    const importoContanti = parseFloat(paymentForm.importo_contanti) || 0;
    
    if (importoBanca > 0 && !paymentForm.banca_nome) {
      toast.error('Zgjidh një bankë për pagesën bankare');
      return;
    }
    
    if (importoBanca === 0 && importoContanti === 0) {
      toast.error('Vendos të paktën një shumë');
      return;
    }
    
    try {
      await axios.post(`${API}/payslips/${selectedPayslip.id}/registra-pagamento`, {
        importo_banca: importoBanca,
        banca_nome: importoBanca > 0 ? paymentForm.banca_nome : null,
        importo_contanti: importoContanti,
        valuta: paymentForm.valuta,
        data_pagamento: paymentForm.data_pagamento,
        notes: paymentForm.notes
      });
      
      toast.success('Stipendio pagato e registrato in Cassa');
      setShowPaymentDialog(false);
      fetchPayslips();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const exportPayslipPDF = async (payslipId) => {
    try {
      const response = await axios.get(`${API}/payslips/${payslipId}/export/pdf`, {
        responseType: 'blob'
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `BustaPaga_${payslipId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success('PDF u shkarkua');
    } catch (err) {
      toast.error('Gabim në eksportimin PDF');
    }
  };

  const getEmployeeSalaryConfig = (userId) => {
    return salaryConfigs.find(c => c.user_id === userId);
  };

  const getRoleBadgeColor = (role) => {
    switch (role) {
      case 'supervisor': return 'bg-purple-500';
      case 'finanze': return 'bg-green-500';
      case 'capo_cantiere': return 'bg-blue-500';
      case 'operaio': return 'bg-orange-500';
      default: return 'bg-slate-500';
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'draft': return <Badge variant="secondary">{t('draft')}</Badge>;
      case 'approved': return <Badge className="bg-blue-500">{t('approved')}</Badge>;
      case 'paid': return <Badge className="bg-emerald-500">{t('paid')}</Badge>;
      default: return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const months = [
    { value: 1, label: 'Janar' }, { value: 2, label: 'Shkurt' },
    { value: 3, label: 'Mars' }, { value: 4, label: 'Prill' },
    { value: 5, label: 'Maj' }, { value: 6, label: 'Qershor' },
    { value: 7, label: 'Korrik' }, { value: 8, label: 'Gusht' },
    { value: 9, label: 'Shtator' }, { value: 10, label: 'Tetor' },
    { value: 11, label: 'Nëntor' }, { value: 12, label: 'Dhjetor' }
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="payroll-page">
      <div>
        <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">
          {t('payroll')}
        </h1>
        <p className="font-manrope text-slate-500">{t('employee_salary_management')}</p>
      </div>

      <Tabs defaultValue="config" className="w-full">
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="config"><Users className="w-4 h-4 mr-2" />{t('salary_config')}</TabsTrigger>
          <TabsTrigger value="payslips"><Wallet className="w-4 h-4 mr-2" />{t('payslips')}</TabsTrigger>
        </TabsList>

        <TabsContent value="config" className="space-y-4 mt-6">
          <div className="flex justify-end">
            <Dialog open={showConfigDialog} onOpenChange={(open) => { setShowConfigDialog(open); if (!open) resetConfigForm(); }}>
              <DialogTrigger asChild>
                <Button className="bg-brand-blue hover:bg-brand-blue/90"><Plus className="w-4 h-4 mr-2" />{t('configure_salary')}</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>{selectedEmployee ? t('edit') : t('configure_salary')}</DialogTitle></DialogHeader>
                <form onSubmit={handleSaveConfig} className="space-y-4 pt-4">
                  <div>
                    <Label>{t('employee')} *</Label>
                    <Select value={configForm.user_id} onValueChange={(v) => setConfigForm({...configForm, user_id: v})} disabled={!!selectedEmployee}>
                      <SelectTrigger><SelectValue placeholder={t('select_employee')} /></SelectTrigger>
                      <SelectContent>
                        {employees.map((emp) => (<SelectItem key={emp.id} value={emp.id}>{emp.full_name} ({t(emp.role)})</SelectItem>))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>{t('salary_type')} *</Label>
                    <Select value={configForm.salary_type} onValueChange={(v) => setConfigForm({...configForm, salary_type: v})}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="hourly"><Clock className="w-4 h-4 inline mr-2" />{t('hourly_rate')}</SelectItem>
                        <SelectItem value="monthly"><Calendar className="w-4 h-4 inline mr-2" />{t('monthly_salary')}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>{t('currency')} *</Label>
                    <Select value={configForm.currency} onValueChange={(v) => setConfigForm({...configForm, currency: v})}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="EUR"><Euro className="w-4 h-4 inline mr-2" />EUR (€)</SelectItem>
                        <SelectItem value="ALL">ALL (Lek)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {configForm.salary_type === 'hourly' ? (
                    <div><Label>{t('hourly_rate')} ({configForm.currency === 'EUR' ? '€' : 'L'}) *</Label><Input type="number" step="0.01" value={configForm.hourly_rate} onChange={(e) => setConfigForm({...configForm, hourly_rate: e.target.value})} required /></div>
                  ) : (
                    <div><Label>{t('monthly_salary')} ({configForm.currency === 'EUR' ? '€' : 'L'}) *</Label><Input type="number" step="0.01" value={configForm.monthly_salary} onChange={(e) => setConfigForm({...configForm, monthly_salary: e.target.value})} required /></div>
                  )}
                  <div><Label>{t('tax_percentage')} (%)</Label><Input type="number" step="0.1" value={configForm.tax_percentage} onChange={(e) => setConfigForm({...configForm, tax_percentage: e.target.value})} /></div>
                  <div className="flex justify-end gap-3 pt-4">
                    <Button type="button" variant="outline" onClick={() => setShowConfigDialog(false)}>{t('cancel')}</Button>
                    <Button type="submit" className="bg-brand-blue hover:bg-brand-blue/90">{t('save')}</Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          <div className="space-y-3">
            {employees.map((emp) => {
              const config = getEmployeeSalaryConfig(emp.id);
              return (
                <Card key={emp.id} className="bg-white dark:bg-slate-900 border rounded-sm">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center"><Users className="w-5 h-5 text-slate-500" /></div>
                        <div>
                          <h3 className="font-medium">{emp.full_name}</h3>
                          <Badge className={`${getRoleBadgeColor(emp.role)} text-white text-xs`}>{t(emp.role)}</Badge>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        {config ? (
                          <>
                            <div className="text-right">
                              <p className="text-sm text-slate-500">{config.salary_type === 'hourly' ? t('hourly_rate') : t('monthly_salary')}</p>
                              <p className="font-mono text-lg font-bold text-brand-blue">{config.currency === 'EUR' ? '€' : 'L'}{config.salary_type === 'hourly' ? `${config.hourly_rate}/h` : config.monthly_salary?.toLocaleString('sq-AL')}</p>
                            </div>
                            <div className="flex gap-1">
                              <Button size="sm" variant="ghost" onClick={() => openEditConfig(config)}><Edit className="w-4 h-4" /></Button>
                              <Button size="sm" variant="ghost" className="text-red-500" onClick={() => deleteConfig(emp.id)}><Trash2 className="w-4 h-4" /></Button>
                            </div>
                          </>
                        ) : (<Badge variant="outline" className="text-slate-400">{t('not_configured')}</Badge>)}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="payslips" className="space-y-4 mt-6">
          <div className="flex flex-wrap items-center gap-4">
            <Select value={selectedMonth.toString()} onValueChange={(v) => setSelectedMonth(parseInt(v))}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>{months.map((m) => (<SelectItem key={m.value} value={m.value.toString()}>{m.label}</SelectItem>))}</SelectContent>
            </Select>
            <Select value={selectedYear.toString()} onValueChange={(v) => setSelectedYear(parseInt(v))}>
              <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
              <SelectContent>{[2024, 2025, 2026, 2027].map((y) => (<SelectItem key={y} value={y.toString()}>{y}</SelectItem>))}</SelectContent>
            </Select>
            <Button onClick={generatePayslips} className="bg-brand-orange hover:bg-brand-orange/90"><RefreshCw className="w-4 h-4 mr-2" />{t('generate_payslips')}</Button>
          </div>

          <div className="space-y-3">
            {payslips.length > 0 ? payslips.map((payslip) => (
              <Card key={payslip.id} className="bg-white dark:bg-slate-900 border rounded-sm">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-brand-orange/10 rounded-sm flex items-center justify-center"><FileText className="w-5 h-5 text-brand-orange" /></div>
                      <div>
                        <h3 className="font-medium">{payslip.user_name}</h3>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge variant="secondary">{t(payslip.role)}</Badge>
                          {getStatusBadge(payslip.status)}
                          {payslip.hours_worked && <span className="text-xs text-slate-500">{payslip.hours_worked}h</span>}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-xs text-slate-500">{t('net_salary')}</p>
                        <p className="font-mono text-xl font-bold text-brand-orange">{payslip.currency === 'ALL' ? 'L' : '€'}{payslip.net_salary?.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}</p>
                      </div>
                      <div className="flex gap-1">
                        {payslip.status === 'draft' && <Button size="sm" variant="outline" onClick={() => updatePayslipStatus(payslip.id, 'approved')}><Check className="w-4 h-4" /></Button>}
                        {payslip.status === 'approved' && <Button size="sm" className="bg-emerald-500" onClick={() => updatePayslipStatus(payslip.id, 'paid')}><Euro className="w-4 h-4" /></Button>}
                        <Button size="sm" variant="outline" onClick={() => exportPayslipPDF(payslip.id)}><Download className="w-4 h-4" /></Button>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )) : (
              <Card className="bg-white dark:bg-slate-900 border rounded-sm">
                <CardContent className="p-12 text-center">
                  <Wallet className="w-16 h-16 mx-auto text-slate-300 mb-4" />
                  <p className="text-slate-500">{t('no_payslips')}</p>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Payment Dialog for Payslips */}
      <Dialog open={showPaymentDialog} onOpenChange={setShowPaymentDialog}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-barlow uppercase">Paga Stipendio</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRegisterPayment} className="space-y-4 pt-4">
            {selectedPayslip && (
              <div className="p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg mb-4">
                <p className="font-semibold">{selectedPayslip.user_name}</p>
                <p className="text-sm text-slate-500">{selectedPayslip.month}/{selectedPayslip.year}</p>
                <p className="font-barlow text-xl font-bold text-amber-600">
                  Netto: €{(selectedPayslip.net_salary || 0).toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
                </p>
              </div>
            )}

            <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
              <Label className="text-blue-700 font-semibold">Shuma Transfertë Bankare</Label>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <Input
                  type="number"
                  step="0.01"
                  value={paymentForm.importo_banca}
                  onChange={(e) => setPaymentForm(prev => ({ ...prev, importo_banca: e.target.value }))}
                  placeholder="€ Importo banca"
                />
                <Select 
                  value={paymentForm.banca_nome} 
                  onValueChange={(v) => setPaymentForm(prev => ({ ...prev, banca_nome: v }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Zgjidh bankën..." />
                  </SelectTrigger>
                  <SelectContent>
                    {BANCHE.map(banca => (
                      <SelectItem key={banca} value={banca}>{banca}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="p-3 bg-green-50 dark:bg-green-900/20 rounded-lg">
              <Label className="text-green-700 font-semibold">Shuma Cash</Label>
              <Input
                type="number"
                step="0.01"
                className="mt-2"
                value={paymentForm.importo_contanti}
                onChange={(e) => setPaymentForm(prev => ({ ...prev, importo_contanti: e.target.value }))}
                placeholder="€ Importo contanti"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Valuta</Label>
                <Select 
                  value={paymentForm.valuta} 
                  onValueChange={(v) => setPaymentForm(prev => ({ ...prev, valuta: v }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EUR">EUR (€)</SelectItem>
                    <SelectItem value="LEK">LEK (L)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Data e Pagesës</Label>
                <Input
                  type="date"
                  value={paymentForm.data_pagamento}
                  onChange={(e) => setPaymentForm(prev => ({ ...prev, data_pagamento: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <Label>Shënime</Label>
              <Input
                value={paymentForm.notes}
                onChange={(e) => setPaymentForm(prev => ({ ...prev, notes: e.target.value }))}
                placeholder="Shënime opsionale..."
              />
            </div>

            {/* Summary */}
            <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <div className="flex justify-between items-center">
                <span>Totali për të paguar:</span>
                <span className="font-barlow font-bold text-lg">
                  €{((parseFloat(paymentForm.importo_banca) || 0) + (parseFloat(paymentForm.importo_contanti) || 0)).toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4">
              <Button type="button" variant="outline" onClick={() => setShowPaymentDialog(false)}>
                {t('cancel')}
              </Button>
              <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700">
                <Wallet className="w-4 h-4 mr-2" />
                Paga Stipendio
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PayrollPage;
