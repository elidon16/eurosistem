import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Plus, Edit, Trash2, FileText, TrendingUp, TrendingDown, Calendar, Filter, Download, BarChart3, PieChart } from 'lucide-react';
import { toast } from 'sonner';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LineChart, Line } from 'recharts';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const API = process.env.REACT_APP_BACKEND_URL + '/api';

const CATEGORIE = [
  { value: 'Qira', label: 'Qira', color: '#3b82f6' },
  { value: 'Sigurime', label: 'Sigurime', color: '#10b981' },
  { value: 'Tatime', label: 'Tatime', color: '#f59e0b' },
  { value: 'Tjera', label: 'Tjera', color: '#8b5cf6' }
];

const MESI = [
  { value: 1, label: 'Janar' }, { value: 2, label: 'Shkurt' }, { value: 3, label: 'Mars' },
  { value: 4, label: 'Prill' }, { value: 5, label: 'Maj' }, { value: 6, label: 'Qershor' },
  { value: 7, label: 'Korrik' }, { value: 8, label: 'Gusht' }, { value: 9, label: 'Shtator' },
  { value: 10, label: 'Tetor' }, { value: 11, label: 'Nëntor' }, { value: 12, label: 'Dhjetor' }
];

const SpeseAmministrativePage = () => {
  const { t } = useLanguage();
  const { theme } = useTheme();
  
  const [spese, setSpese] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [editingSpesa, setEditingSpesa] = useState(null);
  const [activeTab, setActiveTab] = useState('lista');
  const [dashboard, setDashboard] = useState(null);
  const [reportMensile, setReportMensile] = useState(null);
  const [reportAnnuale, setReportAnnuale] = useState(null);
  const [reportCategoria, setReportCategoria] = useState(null);
  
  // Filters
  const [filterMese, setFilterMese] = useState('all');
  const [filterAnno, setFilterAnno] = useState(new Date().getFullYear().toString());
  const [filterCategoria, setFilterCategoria] = useState('all');
  
  // Report filters
  const [reportMese, setReportMese] = useState(new Date().getMonth() + 1);
  const [reportAnno, setReportAnno] = useState(new Date().getFullYear());
  const [reportCategoriaSelect, setReportCategoriaSelect] = useState('Qira');
  
  // Form data
  const [formData, setFormData] = useState({
    data: new Date().toISOString().split('T')[0],
    categoria: 'Qira',
    descrizione: '',
    importo: '',
    valuta: 'EUR',
    mese: new Date().getMonth() + 1,
    anno: new Date().getFullYear(),
    note: ''
  });

  const [exchangeRate, setExchangeRate] = useState(100); // Default fallback

  useEffect(() => {
    fetchSpese();
    fetchDashboard();
    fetchExchangeRate();
  }, []);

  const fetchExchangeRate = async () => {
    try {
      const res = await axios.get(`${API}/exchange-rate/current`);
      if (res.data?.rate) {
        setExchangeRate(res.data.rate);
      }
    } catch (err) {
      console.error('Exchange rate error:', err);
    }
  };

  const fetchSpese = async () => {
    try {
      const params = new URLSearchParams();
      if (filterMese !== 'all') params.append('mese', filterMese);
      if (filterAnno !== 'all') params.append('anno', filterAnno);
      if (filterCategoria !== 'all') params.append('categoria', filterCategoria);
      
      const res = await axios.get(`${API}/spese-amministrative?${params.toString()}`);
      setSpese(res.data);
    } catch (err) {
      toast.error('Gabim në ngarkimin e shpenzimeve');
    } finally {
      setLoading(false);
    }
  };

  const fetchDashboard = async () => {
    try {
      const res = await axios.get(`${API}/spese-amministrative/dashboard`);
      setDashboard(res.data);
    } catch (err) {
      console.error('Dashboard error:', err);
    }
  };

  const fetchReportMensile = async () => {
    try {
      const res = await axios.get(`${API}/spese-amministrative/report/mensile?mese=${reportMese}&anno=${reportAnno}`);
      setReportMensile(res.data);
    } catch (err) {
      toast.error('Gabim në ngarkimin e raportit');
    }
  };

  const fetchReportAnnuale = async () => {
    try {
      const res = await axios.get(`${API}/spese-amministrative/report/annuale?anno=${reportAnno}`);
      setReportAnnuale(res.data);
    } catch (err) {
      toast.error('Gabim në ngarkimin e raportit');
    }
  };

  const fetchReportCategoria = async () => {
    try {
      const res = await axios.get(`${API}/spese-amministrative/report/categoria?categoria=${reportCategoriaSelect}`);
      setReportCategoria(res.data);
    } catch (err) {
      toast.error('Gabim në ngarkimin e raportit');
    }
  };

  useEffect(() => {
    fetchSpese();
  }, [filterMese, filterAnno, filterCategoria]);

  const handleSave = async () => {
    if (!formData.descrizione || !formData.importo) {
      toast.error('Plotëso të gjitha fushat e detyrueshme');
      return;
    }
    
    try {
      const payload = {
        ...formData,
        importo: parseFloat(formData.importo),
        mese: parseInt(formData.mese),
        anno: parseInt(formData.anno)
      };
      
      if (editingSpesa) {
        await axios.put(`${API}/spese-amministrative/${editingSpesa.id}`, payload);
        toast.success('Shpenzimi u përditësua');
      } else {
        await axios.post(`${API}/spese-amministrative`, payload);
        toast.success('Shpenzimi u shtua');
      }
      
      setShowDialog(false);
      resetForm();
      fetchSpese();
      fetchDashboard();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Gabim');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Je i sigurt që dëshiron të fshish këtë shpenzim?')) return;
    try {
      await axios.delete(`${API}/spese-amministrative/${id}`);
      toast.success('Shpenzimi u fshi');
      fetchSpese();
      fetchDashboard();
    } catch (err) {
      toast.error('Gabim në fshirje');
    }
  };

  const handleEdit = (spesa) => {
    setEditingSpesa(spesa);
    setFormData({
      data: spesa.data,
      categoria: spesa.categoria,
      descrizione: spesa.descrizione,
      importo: spesa.importo.toString(),
      valuta: spesa.valuta,
      mese: spesa.mese,
      anno: spesa.anno,
      note: spesa.note || ''
    });
    setShowDialog(true);
  };

  const resetForm = () => {
    setEditingSpesa(null);
    setFormData({
      data: new Date().toISOString().split('T')[0],
      categoria: 'Qira',
      descrizione: '',
      importo: '',
      valuta: 'EUR',
      mese: new Date().getMonth() + 1,
      anno: new Date().getFullYear(),
      note: ''
    });
  };

  const convertToEur = (importo, valuta) => {
    return valuta === 'ALL' || valuta === 'LEK' ? importo / exchangeRate : importo;
  };

  const totaleFiltratoEur = useMemo(() => {
    return spese.reduce((sum, s) => sum + convertToEur(s.importo, s.valuta), 0);
  }, [spese, exchangeRate]);

  const exportPDF = (type) => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    
    doc.setFontSize(18);
    doc.text('RAPORT SHPENZIMESH ADMINISTRATIVE', pageWidth / 2, 20, { align: 'center' });
    
    if (type === 'mensile' && reportMensile) {
      doc.setFontSize(14);
      doc.text(`${MESI.find(m => m.value === reportMensile.mese)?.label} ${reportMensile.anno}`, pageWidth / 2, 30, { align: 'center' });
      
      const rows = [];
      Object.entries(reportMensile.categorie).forEach(([cat, data]) => {
        data.spese.forEach(s => {
          rows.push([s.data, cat, s.descrizione, `€${s.importo_eur.toFixed(2)}`]);
        });
      });
      
      autoTable(doc, {
        head: [['Data', 'Kategoria', 'Përshkrimi', 'Shuma (EUR)']],
        body: rows,
        startY: 40,
        theme: 'striped'
      });
      
      doc.text(`TOTALI: €${reportMensile.totale_mese_eur.toFixed(2)}`, 14, doc.lastAutoTable.finalY + 10);
    } else if (type === 'annuale' && reportAnnuale) {
      doc.setFontSize(14);
      doc.text(`Viti ${reportAnnuale.anno}`, pageWidth / 2, 30, { align: 'center' });
      
      const headers = ['Muaji', ...reportAnnuale.categorie, 'Totali'];
      const rows = Object.entries(reportAnnuale.mesi).map(([mese, cats]) => {
        const meseLabel = MESI.find(m => m.value === parseInt(mese))?.label || mese;
        const totale = reportAnnuale.totali_mese[mese];
        return [meseLabel, ...reportAnnuale.categorie.map(c => `€${cats[c].toFixed(0)}`), `€${totale.toFixed(0)}`];
      });
      
      autoTable(doc, {
        head: [headers],
        body: rows,
        startY: 40,
        theme: 'striped',
        styles: { fontSize: 8 }
      });
      
      doc.text(`TOTALI VJETOR: €${reportAnnuale.totale_anno.toFixed(2)}`, 14, doc.lastAutoTable.finalY + 10);
    }
    
    doc.save(`raport_shpenzime_${type}_${new Date().toISOString().split('T')[0]}.pdf`);
    toast.success('PDF u shkarkua');
  };

  const anni = [2024, 2025, 2026, 2027];

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="font-barlow text-2xl md:text-3xl font-bold uppercase tracking-tight text-slate-800 dark:text-white">
            Shpenzimet Administrative
          </h1>
          <p className="text-slate-500 text-sm mt-1">Menaxho shpenzimet mujore të kompanisë</p>
        </div>
        <Button onClick={() => { resetForm(); setShowDialog(true); }} className="bg-brand-orange hover:bg-brand-orange/90">
          <Plus className="w-4 h-4 mr-2" /> Shpenzim i Ri
        </Button>
      </div>

      {/* Dashboard Summary */}
      {dashboard && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardContent className="p-4">
              <p className="text-xs text-slate-500 uppercase">Muaji Aktual</p>
              <p className="font-barlow text-2xl font-bold text-brand-orange">
                €{dashboard.mese_corrente.totale_eur.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
              </p>
              <p className="text-xs text-slate-400">{dashboard.mese_corrente.num_spese} shpenzime</p>
            </CardContent>
          </Card>
          
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardContent className="p-4">
              <p className="text-xs text-slate-500 uppercase">Muaji i Kaluar</p>
              <p className="font-barlow text-2xl font-bold text-slate-600 dark:text-slate-300">
                €{dashboard.mese_precedente.totale_eur.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
              </p>
              <p className="text-xs text-slate-400">{dashboard.mese_precedente.num_spese} shpenzime</p>
            </CardContent>
          </Card>
          
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardContent className="p-4">
              <p className="text-xs text-slate-500 uppercase">Ndryshimi</p>
              <div className="flex items-center gap-2">
                {dashboard.variazione_percent >= 0 ? (
                  <TrendingUp className="w-5 h-5 text-red-500" />
                ) : (
                  <TrendingDown className="w-5 h-5 text-green-500" />
                )}
                <p className={`font-barlow text-2xl font-bold ${dashboard.variazione_percent >= 0 ? 'text-red-500' : 'text-green-500'}`}>
                  {dashboard.variazione_percent >= 0 ? '+' : ''}{dashboard.variazione_percent.toFixed(1)}%
                </p>
              </div>
            </CardContent>
          </Card>
          
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardContent className="p-4">
              <p className="text-xs text-slate-500 uppercase">Totali i Filtruar</p>
              <p className="font-barlow text-2xl font-bold text-blue-600">
                €{totaleFiltratoEur.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
              </p>
              <p className="text-xs text-slate-400">{spese.length} shpenzime</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="bg-slate-100 dark:bg-slate-800">
          <TabsTrigger value="lista" className="text-xs">LISTA</TabsTrigger>
          <TabsTrigger value="raporte" className="text-xs">RAPORTE</TabsTrigger>
          <TabsTrigger value="grafike" className="text-xs">GRAFIKE</TabsTrigger>
        </TabsList>

        {/* Lista Tab */}
        <TabsContent value="lista" className="space-y-4">
          {/* Filters */}
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardContent className="p-4">
              <div className="flex flex-wrap items-center gap-3">
                <Filter className="w-4 h-4 text-slate-500" />
                <Select value={filterMese} onValueChange={setFilterMese}>
                  <SelectTrigger className="w-32"><SelectValue placeholder="Muaji" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Të gjithë</SelectItem>
                    {MESI.map(m => <SelectItem key={m.value} value={m.value.toString()}>{m.label}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={filterAnno} onValueChange={setFilterAnno}>
                  <SelectTrigger className="w-24"><SelectValue placeholder="Viti" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Të gjithë</SelectItem>
                    {anni.map(a => <SelectItem key={a} value={a.toString()}>{a}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={filterCategoria} onValueChange={setFilterCategoria}>
                  <SelectTrigger className="w-32"><SelectValue placeholder="Kategoria" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Të gjitha</SelectItem>
                    {CATEGORIE.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Expenses List */}
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-slate-50 dark:bg-slate-800">
                    <tr>
                      <th className="text-left p-3 text-xs font-semibold text-slate-500 uppercase">Data</th>
                      <th className="text-left p-3 text-xs font-semibold text-slate-500 uppercase">Kategoria</th>
                      <th className="text-left p-3 text-xs font-semibold text-slate-500 uppercase">Përshkrimi</th>
                      <th className="text-right p-3 text-xs font-semibold text-slate-500 uppercase">Shuma</th>
                      <th className="text-right p-3 text-xs font-semibold text-slate-500 uppercase">EUR</th>
                      <th className="text-center p-3 text-xs font-semibold text-slate-500 uppercase">Veprime</th>
                    </tr>
                  </thead>
                  <tbody>
                    {spese.map(s => (
                      <tr key={s.id} className="border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="p-3 text-sm">{new Date(s.data).toLocaleDateString('sq-AL')}</td>
                        <td className="p-3">
                          <span className={`px-2 py-1 text-xs rounded-full ${
                            s.categoria === 'Qira' ? 'bg-blue-100 text-blue-700' :
                            s.categoria === 'Sigurime' ? 'bg-green-100 text-green-700' :
                            s.categoria === 'Tatime' ? 'bg-amber-100 text-amber-700' :
                            'bg-purple-100 text-purple-700'
                          }`}>
                            {s.categoria}
                          </span>
                        </td>
                        <td className="p-3 text-sm">{s.descrizione}</td>
                        <td className="p-3 text-sm text-right font-mono">
                          {s.valuta === 'ALL' ? 'L' : '€'}{s.importo.toLocaleString('sq-AL')}
                        </td>
                        <td className="p-3 text-sm text-right font-mono font-semibold">
                          €{convertToEur(s.importo, s.valuta).toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-3 text-center">
                          <div className="flex justify-center gap-1">
                            <Button size="sm" variant="ghost" onClick={() => handleEdit(s)}>
                              <Edit className="w-4 h-4 text-blue-500" />
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => handleDelete(s.id)}>
                              <Trash2 className="w-4 h-4 text-red-500" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {spese.length === 0 && (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-slate-500">Asnjë shpenzim i gjetur</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Raporte Tab */}
        <TabsContent value="raporte" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Report Mensile */}
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm uppercase">Raport Mujor</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex gap-2">
                  <Select value={reportMese.toString()} onValueChange={(v) => setReportMese(parseInt(v))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {MESI.map(m => <SelectItem key={m.value} value={m.value.toString()}>{m.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Select value={reportAnno.toString()} onValueChange={(v) => setReportAnno(parseInt(v))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {anni.map(a => <SelectItem key={a} value={a.toString()}>{a}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <Button onClick={fetchReportMensile} className="w-full" variant="outline">
                  <FileText className="w-4 h-4 mr-2" /> Gjenero
                </Button>
                {reportMensile && (
                  <div className="space-y-2 pt-2 border-t">
                    {Object.entries(reportMensile.categorie).map(([cat, data]) => (
                      <div key={cat} className="flex justify-between text-sm">
                        <span>{cat}</span>
                        <span className="font-mono">€{data.totale_eur.toFixed(2)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between font-bold pt-2 border-t">
                      <span>TOTALI</span>
                      <span className="font-mono">€{reportMensile.totale_mese_eur.toFixed(2)}</span>
                    </div>
                    <Button onClick={() => exportPDF('mensile')} size="sm" className="w-full mt-2">
                      <Download className="w-4 h-4 mr-2" /> Shkarko PDF
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Report Annuale */}
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm uppercase">Raport Vjetor</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Select value={reportAnno.toString()} onValueChange={(v) => setReportAnno(parseInt(v))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {anni.map(a => <SelectItem key={a} value={a.toString()}>{a}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button onClick={fetchReportAnnuale} className="w-full" variant="outline">
                  <BarChart3 className="w-4 h-4 mr-2" /> Gjenero
                </Button>
                {reportAnnuale && (
                  <div className="space-y-2 pt-2 border-t">
                    {reportAnnuale.categorie.map(cat => (
                      <div key={cat} className="flex justify-between text-sm">
                        <span>{cat}</span>
                        <span className="font-mono">€{reportAnnuale.totali_categoria[cat].toFixed(2)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between font-bold pt-2 border-t">
                      <span>TOTALI VJETOR</span>
                      <span className="font-mono">€{reportAnnuale.totale_anno.toFixed(2)}</span>
                    </div>
                    <Button onClick={() => exportPDF('annuale')} size="sm" className="w-full mt-2">
                      <Download className="w-4 h-4 mr-2" /> Shkarko PDF
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Report Categoria */}
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm uppercase">Raport Kategorie</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Select value={reportCategoriaSelect} onValueChange={setReportCategoriaSelect}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIE.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button onClick={fetchReportCategoria} className="w-full" variant="outline">
                  <PieChart className="w-4 h-4 mr-2" /> Gjenero
                </Button>
                {reportCategoria && (
                  <div className="space-y-2 pt-2 border-t max-h-48 overflow-y-auto">
                    {Object.entries(reportCategoria.periodi).slice(0, 12).map(([periodo, data]) => (
                      <div key={periodo} className="flex justify-between text-sm">
                        <span>{periodo}</span>
                        <span className="font-mono">€{data.totale_eur.toFixed(2)}</span>
                      </div>
                    ))}
                    <div className="flex justify-between font-bold pt-2 border-t">
                      <span>TOTALI STORIK</span>
                      <span className="font-mono">€{reportCategoria.totale_storico.toFixed(2)}</span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Grafike Tab */}
        <TabsContent value="grafike" className="space-y-4">
          {dashboard && dashboard.ultimi_6_mesi && (
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
              <CardHeader>
                <CardTitle className="text-sm uppercase">Shpenzimet e 6 Muajve të Fundit për Kategori</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={350}>
                  <BarChart data={dashboard.ultimi_6_mesi}>
                    <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#374151' : '#e5e7eb'} />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip 
                      formatter={(value) => `€${value.toFixed(2)}`}
                      contentStyle={{ backgroundColor: theme === 'dark' ? '#1e293b' : '#fff' }}
                    />
                    <Legend />
                    <Bar dataKey="per_categoria.Qira" name="Qira" fill="#3b82f6" />
                    <Bar dataKey="per_categoria.Sigurime" name="Sigurime" fill="#10b981" />
                    <Bar dataKey="per_categoria.Tatime" name="Tatime" fill="#f59e0b" />
                    <Bar dataKey="per_categoria.Tjera" name="Tjera" fill="#8b5cf6" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {reportAnnuale && (
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
              <CardHeader>
                <CardTitle className="text-sm uppercase">Andamento Annuale {reportAnnuale.anno}</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={Object.entries(reportAnnuale.mesi).map(([mese, cats]) => ({
                    mese: MESI.find(m => m.value === parseInt(mese))?.label.substring(0, 3) || mese,
                    totale: reportAnnuale.totali_mese[mese],
                    ...cats
                  }))}>
                    <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#374151' : '#e5e7eb'} />
                    <XAxis dataKey="mese" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <Tooltip 
                      formatter={(value) => `€${value.toFixed(2)}`}
                      contentStyle={{ backgroundColor: theme === 'dark' ? '#1e293b' : '#fff' }}
                    />
                    <Legend />
                    <Line type="monotone" dataKey="totale" name="Totale" stroke="#f97316" strokeWidth={2} />
                    <Line type="monotone" dataKey="Qira" stroke="#3b82f6" />
                    <Line type="monotone" dataKey="Sigurime" stroke="#10b981" />
                    <Line type="monotone" dataKey="Tatime" stroke="#f59e0b" />
                    <Line type="monotone" dataKey="Tjera" stroke="#8b5cf6" />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* Add/Edit Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-barlow uppercase">
              {editingSpesa ? 'Modifiko Shpenzimin' : 'Shpenzim i Ri'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Data *</Label>
                <Input
                  type="date"
                  value={formData.data}
                  onChange={(e) => setFormData({ ...formData, data: e.target.value })}
                />
              </div>
              <div>
                <Label>Kategoria *</Label>
                <Select value={formData.categoria} onValueChange={(v) => setFormData({ ...formData, categoria: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIE.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>Përshkrimi *</Label>
              <Input
                value={formData.descrizione}
                onChange={(e) => setFormData({ ...formData, descrizione: e.target.value })}
                placeholder="p.sh. Qira e zyrave Mars 2026"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Shuma *</Label>
                <Input
                  type="number"
                  value={formData.importo}
                  onChange={(e) => setFormData({ ...formData, importo: e.target.value })}
                  placeholder="0.00"
                />
              </div>
              <div>
                <Label>Valuta *</Label>
                <Select value={formData.valuta} onValueChange={(v) => setFormData({ ...formData, valuta: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EUR">Euro (€)</SelectItem>
                    <SelectItem value="ALL">Lek (L)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Muaji Referimit *</Label>
                <Select value={formData.mese.toString()} onValueChange={(v) => setFormData({ ...formData, mese: parseInt(v) })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MESI.map(m => <SelectItem key={m.value} value={m.value.toString()}>{m.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Viti *</Label>
                <Select value={formData.anno.toString()} onValueChange={(v) => setFormData({ ...formData, anno: parseInt(v) })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {anni.map(a => <SelectItem key={a} value={a.toString()}>{a}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>Shënime</Label>
              <Input
                value={formData.note}
                onChange={(e) => setFormData({ ...formData, note: e.target.value })}
                placeholder="Shënime opsionale..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDialog(false)}>Anulo</Button>
            <Button onClick={handleSave} className="bg-brand-orange hover:bg-brand-orange/90">
              {editingSpesa ? 'Ruaj' : 'Shto'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SpeseAmministrativePage;
