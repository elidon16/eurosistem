import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Progress } from '../components/ui/progress';
import { 
  FileText, Users, CheckCircle, AlertTriangle, XCircle, 
  Download, RefreshCw, ChevronRight, Shield, Clock
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

const API = process.env.REACT_APP_BACKEND_URL + '/api';

const DocumentiCompletezzaPage = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/documenti/completezza-aziendale`);
      setData(res.data);
    } catch (err) {
      console.error('Error:', err);
      toast.error('Errore nel caricamento');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const getStatusBadge = (status) => {
    switch (status) {
      case 'ok':
        return <Badge className="bg-green-500"><CheckCircle className="w-3 h-3 mr-1" />Pronto</Badge>;
      case 'attenzione':
        return <Badge className="bg-amber-500"><AlertTriangle className="w-3 h-3 mr-1" />Attenzione</Badge>;
      default:
        return <Badge className="bg-red-500"><XCircle className="w-3 h-3 mr-1" />Jo i Plotë</Badge>;
    }
  };

  const downloadDossierAziendale = async () => {
    try {
      const response = await axios.get(`${API}/dossier-ispezione/azienda/pdf`, {
        responseType: 'blob'
      });
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Dossier_Aziendale_${new Date().toISOString().split('T')[0]}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success('Dossier scaricato');
    } catch (err) {
      toast.error('Errore nel download');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <RefreshCw className="w-8 h-8 animate-spin text-brand-blue" />
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="documenti-completezza-page">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase tracking-tight flex items-center gap-2">
            <Shield className="w-6 h-6 text-brand-blue" />
            Stato Documenti Ispezione
          </h1>
          <p className="text-slate-500">Verifica completezza documenti per controlli</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={fetchData}>
            <RefreshCw className="w-4 h-4 mr-2" />
            Aggiorna
          </Button>
          <Button onClick={downloadDossierAziendale} className="bg-brand-orange hover:bg-brand-orange/90">
            <Download className="w-4 h-4 mr-2" />
            Dossier Aziendale PDF
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-blue-50 to-cyan-100 dark:from-blue-900/20 dark:to-cyan-900/30">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-blue-600 font-medium">Totale Dipendenti</p>
                <p className="text-3xl font-bold text-blue-700">{data?.totale_dipendenti || 0}</p>
              </div>
              <Users className="w-10 h-10 text-blue-500 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-green-50 to-emerald-100 dark:from-green-900/20 dark:to-emerald-900/30">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-green-600 font-medium">Pronti Ispezione</p>
                <p className="text-3xl font-bold text-green-700">{data?.pronti_ispezione || 0}</p>
              </div>
              <CheckCircle className="w-10 h-10 text-green-500 opacity-50" />
            </div>
            <Progress value={data?.percentuale_pronti || 0} className="mt-2 h-2" />
            <p className="text-xs text-green-600 mt-1">{data?.percentuale_pronti || 0}% e totalit</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-amber-50 to-orange-100 dark:from-amber-900/20 dark:to-orange-900/30">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-amber-600 font-medium">Dokumentet e Skaduara</p>
                <p className="text-3xl font-bold text-amber-700">{data?.totale_documenti_scaduti || 0}</p>
              </div>
              <Clock className="w-10 h-10 text-amber-500 opacity-50" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-red-50 to-rose-100 dark:from-red-900/20 dark:to-rose-900/30">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-red-600 font-medium">Dokumentet që Mungojnë</p>
                <p className="text-3xl font-bold text-red-700">{data?.totale_documenti_mancanti || 0}</p>
              </div>
              <XCircle className="w-10 h-10 text-red-500 opacity-50" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Employee List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-brand-blue" />
            Detajet e Punonjësve
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {data?.dipendenti?.map((dip) => (
              <div 
                key={dip.user_id}
                className={`flex items-center justify-between p-4 rounded-lg border cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 ${
                  dip.status === 'ok' ? 'border-green-200 bg-green-50/50 dark:bg-green-900/10' :
                  dip.status === 'attenzione' ? 'border-amber-200 bg-amber-50/50 dark:bg-amber-900/10' :
                  'border-red-200 bg-red-50/50 dark:bg-red-900/10'
                }`}
                onClick={() => navigate(`/users/${dip.user_id}`)}
                data-testid={`employee-row-${dip.user_id}`}
              >
                <div className="flex items-center gap-4">
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
                    dip.status === 'ok' ? 'bg-green-100 text-green-600' :
                    dip.status === 'attenzione' ? 'bg-amber-100 text-amber-600' :
                    'bg-red-100 text-red-600'
                  }`}>
                    {dip.status === 'ok' ? <CheckCircle className="w-6 h-6" /> :
                     dip.status === 'attenzione' ? <AlertTriangle className="w-6 h-6" /> :
                     <XCircle className="w-6 h-6" />}
                  </div>
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-white">{dip.user_name}</p>
                    <p className="text-sm text-slate-500 capitalize">{dip.role}</p>
                  </div>
                </div>

                <div className="flex items-center gap-6">
                  <div className="text-center">
                    <p className="text-2xl font-bold text-slate-700 dark:text-white">{dip.completezza_pct}%</p>
                    <Progress value={dip.completezza_pct} className="w-20 h-1.5 mt-1" />
                  </div>
                  
                  <div className="flex gap-4 text-sm">
                    {dip.documenti_mancanti > 0 && (
                      <div className="text-center">
                        <p className="text-red-600 font-bold">{dip.documenti_mancanti}</p>
                        <p className="text-xs text-slate-500">Mungojnë</p>
                      </div>
                    )}
                    {dip.documenti_scaduti > 0 && (
                      <div className="text-center">
                        <p className="text-amber-600 font-bold">{dip.documenti_scaduti}</p>
                        <p className="text-xs text-slate-500">Scaduti</p>
                      </div>
                    )}
                  </div>

                  {getStatusBadge(dip.status)}
                  
                  <ChevronRight className="w-5 h-5 text-slate-400" />
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default DocumentiCompletezzaPage;
