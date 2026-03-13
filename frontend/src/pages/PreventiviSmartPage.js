import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { 
  FileText, Sparkles, Loader2, CheckCircle, Clock, TrendingUp,
  History, Target, Euro, Calendar, Edit, ChevronRight, Brain
} from 'lucide-react';
import { toast } from 'sonner';
import { useTheme } from '../contexts/ThemeContext';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const PreventiviSmartPage = () => {
  const { theme } = useTheme();
  const [loading, setLoading] = useState(false);
  const [preventivi, setPreventivi] = useState([]);
  const [accuracyStats, setAccuracyStats] = useState(null);
  const [priceHistory, setPriceHistory] = useState(null);
  
  // Confirm dialog state
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [selectedPreventivo, setSelectedPreventivo] = useState(null);
  const [confirmForm, setConfirmForm] = useState({
    actual_total: '',
    actual_days: '',
    notes: ''
  });
  const [confirmLoading, setConfirmLoading] = useState(false);

  useEffect(() => {
    fetchPreventivi();
    fetchAccuracyStats();
    fetchPriceHistory();
  }, []);

  const fetchPreventivi = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API}/ai/preventivi-history`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setPreventivi(res.data);
    } catch (err) {
      console.error('Error fetching preventivi:', err);
    }
  };

  const fetchAccuracyStats = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API}/ai/preventivi-accuracy`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setAccuracyStats(res.data);
    } catch (err) {
      console.error('Error fetching accuracy stats:', err);
    }
  };

  const fetchPriceHistory = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API}/ai/price-history`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setPriceHistory(res.data);
    } catch (err) {
      console.error('Error fetching price history:', err);
    }
  };

  const openConfirmDialog = (preventivo) => {
    setSelectedPreventivo(preventivo);
    setConfirmForm({
      actual_total: preventivo.total?.toString() || '',
      actual_days: preventivo.data?.estimated_days?.toString() || '',
      notes: ''
    });
    setShowConfirmDialog(true);
  };

  const handleConfirmPreventivo = async () => {
    if (!confirmForm.actual_total || !confirmForm.actual_days) {
      toast.error('Plotësoni të gjitha fushat');
      return;
    }

    setConfirmLoading(true);
    try {
      const token = localStorage.getItem('token');
      
      // Use original items with potential manual adjustments
      const actualItems = selectedPreventivo.data?.items || [];
      
      await axios.post(`${API}/ai/preventivo/confirm/${selectedPreventivo.id}`, {
        preventivo_id: selectedPreventivo.id,
        actual_items: actualItems,
        actual_total: parseFloat(confirmForm.actual_total),
        actual_days: parseInt(confirmForm.actual_days),
        project_completed: true,
        notes: confirmForm.notes
      }, {
        headers: { Authorization: `Bearer ${token}` }
      });

      toast.success('Preventivi u konfirmua! Të dhënat do të përdoren për preventivat e ardhshme.');
      setShowConfirmDialog(false);
      fetchPreventivi();
      fetchAccuracyStats();
      fetchPriceHistory();
    } catch (err) {
      console.error('Confirm error:', err);
      toast.error('Gabim në konfirmimin e preventivit');
    } finally {
      setConfirmLoading(false);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('sq-AL', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="font-barlow text-2xl md:text-3xl font-bold uppercase tracking-tight text-slate-800 dark:text-white flex items-center gap-2">
            <Brain className="w-8 h-8 text-brand-orange" />
            Preventiva Inteligjente
          </h1>
          <p className="text-slate-500 text-sm mt-1">Storik, statistika dhe mësim automatik nga projektet e konfirmuara</p>
        </div>
        <Button 
          onClick={() => window.location.href = '/ai-advanced'}
          className="bg-brand-orange hover:bg-brand-orange/90"
        >
          <Sparkles className="w-4 h-4 mr-2" />
          Gjenero Preventiv të Ri
        </Button>
      </div>

      {/* Stats Cards */}
      {accuracyStats && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className="bg-white dark:bg-slate-900">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                  <FileText className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{accuracyStats.total_confirmed || 0}</p>
                  <p className="text-xs text-slate-500">Preventiva të Konfirmuar</p>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card className="bg-white dark:bg-slate-900">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
                  <Target className="w-5 h-5 text-green-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{accuracyStats.avg_accuracy?.toFixed(1) || 0}%</p>
                  <p className="text-xs text-slate-500">Saktësia Mesatare</p>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card className="bg-white dark:bg-slate-900">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center">
                  <Euro className="w-5 h-5 text-purple-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold">€{(accuracyStats.total_value_confirmed || 0).toLocaleString()}</p>
                  <p className="text-xs text-slate-500">Vlerë Totale</p>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card className="bg-white dark:bg-slate-900">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center">
                  <History className="w-5 h-5 text-orange-600" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{priceHistory?.averages?.length || 0}</p>
                  <p className="text-xs text-slate-500">Çmime të Mësuara</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <Tabs defaultValue="history" className="space-y-4">
        <TabsList>
          <TabsTrigger value="history" className="flex items-center gap-2">
            <History className="w-4 h-4" />
            Storiku
          </TabsTrigger>
          <TabsTrigger value="accuracy" className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4" />
            Saktësia
          </TabsTrigger>
          <TabsTrigger value="prices" className="flex items-center gap-2">
            <Euro className="w-4 h-4" />
            Çmimet e Mësuara
          </TabsTrigger>
        </TabsList>

        {/* History Tab */}
        <TabsContent value="history">
          <Card className="bg-white dark:bg-slate-900">
            <CardHeader>
              <CardTitle className="text-lg">Preventivat e Gjeneruar</CardTitle>
              <CardDescription>Konfirmoni preventivat e përfunduara për të përmirësuar saktësinë e AI</CardDescription>
            </CardHeader>
            <CardContent>
              {preventivi.length === 0 ? (
                <div className="text-center py-12 text-slate-500">
                  <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>Nuk keni preventiva të gjeneruar ende</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {preventivi.map((p) => (
                    <div 
                      key={p.id} 
                      className={`p-4 rounded-lg border ${
                        p.status === 'confirmed' 
                          ? 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800' 
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <h4 className="font-medium text-sm">{p.project_description?.substring(0, 80)}...</h4>
                            {p.status === 'confirmed' && (
                              <Badge className="bg-green-500">
                                <CheckCircle className="w-3 h-3 mr-1" />
                                Konfirmuar
                              </Badge>
                            )}
                            {p.smart_generated && (
                              <Badge variant="outline" className="border-purple-500 text-purple-600">
                                <Brain className="w-3 h-3 mr-1" />
                                Smart
                              </Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-3 text-xs text-slate-500">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {formatDate(p.created_at)}
                            </span>
                            <span className="flex items-center gap-1">
                              <Euro className="w-3 h-3" />
                              Preventiv: €{p.total?.toLocaleString()}
                            </span>
                            {p.actual_total && (
                              <span className="flex items-center gap-1 text-green-600">
                                <CheckCircle className="w-3 h-3" />
                                Aktual: €{p.actual_total?.toLocaleString()}
                              </span>
                            )}
                            {p.accuracy_pct && (
                              <span className={`flex items-center gap-1 ${p.accuracy_pct > 90 ? 'text-green-600' : p.accuracy_pct > 70 ? 'text-yellow-600' : 'text-red-600'}`}>
                                <Target className="w-3 h-3" />
                                Saktësi: {p.accuracy_pct}%
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex gap-2">
                          {p.status !== 'confirmed' && (
                            <Button 
                              size="sm" 
                              onClick={() => openConfirmDialog(p)}
                              className="bg-brand-orange hover:bg-brand-orange/90"
                            >
                              <CheckCircle className="w-4 h-4 mr-1" />
                              Konfirmo
                            </Button>
                          )}
                          <Button size="sm" variant="outline">
                            <ChevronRight className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Accuracy Tab */}
        <TabsContent value="accuracy">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Accuracy by Project Type */}
            <Card className="bg-white dark:bg-slate-900">
              <CardHeader>
                <CardTitle className="text-lg">Saktësia sipas Tipit të Projektit</CardTitle>
              </CardHeader>
              <CardContent>
                {accuracyStats?.by_project_type && Object.keys(accuracyStats.by_project_type).length > 0 ? (
                  <div className="space-y-3">
                    {Object.entries(accuracyStats.by_project_type).map(([type, stats]) => (
                      <div key={type} className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                        <div className="flex justify-between items-center mb-2">
                          <span className="font-medium capitalize">{type}</span>
                          <Badge variant={stats.avg_accuracy > 90 ? 'default' : stats.avg_accuracy > 70 ? 'secondary' : 'destructive'}>
                            {stats.avg_accuracy}% saktësi
                          </Badge>
                        </div>
                        <div className="flex gap-4 text-sm text-slate-500">
                          <span>{stats.count} projekte</span>
                          <span>€{stats.total_value?.toLocaleString()} vlerë totale</span>
                        </div>
                        <div className="mt-2 h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                          <div 
                            className={`h-full ${stats.avg_accuracy > 90 ? 'bg-green-500' : stats.avg_accuracy > 70 ? 'bg-yellow-500' : 'bg-red-500'}`}
                            style={{ width: `${stats.avg_accuracy}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-slate-500">
                    <Target className="w-12 h-12 mx-auto mb-4 opacity-50" />
                    <p>Konfirmoni preventiva për të parë statistikat</p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Accuracy Trend */}
            <Card className="bg-white dark:bg-slate-900">
              <CardHeader>
                <CardTitle className="text-lg">Trendi i Saktësisë</CardTitle>
              </CardHeader>
              <CardContent>
                {accuracyStats?.improvement_trend?.length > 0 ? (
                  <ResponsiveContainer width="100%" height={250}>
                    <LineChart data={accuracyStats.improvement_trend}>
                      <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#374151' : '#e5e7eb'} />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Line 
                        type="monotone" 
                        dataKey="accuracy" 
                        stroke="#f97316" 
                        strokeWidth={2}
                        dot={{ fill: '#f97316' }}
                        name="Saktësia %"
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-64 flex items-center justify-center text-slate-500">
                    <div className="text-center">
                      <TrendingUp className="w-12 h-12 mx-auto mb-4 opacity-50" />
                      <p>Konfirmoni më shumë preventiva</p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Prices Tab */}
        <TabsContent value="prices">
          <Card className="bg-white dark:bg-slate-900">
            <CardHeader>
              <CardTitle className="text-lg">Çmimet e Mësuara nga Projektet</CardTitle>
              <CardDescription>Këto çmime përdoren automatikisht për preventivat e reja</CardDescription>
            </CardHeader>
            <CardContent>
              {priceHistory?.averages?.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b dark:border-slate-700">
                        <th className="text-left p-3 font-medium">Materiali</th>
                        <th className="text-left p-3 font-medium">Njësia</th>
                        <th className="text-right p-3 font-medium">Çmimi Mesatar</th>
                        <th className="text-right p-3 font-medium">Min</th>
                        <th className="text-right p-3 font-medium">Max</th>
                        <th className="text-center p-3 font-medium">Kampione</th>
                      </tr>
                    </thead>
                    <tbody>
                      {priceHistory.averages.slice(0, 20).map((item, idx) => (
                        <tr key={idx} className="border-b dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800">
                          <td className="p-3 capitalize">{item.material_name}</td>
                          <td className="p-3 text-slate-500">{item.unit}</td>
                          <td className="p-3 text-right font-medium">€{item.avg_price?.toFixed(2)}</td>
                          <td className="p-3 text-right text-green-600">€{item.min_price?.toFixed(2)}</td>
                          <td className="p-3 text-right text-red-600">€{item.max_price?.toFixed(2)}</td>
                          <td className="p-3 text-center">
                            <Badge variant="secondary">{item.sample_count}</Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-12 text-slate-500">
                  <Euro className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>Konfirmoni preventiva për të mbledhur çmimet</p>
                  <p className="text-xs mt-2">AI do të mësojë nga çmimet reale të projekteve tuaja</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Confirm Dialog */}
      <Dialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-green-500" />
              Konfirmo Preventiv
            </DialogTitle>
          </DialogHeader>
          
          {selectedPreventivo && (
            <div className="space-y-4">
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                <p className="text-sm font-medium mb-1">{selectedPreventivo.project_description?.substring(0, 100)}...</p>
                <p className="text-xs text-slate-500">Preventiv origjinal: €{selectedPreventivo.total?.toLocaleString()}</p>
              </div>
              
              <div>
                <Label htmlFor="actual-total">Kosto Totale Aktuale (€) *</Label>
                <Input
                  id="actual-total"
                  type="number"
                  value={confirmForm.actual_total}
                  onChange={(e) => setConfirmForm(prev => ({ ...prev, actual_total: e.target.value }))}
                  placeholder="5000"
                />
              </div>
              
              <div>
                <Label htmlFor="actual-days">Ditë Pune Aktuale *</Label>
                <Input
                  id="actual-days"
                  type="number"
                  value={confirmForm.actual_days}
                  onChange={(e) => setConfirmForm(prev => ({ ...prev, actual_days: e.target.value }))}
                  placeholder="10"
                />
              </div>
              
              <div>
                <Label htmlFor="notes">Shënime (opsionale)</Label>
                <Input
                  id="notes"
                  value={confirmForm.notes}
                  onChange={(e) => setConfirmForm(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder="Shënime për projektin..."
                />
              </div>
              
              {confirmForm.actual_total && selectedPreventivo.total && (
                <div className={`p-3 rounded-lg ${
                  Math.abs(parseFloat(confirmForm.actual_total) - selectedPreventivo.total) / selectedPreventivo.total < 0.1
                    ? 'bg-green-100 dark:bg-green-900/30'
                    : 'bg-yellow-100 dark:bg-yellow-900/30'
                }`}>
                  <p className="text-sm">
                    <span className="font-medium">Saktësia e parashikuar: </span>
                    {(100 - Math.abs(parseFloat(confirmForm.actual_total) - selectedPreventivo.total) / selectedPreventivo.total * 100).toFixed(1)}%
                  </p>
                </div>
              )}
            </div>
          )}
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowConfirmDialog(false)}>
              Anulo
            </Button>
            <Button 
              onClick={handleConfirmPreventivo}
              disabled={confirmLoading}
              className="bg-brand-orange hover:bg-brand-orange/90"
            >
              {confirmLoading ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <CheckCircle className="w-4 h-4 mr-2" />
              )}
              Konfirmo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PreventiviSmartPage;
