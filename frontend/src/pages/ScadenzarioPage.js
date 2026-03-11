import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { 
  TrendingUp, TrendingDown, Clock, AlertTriangle, Calendar, 
  Euro, FileText, Users, Home, ChevronRight
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const ScadenzarioPage = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const res = await axios.get(`${API}/scadenzario`);
      setData(res.data);
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!data) return null;

  const { crediti, debiti, stipendi, rate_permute, summary } = data;

  return (
    <div className="space-y-6" data-testid="scadenzario-page">
      {/* Header */}
      <div>
        <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight">
          {t('scadenzario') || 'Scadenzario Pagamenti'}
        </h1>
        <p className="font-manrope text-slate-500">Crediti, Debiti e Scadenze</p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-white dark:bg-slate-900 border-l-4 border-l-green-500">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 uppercase">Da Incassare</p>
                <p className="font-barlow text-2xl font-bold text-green-600">
                  €{summary.totale_crediti.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </p>
                <p className="text-xs text-slate-500">{summary.num_crediti} fatture</p>
              </div>
              <TrendingUp className="w-8 h-8 text-green-500" />
            </div>
            {summary.crediti_in_ritardo > 0 && (
              <div className="mt-2 p-2 bg-red-50 dark:bg-red-900/20 rounded text-xs text-red-600">
                <AlertTriangle className="w-3 h-3 inline mr-1" />
                €{summary.crediti_in_ritardo.toLocaleString('it-IT')} in ritardo
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border-l-4 border-l-red-500">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 uppercase">Da Pagare</p>
                <p className="font-barlow text-2xl font-bold text-red-600">
                  €{summary.totale_debiti.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </p>
                <p className="text-xs text-slate-500">{summary.num_debiti} fatture</p>
              </div>
              <TrendingDown className="w-8 h-8 text-red-500" />
            </div>
            {summary.debiti_in_ritardo > 0 && (
              <div className="mt-2 p-2 bg-red-50 dark:bg-red-900/20 rounded text-xs text-red-600">
                <AlertTriangle className="w-3 h-3 inline mr-1" />
                €{summary.debiti_in_ritardo.toLocaleString('it-IT')} in ritardo
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border-l-4 border-l-amber-500">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 uppercase">Stipendi</p>
                <p className="font-barlow text-2xl font-bold text-amber-600">
                  €{summary.totale_stipendi.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </p>
                <p className="text-xs text-slate-500">{summary.num_stipendi} buste paga</p>
              </div>
              <Users className="w-8 h-8 text-amber-500" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border-l-4 border-l-blue-500">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 uppercase">Saldo Previsionale</p>
                <p className={`font-barlow text-2xl font-bold ${summary.saldo_previsionale >= 0 ? 'text-blue-600' : 'text-red-600'}`}>
                  €{summary.saldo_previsionale.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                </p>
                <p className="text-xs text-slate-500">Crediti - Debiti - Stipendi</p>
              </div>
              <Euro className="w-8 h-8 text-blue-500" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="crediti" className="w-full">
        <TabsList className="grid w-full grid-cols-4 mb-4">
          <TabsTrigger value="crediti" className="font-barlow uppercase">
            <TrendingUp className="w-4 h-4 mr-2" />
            Crediti ({crediti.length})
          </TabsTrigger>
          <TabsTrigger value="debiti" className="font-barlow uppercase">
            <TrendingDown className="w-4 h-4 mr-2" />
            Debiti ({debiti.length})
          </TabsTrigger>
          <TabsTrigger value="stipendi" className="font-barlow uppercase">
            <Users className="w-4 h-4 mr-2" />
            Stipendi ({stipendi.length})
          </TabsTrigger>
          <TabsTrigger value="permute" className="font-barlow uppercase">
            <Home className="w-4 h-4 mr-2" />
            Permute ({rate_permute.length})
          </TabsTrigger>
        </TabsList>

        {/* Crediti Tab */}
        <TabsContent value="crediti">
          <Card className="bg-white dark:bg-slate-900">
            <CardHeader>
              <CardTitle className="font-barlow uppercase text-green-600">
                Fatture da Incassare
              </CardTitle>
            </CardHeader>
            <CardContent>
              {crediti.length === 0 ? (
                <p className="text-center py-8 text-slate-500">Nessun credito in scadenza</p>
              ) : (
                <div className="space-y-2">
                  {crediti.map((c) => (
                    <div 
                      key={c.id} 
                      className={`flex items-center justify-between p-3 rounded-lg cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 ${
                        c.in_ritardo ? 'bg-red-50 dark:bg-red-900/20' : 'bg-slate-50 dark:bg-slate-800'
                      }`}
                      onClick={() => navigate('/invoices')}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          c.in_ritardo ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'
                        }`}>
                          <FileText className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="font-medium">{c.numero}</p>
                          <p className="text-sm text-slate-500">{c.cliente}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <p className="font-barlow font-bold text-green-600">
                            €{c.importo.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                          </p>
                          {c.scadenza && (
                            <p className={`text-xs ${c.in_ritardo ? 'text-red-500 font-semibold' : 'text-slate-500'}`}>
                              {c.in_ritardo ? 'SCADUTA' : `Scade: ${c.scadenza}`}
                              {c.giorni_scadenza !== null && !c.in_ritardo && ` (${c.giorni_scadenza}g)`}
                            </p>
                          )}
                        </div>
                        <Badge variant={c.status === 'sent' ? 'default' : 'secondary'}>
                          {c.status}
                        </Badge>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Debiti Tab */}
        <TabsContent value="debiti">
          <Card className="bg-white dark:bg-slate-900">
            <CardHeader>
              <CardTitle className="font-barlow uppercase text-red-600">
                Fatture da Pagare
              </CardTitle>
            </CardHeader>
            <CardContent>
              {debiti.length === 0 ? (
                <p className="text-center py-8 text-slate-500">Nessun debito in scadenza</p>
              ) : (
                <div className="space-y-2">
                  {debiti.map((d) => (
                    <div 
                      key={d.id} 
                      className={`flex items-center justify-between p-3 rounded-lg cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 ${
                        d.in_ritardo ? 'bg-red-50 dark:bg-red-900/20' : 'bg-slate-50 dark:bg-slate-800'
                      }`}
                      onClick={() => navigate('/purchase-invoices')}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          d.in_ritardo ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'
                        }`}>
                          <FileText className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="font-medium">{d.numero}</p>
                          <p className="text-sm text-slate-500">{d.fornitore}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <p className="font-barlow font-bold text-red-600">
                            €{d.importo.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                          </p>
                          {d.scadenza && (
                            <p className={`text-xs ${d.in_ritardo ? 'text-red-500 font-semibold' : 'text-slate-500'}`}>
                              {d.in_ritardo ? 'SCADUTA' : `Scade: ${d.scadenza}`}
                            </p>
                          )}
                        </div>
                        <Badge variant="outline">{d.status}</Badge>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Stipendi Tab */}
        <TabsContent value="stipendi">
          <Card className="bg-white dark:bg-slate-900">
            <CardHeader>
              <CardTitle className="font-barlow uppercase text-amber-600">
                Stipendi da Pagare
              </CardTitle>
            </CardHeader>
            <CardContent>
              {stipendi.length === 0 ? (
                <p className="text-center py-8 text-slate-500">Nessuno stipendio in attesa</p>
              ) : (
                <div className="space-y-2">
                  {stipendi.map((s) => (
                    <div 
                      key={s.id} 
                      className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-lg cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700"
                      onClick={() => navigate('/payroll')}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center">
                          <Users className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="font-medium">{s.dipendente}</p>
                          <p className="text-sm text-slate-500">{s.mese}/{s.anno}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <p className="font-barlow font-bold text-amber-600">
                          €{s.importo.toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                        </p>
                        <Badge variant={s.status === 'approved' ? 'default' : 'secondary'}>
                          {s.status}
                        </Badge>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Permute Tab */}
        <TabsContent value="permute">
          <Card className="bg-white dark:bg-slate-900">
            <CardHeader>
              <CardTitle className="font-barlow uppercase text-purple-600">
                Rate Appartamenti da Incassare
              </CardTitle>
            </CardHeader>
            <CardContent>
              {rate_permute.length === 0 ? (
                <p className="text-center py-8 text-slate-500">Nessuna rata in scadenza</p>
              ) : (
                <div className="space-y-2">
                  {rate_permute.map((r, idx) => (
                    <div 
                      key={r.rata_id || idx} 
                      className={`flex items-center justify-between p-3 rounded-lg cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 ${
                        r.in_ritardo ? 'bg-red-50 dark:bg-red-900/20' : 
                        (r.giorni_scadenza && r.giorni_scadenza <= 7) ? 'bg-amber-50 dark:bg-amber-900/20' : 
                        'bg-slate-50 dark:bg-slate-800'
                      }`}
                      onClick={() => navigate('/cassa')}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          r.in_ritardo ? 'bg-red-100 text-red-600' :
                          (r.giorni_scadenza && r.giorni_scadenza <= 7) ? 'bg-amber-100 text-amber-600' :
                          'bg-purple-100 text-purple-600'
                        }`}>
                          <Home className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="font-medium">
                            Rata {r.numero_rata}/{r.totale_rate}
                            {r.indirizzo && ` - ${r.indirizzo}`}
                          </p>
                          <p className="text-sm text-slate-500">{r.acquirente}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <p className={`font-barlow font-bold ${
                            r.in_ritardo ? 'text-red-600' : 'text-purple-600'
                          }`}>
                            {r.valuta || '€'}{(r.importo || 0).toLocaleString('it-IT', { minimumFractionDigits: 2 })}
                          </p>
                          {r.scadenza && (
                            <p className={`text-xs ${
                              r.in_ritardo ? 'text-red-500 font-semibold' : 
                              (r.giorni_scadenza && r.giorni_scadenza <= 7) ? 'text-amber-600' :
                              'text-slate-500'
                            }`}>
                              {r.in_ritardo ? `SCADUTA (${Math.abs(r.giorni_scadenza)} gg)` : 
                               (r.giorni_scadenza && r.giorni_scadenza <= 7) ? `In ${r.giorni_scadenza} giorni` :
                               `Scade: ${r.scadenza}`}
                            </p>
                          )}
                        </div>
                        <Badge 
                          className={
                            r.in_ritardo ? 'bg-red-500 text-white' : 
                            (r.giorni_scadenza && r.giorni_scadenza <= 7) ? 'bg-amber-500 text-white' :
                            'bg-purple-100 text-purple-700'
                          }
                        >
                          {r.in_ritardo ? 'In Ritardo' : 
                           (r.giorni_scadenza && r.giorni_scadenza <= 7) ? 'In Scadenza' :
                           'Da Pagare'}
                        </Badge>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ScadenzarioPage;
