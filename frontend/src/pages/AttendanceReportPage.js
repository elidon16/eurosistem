import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { 
  Users, Clock, Calendar, Building2, Euro, Download,
  ChevronDown, ChevronUp, FileText, TrendingUp
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const AttendanceReportPage = () => {
  const { t } = useLanguage();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [expandedEmployee, setExpandedEmployee] = useState(null);
  const [showDetailDialog, setShowDetailDialog] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState(null);

  useEffect(() => {
    fetchReport();
  }, [selectedMonth, selectedYear]);

  const fetchReport = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/reports/attendance?month=${selectedMonth}&year=${selectedYear}`);
      setReport(res.data);
    } catch (err) {
      console.error('Error:', err);
      toast.error(t('error'));
    } finally {
      setLoading(false);
    }
  };

  const exportPDF = async (employeeId, employeeName) => {
    try {
      const response = await axios.get(
        `${API}/reports/attendance/${employeeId}/export/pdf?month=${selectedMonth}&year=${selectedYear}`,
        { responseType: 'blob' }
      );
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `ReportPresenze_${employeeName.replace(' ', '_')}_${selectedMonth}_${selectedYear}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success('PDF scaricato');
    } catch (err) {
      toast.error(t('error_export_pdf') || 'Gabim në eksportimin PDF');
    }
  };

  const openDetail = (employee) => {
    setSelectedEmployee(employee);
    setShowDetailDialog(true);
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

  const months = [
    { value: 1, label: 'Janar' }, { value: 2, label: 'Shkurt' },
    { value: 3, label: 'Mars' }, { value: 4, label: 'Prill' },
    { value: 5, label: 'Maj' }, { value: 6, label: 'Qershor' },
    { value: 7, label: 'Korrik' }, { value: 8, label: 'Gusht' },
    { value: 9, label: 'Shtator' }, { value: 10, label: 'Tetor' },
    { value: 11, label: 'Nëntor' }, { value: 12, label: 'Dhjetor' }
  ];

  return (
    <div className="space-y-6" data-testid="attendance-report-page">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">
            {t('attendance_report')}
          </h1>
          <p className="font-manrope text-slate-500">{t('monthly_attendance_overview')}</p>
        </div>
        
        <div className="flex items-center gap-3">
          <Select value={selectedMonth.toString()} onValueChange={(v) => setSelectedMonth(parseInt(v))}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {months.map((m) => (
                <SelectItem key={m.value} value={m.value.toString()}>{m.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          
          <Select value={selectedYear.toString()} onValueChange={(v) => setSelectedYear(parseInt(v))}>
            <SelectTrigger className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[2024, 2025, 2026, 2027].map((y) => (
                <SelectItem key={y} value={y.toString()}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Summary Cards */}
      {report && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className="bg-white dark:bg-slate-900 border rounded-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 uppercase">{t('employees')}</p>
                  <p className="font-mono text-2xl font-bold text-brand-blue">{report.total_employees}</p>
                </div>
                <Users className="w-8 h-8 text-brand-blue/20" />
              </div>
            </CardContent>
          </Card>
          
          <Card className="bg-white dark:bg-slate-900 border rounded-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 uppercase">{t('total_hours')}</p>
                  <p className="font-mono text-2xl font-bold text-slate-800 dark:text-white">
                    {report.total_hours_all?.toFixed(1)}h
                  </p>
                </div>
                <Clock className="w-8 h-8 text-slate-300" />
              </div>
            </CardContent>
          </Card>
          
          <Card className="bg-white dark:bg-slate-900 border rounded-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 uppercase">{t('avg_hours_per_employee')}</p>
                  <p className="font-mono text-2xl font-bold text-slate-800 dark:text-white">
                    {report.total_employees > 0 
                      ? (report.total_hours_all / report.total_employees).toFixed(1) 
                      : 0}h
                  </p>
                </div>
                <TrendingUp className="w-8 h-8 text-slate-300" />
              </div>
            </CardContent>
          </Card>
          
          <Card className="bg-white dark:bg-slate-900 border rounded-sm">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 uppercase">{t('total_salary')}</p>
                  <p className="font-mono text-2xl font-bold text-brand-orange">
                    €{report.total_salary_all?.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <Euro className="w-8 h-8 text-brand-orange/20" />
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Employee List */}
      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
        </div>
      ) : report && report.employees?.length > 0 ? (
        <div className="space-y-3">
          {report.employees.map((emp) => (
            <Card key={emp.employee_id} className="bg-white dark:bg-slate-900 border rounded-sm overflow-hidden">
              <CardContent className="p-0">
                <div 
                  className="p-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  onClick={() => setExpandedEmployee(expandedEmployee === emp.employee_id ? null : emp.employee_id)}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center">
                        <Users className="w-6 h-6 text-slate-500" />
                      </div>
                      <div>
                        <h3 className="font-manrope font-medium text-slate-800 dark:text-white">
                          {emp.employee_name}
                        </h3>
                        <Badge className={`${getRoleBadgeColor(emp.role)} text-white text-xs`}>
                          {t(emp.role)}
                        </Badge>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-6">
                      <div className="text-center">
                        <p className="text-xs text-slate-500">{t('days')}</p>
                        <p className="font-mono font-bold text-lg">{emp.work_days}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-slate-500">{t('hours')}</p>
                        <p className="font-mono font-bold text-lg">{emp.total_hours?.toFixed(1)}h</p>
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-slate-500">{t('gross_salary')}</p>
                        <p className="font-mono font-bold text-lg text-brand-orange">
                          €{emp.gross_salary?.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); exportPDF(emp.employee_id, emp.employee_name); }}>
                          <Download className="w-4 h-4" />
                        </Button>
                        {expandedEmployee === emp.employee_id ? (
                          <ChevronUp className="w-5 h-5 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-5 h-5 text-slate-400" />
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                
                {/* Expanded Details */}
                {expandedEmployee === emp.employee_id && (
                  <div className="px-4 pb-4 border-t bg-slate-50 dark:bg-slate-800/30">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
                      {/* Salary Info */}
                      <div className="p-3 bg-white dark:bg-slate-800 rounded-sm">
                        <h4 className="font-semibold text-sm text-slate-600 dark:text-slate-400 mb-2">
                          {t('salary_info')}
                        </h4>
                        <div className="space-y-1 text-sm">
                          <div className="flex justify-between">
                            <span className="text-slate-500">{t('salary_type')}:</span>
                            <span className="font-medium">
                              {emp.salary_type === 'hourly' ? t('hourly_rate') : emp.salary_type === 'monthly' ? t('monthly_salary') : t('not_configured')}
                            </span>
                          </div>
                          {emp.salary_type === 'hourly' && (
                            <div className="flex justify-between">
                              <span className="text-slate-500">{t('hourly_rate')}:</span>
                              <span className="font-mono">€{emp.hourly_rate?.toFixed(2)}/h</span>
                            </div>
                          )}
                          {emp.salary_type === 'monthly' && (
                            <div className="flex justify-between">
                              <span className="text-slate-500">{t('monthly_salary')}:</span>
                              <span className="font-mono">€{emp.monthly_salary?.toLocaleString('it-IT')}</span>
                            </div>
                          )}
                        </div>
                      </div>
                      
                      {/* Cantiere Breakdown */}
                      <div className="p-3 bg-white dark:bg-slate-800 rounded-sm">
                        <h4 className="font-semibold text-sm text-slate-600 dark:text-slate-400 mb-2">
                          {t('hours_per_site')}
                        </h4>
                        {Object.keys(emp.cantiere_breakdown || {}).length > 0 ? (
                          <div className="space-y-1">
                            {Object.entries(emp.cantiere_breakdown).map(([cantiere, data]) => (
                              <div key={cantiere} className="flex items-center justify-between text-sm">
                                <div className="flex items-center gap-2">
                                  <Building2 className="w-4 h-4 text-brand-blue" />
                                  <span className="truncate max-w-[150px]">{cantiere}</span>
                                </div>
                                <span className="font-mono">{data.hours?.toFixed(1)}h ({data.days}gg)</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm text-slate-400">{t('no_data')}</p>
                        )}
                      </div>
                    </div>
                    
                    {/* Daily Records Preview */}
                    {emp.daily_records?.length > 0 && (
                      <div className="mt-4">
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="font-semibold text-sm text-slate-600 dark:text-slate-400">
                            {t('daily_detail')} ({emp.daily_records.length} {t('days').toLowerCase()})
                          </h4>
                          <Button size="sm" variant="ghost" onClick={() => openDetail(emp)}>
                            {t('view_all')}
                          </Button>
                        </div>
                        <div className="grid grid-cols-7 gap-1">
                          {emp.daily_records.slice(0, 14).map((record, idx) => (
                            <div 
                              key={idx} 
                              className="p-2 bg-white dark:bg-slate-800 rounded text-center text-xs"
                              title={`${record.cantiere}: ${record.hours}h`}
                            >
                              <p className="text-slate-400">{record.date.split('-')[2]}</p>
                              <p className="font-mono font-bold">{record.hours}h</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="bg-white dark:bg-slate-900 border rounded-sm">
          <CardContent className="p-12 text-center">
            <Calendar className="w-16 h-16 mx-auto text-slate-300 mb-4" />
            <p className="text-slate-500">{t('no_attendance_data')}</p>
          </CardContent>
        </Card>
      )}

      {/* Detail Dialog */}
      <Dialog open={showDetailDialog} onOpenChange={setShowDetailDialog}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-barlow uppercase flex items-center gap-2">
              <FileText className="w-5 h-5 text-brand-blue" />
              {t('daily_detail')} - {selectedEmployee?.employee_name}
            </DialogTitle>
          </DialogHeader>
          {selectedEmployee && (
            <div className="space-y-4 pt-4">
              <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-sm">
                <div>
                  <p className="text-sm text-slate-500">{t('total_hours')}</p>
                  <p className="font-mono text-xl font-bold">{selectedEmployee.total_hours?.toFixed(1)}h</p>
                </div>
                <div>
                  <p className="text-sm text-slate-500">{t('work_days')}</p>
                  <p className="font-mono text-xl font-bold">{selectedEmployee.work_days}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-500">{t('gross_salary')}</p>
                  <p className="font-mono text-xl font-bold text-brand-orange">
                    €{selectedEmployee.gross_salary?.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                  </p>
                </div>
              </div>
              
              <div className="border rounded-sm overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-slate-100 dark:bg-slate-800">
                    <tr>
                      <th className="px-4 py-2 text-left">{t('date')}</th>
                      <th className="px-4 py-2 text-left">{t('cantieri')}</th>
                      <th className="px-4 py-2 text-right">{t('hours')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedEmployee.daily_records?.map((record, idx) => (
                      <tr key={idx} className="border-t">
                        <td className="px-4 py-2 font-mono">{record.date}</td>
                        <td className="px-4 py-2">{record.cantiere}</td>
                        <td className="px-4 py-2 text-right font-mono font-bold">{record.hours}h</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AttendanceReportPage;
