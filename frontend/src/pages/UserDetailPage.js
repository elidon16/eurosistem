import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Textarea } from '../components/ui/textarea';
import { 
  ArrowLeft, Users, Mail, Phone, Shield, FileText, Gift, 
  Banknote, Calendar, Plus, Trash2, AlertTriangle, Clock,
  CheckCircle, XCircle, Upload, Download, Euro, AlertCircle,
  Edit, Key, User
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const CATEGORIE_DOCUMENTI = [
  { id: 'documento_identita', label: 'Dokument Identiteti', obbligatorio: true },
  { id: 'passaporto', label: 'Pasaportë', obbligatorio: false },
  { id: 'permesso_soggiorno', label: 'Leje Qëndrimi', obbligatorio: true },
  { id: 'contratto_lavoro', label: 'Kontratë Pune', obbligatorio: true },
  { id: 'visita_medica', label: 'Vizitë Mjekësore', obbligatorio: true },
  { id: 'certificazione_sicurezza', label: 'Kurs Sigurie në Punë', obbligatorio: true },
  { id: 'patente_guida', label: 'Patentë Shoferi', obbligatorio: false },
  { id: 'patente_escavatore', label: 'Patentë Ekskavatori', obbligatorio: false },
  { id: 'patente_gru', label: 'Patentë Vinç', obbligatorio: false },
  { id: 'patente_carrello', label: 'Patentë Ngritësi', obbligatorio: false },
  { id: 'attestato_primo_soccorso', label: 'Çertifikatë Ndihma e Parë', obbligatorio: false },
  { id: 'attestato_antincendio', label: 'Çertifikatë Antizjarr', obbligatorio: false },
  { id: 'tessera_sanitaria', label: 'Kartë Shëndetësore', obbligatorio: true },
  { id: 'codice_fiscale', label: 'NID/Kod Fiskal', obbligatorio: true },
  { id: 'iban_banca', label: 'Koordinatat Bankare IBAN', obbligatorio: false },
  { id: 'altro', label: 'Dokument Tjetër', obbligatorio: false }
];

const TIPI_BONUS = [
  { id: 'premio_produzione', label: 'Çmim Prodhimi' },
  { id: 'bonus_presenza', label: 'Bonus Prezence' },
  { id: 'indennita_trasferta', label: 'Dieta Udhëtimi' },
  { id: 'straordinario', label: 'Orë Shtesë' },
  { id: 'premio_fine_lavoro', label: 'Çmim Përfundimi Pune' },
  { id: 'altro', label: 'Tjetër' }
];

const BANCHE = [
  { id: 'otp', label: 'OTP Bank' },
  { id: 'raiffeisen', label: 'Raiffeisen Bank' },
  { id: 'bkt', label: 'BKT' },
  { id: 'union', label: 'Union Bank' },
  { id: 'credins', label: 'Credins Bank' },
  { id: 'intesa', label: 'Intesa San Paolo' }
];

const UserDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useLanguage();
  
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('info');
  
  // Documents state
  const [documenti, setDocumenti] = useState([]);
  const [completezzaDoc, setCompletezzaDoc] = useState(null);
  const [showDocDialog, setShowDocDialog] = useState(false);
  const [docForm, setDocForm] = useState({
    categoria: 'documento_identita',
    nome_documento: '',
    file_url: '',
    data_scadenza: '',
    note: ''
  });
  
  // Anticipi state
  const [anticipi, setAnticipi] = useState([]);
  const [showAnticipoDialog, setShowAnticipoDialog] = useState(false);
  const [anticipoForm, setAnticipoForm] = useState({
    importo: '',
    valuta: 'EUR',
    metodo_pagamento: 'contanti',
    banca_nome: '',
    note: ''
  });
  
  // Bonus state
  const [bonus, setBonus] = useState([]);
  const [showBonusDialog, setShowBonusDialog] = useState(false);
  const [bonusForm, setBonusForm] = useState({
    tipo_bonus: 'premio_produzione',
    descrizione: '',
    importo: '',
    note: ''
  });
  
  // Cantieri for bonus assignment
  const [cantieri, setCantieri] = useState([]);
  const [selectedCantiere, setSelectedCantiere] = useState('');
  
  // Edit credentials state
  const [showEditCredentialsDialog, setShowEditCredentialsDialog] = useState(false);
  const [credentialsForm, setCredentialsForm] = useState({
    username: '',
    new_password: '',
    confirm_password: ''
  });

  useEffect(() => {
    fetchUser();
    fetchDocumenti();
    fetchAnticipi();
    fetchBonus();
    fetchCantieri();
  }, [id]);

  const fetchUser = async () => {
    try {
      const res = await axios.get(`${API}/users`);
      const foundUser = res.data.find(u => u.id === id);
      if (foundUser) {
        setUser(foundUser);
      } else {
        toast.error('Përdoruesi nuk u gjet');
        navigate('/users');
      }
    } catch (err) {
      console.error('Error:', err);
      toast.error('Gabim në ngarkimin e përdoruesit');
    } finally {
      setLoading(false);
    }
  };

  const fetchDocumenti = async () => {
    try {
      const res = await axios.get(`${API}/documenti-dipendente?user_id=${id}`);
      setDocumenti(res.data);
      // Also fetch completezza
      const compRes = await axios.get(`${API}/documenti/completezza/${id}`);
      setCompletezzaDoc(compRes.data);
    } catch (err) {
      console.error('Error:', err);
    }
  };

  const fetchAnticipi = async () => {
    try {
      const res = await axios.get(`${API}/anticipi?user_id=${id}`);
      setAnticipi(res.data);
    } catch (err) {
      console.error('Error:', err);
    }
  };

  const fetchBonus = async () => {
    try {
      const res = await axios.get(`${API}/bonus?user_id=${id}`);
      setBonus(res.data);
    } catch (err) {
      console.error('Error:', err);
    }
  };

  const fetchCantieri = async () => {
    try {
      const res = await axios.get(`${API}/cantieri`);
      setCantieri(res.data.filter(c => c.status === 'in_progress'));
    } catch (err) {
      console.error('Error:', err);
    }
  };

  // Handle update credentials
  const handleUpdateCredentials = async () => {
    if (!credentialsForm.username) {
      toast.error('Shkruaj emrin e përdoruesit');
      return;
    }
    
    if (credentialsForm.new_password && credentialsForm.new_password !== credentialsForm.confirm_password) {
      toast.error('Fjalëkalimet nuk përputhen');
      return;
    }
    
    if (credentialsForm.new_password && credentialsForm.new_password.length < 6) {
      toast.error('Fjalëkalimi duhet të ketë të paktën 6 karaktere');
      return;
    }
    
    try {
      const payload = {
        username: credentialsForm.username
      };
      
      if (credentialsForm.new_password) {
        payload.password = credentialsForm.new_password;
      }
      
      await axios.put(`${API}/users/${id}/credentials`, payload);
      toast.success('Kredencialet u përditësuan');
      setShowEditCredentialsDialog(false);
      setCredentialsForm({ username: '', new_password: '', confirm_password: '' });
      fetchUser();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  // Document handlers
  const handleCreateDocument = async () => {
    if (!docForm.nome_documento) {
      toast.error('Inserire il nome del documento');
      return;
    }
    try {
      await axios.post(`${API}/documenti-dipendente`, {
        user_id: id,
        ...docForm
      });
      toast.success('Documento aggiunto');
      setShowDocDialog(false);
      setDocForm({ categoria: 'passaporto', nome_documento: '', file_url: '', data_scadenza: '', note: '' });
      fetchDocumenti();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const handleDeleteDocument = async (docId) => {
    if (!window.confirm('Fshi këtë dokument?')) return;
    try {
      await axios.delete(`${API}/documenti-dipendente/${docId}`);
      toast.success('Dokumenti u fshi');
      fetchDocumenti();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  // Anticipo handlers
  const handleCreateAnticipo = async () => {
    if (!anticipoForm.importo || parseFloat(anticipoForm.importo) <= 0) {
      toast.error('Inserire un importo valido');
      return;
    }
    try {
      await axios.post(`${API}/anticipi`, {
        user_id: id,
        importo: parseFloat(anticipoForm.importo),
        valuta: anticipoForm.valuta,
        metodo_pagamento: anticipoForm.metodo_pagamento,
        banca_nome: anticipoForm.metodo_pagamento === 'banca' ? anticipoForm.banca_nome : null,
        note: anticipoForm.note
      });
      toast.success('Anticipo erogato e registrato in cassa');
      setShowAnticipoDialog(false);
      setAnticipoForm({ importo: '', valuta: 'EUR', metodo_pagamento: 'contanti', banca_nome: '', note: '' });
      fetchAnticipi();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  // Bonus handlers  
  const handleCreateBonus = async () => {
    if (!bonusForm.importo || parseFloat(bonusForm.importo) <= 0) {
      toast.error('Inserire un importo valido');
      return;
    }
    try {
      await axios.post(`${API}/bonus`, {
        user_id: id,
        cantiere_id: selectedCantiere && selectedCantiere !== 'none' ? selectedCantiere : null,
        tipo_bonus: bonusForm.tipo_bonus,
        descrizione: bonusForm.descrizione,
        importo: parseFloat(bonusForm.importo),
        note: bonusForm.note
      });
      toast.success('Bonus assegnato');
      setShowBonusDialog(false);
      setBonusForm({ tipo_bonus: 'premio_produzione', descrizione: '', importo: '', note: '' });
      setSelectedCantiere('');
      fetchBonus();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const getRoleBadgeColor = (role) => {
    switch (role) {
      case 'dirigente': return 'bg-amber-500/10 text-amber-600 border-amber-500/30';
      case 'supervisor': return 'bg-purple-500/10 text-purple-500 border-purple-500/30';
      case 'finanze': return 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30';
      case 'capo_cantiere': return 'bg-brand-blue/10 text-brand-blue border-brand-blue/30';
      default: return 'bg-slate-500/10 text-slate-600 border-slate-500/30';
    }
  };

  const getDocumentStatusBadge = (doc) => {
    if (!doc.data_scadenza) return null;
    const today = new Date();
    const scadenza = new Date(doc.data_scadenza);
    const diffDays = Math.ceil((scadenza - today) / (1000 * 60 * 60 * 24));
    
    if (diffDays < 0) {
      return <Badge className="bg-red-500/10 text-red-500 border-red-500/30">Scaduto</Badge>;
    } else if (diffDays <= 30) {
      return <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/30">In scadenza ({diffDays}g)</Badge>;
    }
    return <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30">Valido</Badge>;
  };

  // Calculate totals
  const totaleAnticipiNonRecuperati = anticipi.filter(a => !a.recuperato).reduce((sum, a) => sum + a.importo, 0);
  const totaleBonusNonInclusi = bonus.filter(b => !b.incluso_in_payslip_id).reduce((sum, b) => sum + b.importo, 0);
  const documentiScaduti = documenti.filter(d => d.scaduto).length;
  const documentiInScadenza = documenti.filter(d => {
    if (!d.data_scadenza || d.scaduto) return false;
    const diffDays = Math.ceil((new Date(d.data_scadenza) - new Date()) / (1000 * 60 * 60 * 24));
    return diffDays <= 30 && diffDays >= 0;
  }).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="space-y-6" data-testid="user-detail-page">
      {/* Header */}
      <div className="flex items-center justify-between">
        <Button variant="ghost" onClick={() => navigate('/users')} data-testid="back-to-users-btn">
          <ArrowLeft className="w-4 h-4 mr-2" />
          {t('back')}
        </Button>
        <Button 
          variant="outline" 
          onClick={async () => {
            try {
              const response = await axios.get(`${API}/dossier-ispezione/dipendente/${id}/pdf`, {
                responseType: 'blob'
              });
              const blob = new Blob([response.data], { type: 'application/pdf' });
              const url = window.URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.href = url;
              link.download = `Dossier_${user?.full_name?.replace(/\s/g, '_')}.pdf`;
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
              toast.success('Dosieri u shkarkua');
            } catch (err) {
              toast.error(t('error'));
            }
          }}
          data-testid="download-dossier-btn"
        >
          <Download className="w-4 h-4 mr-2" />
          Dosja e Inspektimit
        </Button>
      </div>

      {/* User Info Card */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row md:items-center gap-6">
            <div className={`w-20 h-20 rounded-sm flex items-center justify-center ${
              user.role === 'supervisor' ? 'bg-purple-500/10' : 
              user.role === 'dirigente' ? 'bg-amber-500/10' :
              user.role === 'capo_cantiere' ? 'bg-brand-blue/10' : 'bg-emerald-500/10'
            }`}>
              {user.role === 'supervisor' || user.role === 'dirigente' ? (
                <Shield className={`w-10 h-10 ${user.role === 'supervisor' ? 'text-purple-500' : 'text-amber-600'}`} />
              ) : (
                <Users className={`w-10 h-10 ${user.role === 'capo_cantiere' ? 'text-brand-blue' : 'text-emerald-500'}`} />
              )}
            </div>
            <div className="flex-1">
              <h1 className="text-2xl font-barlow font-bold text-slate-800 dark:text-white uppercase">
                {user.full_name}
              </h1>
              <p className="text-slate-500">@{user.username}</p>
              <div className="flex flex-wrap items-center gap-3 mt-2">
                <Badge className={getRoleBadgeColor(user.role)}>{t(user.role)}</Badge>
                {!user.active && <Badge variant="secondary">Joaktiv</Badge>}
              </div>
            </div>
            <div className="text-sm space-y-2">
              {user.email && (
                <p className="flex items-center gap-2 text-slate-500">
                  <Mail className="w-4 h-4" />
                  {user.email}
                </p>
              )}
              {user.phone && (
                <p className="flex items-center gap-2 text-slate-500">
                  <Phone className="w-4 h-4" />
                  {user.phone}
                </p>
              )}
              <Button 
                variant="outline" 
                size="sm" 
                className="mt-2"
                onClick={() => {
                  setCredentialsForm({ 
                    username: user.username, 
                    new_password: '', 
                    confirm_password: '' 
                  });
                  setShowEditCredentialsDialog(true);
                }}
                data-testid="edit-credentials-btn"
              >
                <Key className="w-4 h-4 mr-2" />
                Ndrysho Kredencialet
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-sm bg-brand-blue/10 flex items-center justify-center">
                <FileText className="w-5 h-5 text-brand-blue" />
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-800 dark:text-white">{documenti.length}</p>
                <p className="text-xs text-slate-500">Documenti</p>
              </div>
            </div>
            {(documentiScaduti > 0 || documentiInScadenza > 0) && (
              <div className="mt-2 flex gap-2">
                {documentiScaduti > 0 && (
                  <Badge className="bg-red-500/10 text-red-500 text-xs">{documentiScaduti} scaduti</Badge>
                )}
                {documentiInScadenza > 0 && (
                  <Badge className="bg-amber-500/10 text-amber-600 text-xs">{documentiInScadenza} në skadim</Badge>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-sm bg-amber-500/10 flex items-center justify-center">
                <Banknote className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-800 dark:text-white">{anticipi.length}</p>
                <p className="text-xs text-slate-500">Anticipi</p>
              </div>
            </div>
            {totaleAnticipiNonRecuperati > 0 && (
              <p className="mt-2 text-sm text-amber-600">
                Da rikuperuar: {totaleAnticipiNonRecuperati.toFixed(2)}
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-sm bg-emerald-500/10 flex items-center justify-center">
                <Gift className="w-5 h-5 text-emerald-500" />
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-800 dark:text-white">{bonus.length}</p>
                <p className="text-xs text-slate-500">Bonus</p>
              </div>
            </div>
            {totaleBonusNonInclusi > 0 && (
              <p className="mt-2 text-sm text-emerald-600">
                Për t'u përfshirë: {totaleBonusNonInclusi.toFixed(2)}
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-sm bg-purple-500/10 flex items-center justify-center">
                <Euro className="w-5 h-5 text-purple-500" />
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-800 dark:text-white">
                  {(totaleBonusNonInclusi - totaleAnticipiNonRecuperati).toFixed(2)}
                </p>
                <p className="text-xs text-slate-500">Saldo Bonus/Anticipi</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-3 bg-slate-100 dark:bg-slate-800 rounded-sm">
          <TabsTrigger value="documenti" className="rounded-sm" data-testid="tab-documenti">
            <FileText className="w-4 h-4 mr-2" />
            Documenti
          </TabsTrigger>
          <TabsTrigger value="anticipi" className="rounded-sm" data-testid="tab-anticipi">
            <Banknote className="w-4 h-4 mr-2" />
            Anticipi
          </TabsTrigger>
          <TabsTrigger value="bonus" className="rounded-sm" data-testid="tab-bonus">
            <Gift className="w-4 h-4 mr-2" />
            Bonus
          </TabsTrigger>
        </TabsList>

        {/* Documenti Tab */}
        <TabsContent value="documenti" className="mt-4">
          {/* Completezza Card */}
          {completezzaDoc && (
            <Card className={`mb-4 border-2 ${
              completezzaDoc.pronto_ispezione ? 'border-green-300 bg-green-50 dark:bg-green-900/20' :
              completezzaDoc.documenti_scaduti > 0 ? 'border-amber-300 bg-amber-50 dark:bg-amber-900/20' :
              'border-red-300 bg-red-50 dark:bg-red-900/20'
            }`}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className={`w-14 h-14 rounded-full flex items-center justify-center ${
                      completezzaDoc.pronto_ispezione ? 'bg-green-500' :
                      completezzaDoc.documenti_scaduti > 0 ? 'bg-amber-500' : 'bg-red-500'
                    }`}>
                      {completezzaDoc.pronto_ispezione ? (
                        <CheckCircle className="w-7 h-7 text-white" />
                      ) : completezzaDoc.documenti_scaduti > 0 ? (
                        <AlertCircle className="w-7 h-7 text-white" />
                      ) : (
                        <XCircle className="w-7 h-7 text-white" />
                      )}
                    </div>
                    <div>
                      <p className="text-lg font-bold text-slate-800 dark:text-white">
                        Completezza: {completezzaDoc.completezza_percentuale}%
                      </p>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        {completezzaDoc.pronto_ispezione ? '✅ Pronto per ispezione!' :
                         completezzaDoc.documenti_scaduti > 0 ? `⚠️ ${completezzaDoc.documenti_scaduti} documenti scaduti` :
                         `❌ ${completezzaDoc.documenti_mancanti} documenti obbligatori mancanti`}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-slate-500">Validi: {completezzaDoc.documenti_validi}</p>
                    <p className="text-sm text-slate-500">Mancanti: {completezzaDoc.documenti_mancanti}</p>
                    <p className="text-sm text-slate-500">Scaduti: {completezzaDoc.documenti_scaduti}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Documenti Mancanti */}
          {completezzaDoc && completezzaDoc.dettaglio?.filter(d => d.obbligatorio && d.status !== 'valido').length > 0 && (
            <Card className="mb-4 border-amber-200 bg-amber-50/50 dark:bg-amber-900/10">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2 text-amber-700">
                  <AlertCircle className="w-5 h-5" />
                  Dokumentet e Detyrueshme për të Ngarkuar
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {completezzaDoc.dettaglio.filter(d => d.obbligatorio && d.status !== 'valido').map((doc) => (
                    <div 
                      key={doc.categoria_id}
                      className={`flex items-center justify-between p-2 rounded border cursor-pointer hover:bg-amber-100 dark:hover:bg-amber-900/30 ${
                        doc.status === 'scaduto' ? 'border-red-300 bg-red-50 dark:bg-red-900/20' : 'border-amber-200'
                      }`}
                      onClick={() => {
                        setDocForm({ ...docForm, categoria: doc.categoria_id, nome_documento: doc.categoria_nome });
                        setShowDocDialog(true);
                      }}
                    >
                      <div className="flex items-center gap-2">
                        {doc.status === 'scaduto' ? (
                          <Clock className="w-4 h-4 text-red-500" />
                        ) : (
                          <XCircle className="w-4 h-4 text-amber-500" />
                        )}
                        <span className="text-sm font-medium">{doc.categoria_nome}</span>
                      </div>
                      <Badge variant="outline" className={doc.status === 'scaduto' ? 'text-red-600' : 'text-amber-600'}>
                        {doc.status === 'scaduto' ? 'Scaduto' : 'Mancante'}
                      </Badge>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-amber-600 mt-2">
                  💡 Kliko mbi një dokument për ta shtuar shpejt
                </p>
              </CardContent>
            </Card>
          )}

          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-lg">Dokumentet e Ngarkuara ({documenti.length})</CardTitle>
              <Button size="sm" onClick={() => setShowDocDialog(true)} data-testid="add-document-btn">
                <Plus className="w-4 h-4 mr-2" />
                {t('add')}
              </Button>
            </CardHeader>
            <CardContent>
              {documenti.length === 0 ? (
                <div className="text-center py-8 text-slate-500">
                  <FileText className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>Asnjë dokument i ngarkuar</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {documenti.map((doc) => (
                    <div 
                      key={doc.id}
                      className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-sm border border-slate-200 dark:border-slate-700"
                    >
                      <div className="flex items-center gap-3">
                        <FileText className="w-5 h-5 text-brand-blue" />
                        <div>
                          <p className="font-medium text-slate-800 dark:text-white">{doc.nome_documento}</p>
                          <p className="text-sm text-slate-500">
                            {CATEGORIE_DOCUMENTI.find(c => c.id === doc.categoria)?.label || doc.categoria}
                            {doc.data_scadenza && ` - Skadon: ${new Date(doc.data_scadenza).toLocaleDateString('sq-AL')}`}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {getDocumentStatusBadge(doc)}
                        <Button size="sm" variant="ghost" onClick={() => handleDeleteDocument(doc.id)}>
                          <Trash2 className="w-4 h-4 text-red-500" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Anticipi Tab */}
        <TabsContent value="anticipi" className="mt-4">
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-lg">Paradhëniet e Pagës</CardTitle>
              <Button size="sm" onClick={() => setShowAnticipoDialog(true)} data-testid="add-anticipo-btn">
                <Plus className="w-4 h-4 mr-2" />
                Jep Paradhënie
              </Button>
            </CardHeader>
            <CardContent>
              {anticipi.length === 0 ? (
                <div className="text-center py-8 text-slate-500">
                  <Banknote className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>Asnjë paradhënie e dhënë</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {anticipi.map((ant) => (
                    <div 
                      key={ant.id}
                      className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-sm border border-slate-200 dark:border-slate-700"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-sm flex items-center justify-center ${ant.recuperato ? 'bg-emerald-500/10' : 'bg-amber-500/10'}`}>
                          {ant.recuperato ? (
                            <CheckCircle className="w-5 h-5 text-emerald-500" />
                          ) : (
                            <Clock className="w-5 h-5 text-amber-600" />
                          )}
                        </div>
                        <div>
                          <p className="font-bold text-slate-800 dark:text-white">
                            {ant.importo.toFixed(2)} {ant.valuta}
                          </p>
                          <p className="text-sm text-slate-500">
                            {new Date(ant.data_erogazione).toLocaleDateString('sq-AL')} - {ant.metodo_pagamento === 'banca' ? `Bankë: ${ant.banca_nome}` : 'Cash'}
                          </p>
                          {ant.note && <p className="text-xs text-slate-400">{ant.note}</p>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {ant.recuperato ? (
                          <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/30">I rikuperuar</Badge>
                        ) : (
                          <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/30">Për t'u rikuperuar</Badge>
                        )}
                        {ant.confermato_dipendente && (
                          <Badge className="bg-brand-blue/10 text-brand-blue border-brand-blue/30">I konfirmuar</Badge>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Bonus Tab */}
        <TabsContent value="bonus" className="mt-4">
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-lg">Bonuset dhe Çmimet</CardTitle>
              <Button size="sm" onClick={() => setShowBonusDialog(true)} data-testid="add-bonus-btn">
                <Plus className="w-4 h-4 mr-2" />
                Cakto Bonus
              </Button>
            </CardHeader>
            <CardContent>
              {bonus.length === 0 ? (
                <div className="text-center py-8 text-slate-500">
                  <Gift className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>Asnjë bonus i caktuar</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {bonus.map((b) => (
                    <div 
                      key={b.id}
                      className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-sm border border-slate-200 dark:border-slate-700"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-sm flex items-center justify-center ${b.incluso_in_payslip_id ? 'bg-emerald-500/10' : 'bg-purple-500/10'}`}>
                          <Gift className={`w-5 h-5 ${b.incluso_in_payslip_id ? 'text-emerald-500' : 'text-purple-500'}`} />
                        </div>
                        <div>
                          <p className="font-bold text-slate-800 dark:text-white">
                            {b.importo.toFixed(2)} EUR
                          </p>
                          <p className="text-sm text-slate-500">
                            {TIPI_BONUS.find(t => t.id === b.tipo_bonus)?.label || b.tipo_bonus}
                            {b.cantiere_name && ` - ${b.cantiere_name}`}
                          </p>
                          {b.descrizione && <p className="text-xs text-slate-400">{b.descrizione}</p>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-slate-500">{new Date(b.data).toLocaleDateString('sq-AL')}</span>
                        {b.incluso_in_payslip_id ? (
                          <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/30">In busta paga</Badge>
                        ) : (
                          <Badge className="bg-purple-500/10 text-purple-500 border-purple-500/30">Për t'u përfshirë</Badge>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Dialog: Dokument i Ri */}
      <Dialog open={showDocDialog} onOpenChange={setShowDocDialog}>
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Shto Dokument</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Kategoria *</Label>
              <Select value={docForm.categoria} onValueChange={(v) => setDocForm({...docForm, categoria: v})}>
                <SelectTrigger data-testid="doc-categoria-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIE_DOCUMENTI.map(cat => (
                    <SelectItem key={cat.id} value={cat.id}>{cat.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Emri i Dokumentit *</Label>
              <Input 
                value={docForm.nome_documento}
                onChange={(e) => setDocForm({...docForm, nome_documento: e.target.value})}
                placeholder="p.sh. Pasaportë Filan Fisteku"
                data-testid="doc-nome-input"
              />
            </div>
            <div>
              <Label>Data e Skadimit</Label>
              <Input 
                type="date"
                value={docForm.data_scadenza}
                onChange={(e) => setDocForm({...docForm, data_scadenza: e.target.value})}
                data-testid="doc-scadenza-input"
              />
            </div>
            <div>
              <Label>{t('notes')}</Label>
              <Textarea 
                value={docForm.note}
                onChange={(e) => setDocForm({...docForm, note: e.target.value})}
                placeholder={t('optional_notes')}
                rows={2}
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={() => setShowDocDialog(false)}>{t('cancel')}</Button>
              <Button onClick={handleCreateDocument} className="bg-brand-blue hover:bg-brand-blue/90" data-testid="save-document-btn">
                {t('save')}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog: Paradhënie e Re */}
      <Dialog open={showAnticipoDialog} onOpenChange={setShowAnticipoDialog}>
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Jep Paradhënie Page</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Shuma *</Label>
                <Input 
                  type="number"
                  step="0.01"
                  value={anticipoForm.importo}
                  onChange={(e) => setAnticipoForm({...anticipoForm, importo: e.target.value})}
                  placeholder="0.00"
                  data-testid="anticipo-importo-input"
                />
              </div>
              <div>
                <Label>Valuta</Label>
                <Select value={anticipoForm.valuta} onValueChange={(v) => setAnticipoForm({...anticipoForm, valuta: v})}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EUR">EUR</SelectItem>
                    <SelectItem value="LEK">LEK</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>Metoda e Pagesës *</Label>
              <Select value={anticipoForm.metodo_pagamento} onValueChange={(v) => setAnticipoForm({...anticipoForm, metodo_pagamento: v})}>
                <SelectTrigger data-testid="anticipo-metodo-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="contanti">Cash</SelectItem>
                  <SelectItem value="banca">Transfertë Bankare</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {anticipoForm.metodo_pagamento === 'banca' && (
              <div>
                <Label>Banka *</Label>
                <Select value={anticipoForm.banca_nome} onValueChange={(v) => setAnticipoForm({...anticipoForm, banca_nome: v})}>
                  <SelectTrigger>
                    <SelectValue placeholder={t('select_bank')} />
                  </SelectTrigger>
                  <SelectContent>
                    {BANCHE.map(b => (
                      <SelectItem key={b.id} value={b.label}>{b.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div>
              <Label>{t('notes')}</Label>
              <Textarea 
                value={anticipoForm.note}
                onChange={(e) => setAnticipoForm({...anticipoForm, note: e.target.value})}
                placeholder={t('optional_notes')}
                rows={2}
              />
            </div>
            <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-sm p-3">
              <p className="text-sm text-amber-700 dark:text-amber-400">
                <AlertTriangle className="w-4 h-4 inline mr-1" />
                Paradhënia do të regjistrohet automatikisht si dalje në Arkë dhe do të rikuperohet në fletëpagën e ardhshme.
              </p>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={() => setShowAnticipoDialog(false)}>{t('cancel')}</Button>
              <Button onClick={handleCreateAnticipo} className="bg-amber-600 hover:bg-amber-600/90" data-testid="save-anticipo-btn">
                Jep Paradhënie
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog: Bonus i Ri */}
      <Dialog open={showBonusDialog} onOpenChange={setShowBonusDialog}>
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Cakto Bonus</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Lloji i Bonusit *</Label>
              <Select value={bonusForm.tipo_bonus} onValueChange={(v) => setBonusForm({...bonusForm, tipo_bonus: v})}>
                <SelectTrigger data-testid="bonus-tipo-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIPI_BONUS.map(t => (
                    <SelectItem key={t.id} value={t.id}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Shuma *</Label>
              <Input 
                type="number"
                step="0.01"
                value={bonusForm.importo}
                onChange={(e) => setBonusForm({...bonusForm, importo: e.target.value})}
                placeholder="0.00"
                data-testid="bonus-importo-input"
              />
            </div>
            <div>
              <Label>Kantieri (opsional)</Label>
              <Select value={selectedCantiere} onValueChange={setSelectedCantiere}>
                <SelectTrigger data-testid="bonus-cantiere-select">
                  <SelectValue placeholder="Asnjë kantier specifik" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Asnjë</SelectItem>
                  {cantieri.map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t('description')}</Label>
              <Textarea 
                value={bonusForm.descrizione}
                onChange={(e) => setBonusForm({...bonusForm, descrizione: e.target.value})}
                placeholder="Përshkrimi i bonusit..."
                rows={2}
              />
            </div>
            <div>
              <Label>{t('notes')}</Label>
              <Textarea 
                value={bonusForm.note}
                onChange={(e) => setBonusForm({...bonusForm, note: e.target.value})}
                placeholder={t('optional_notes')}
                rows={2}
              />
            </div>
            <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-sm p-3">
              <p className="text-sm text-emerald-700 dark:text-emerald-400">
                <Gift className="w-4 h-4 inline mr-1" />
                Bonusi do të përfshihet automatikisht në fletëpagën e ardhshme të punonjësit.
              </p>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={() => setShowBonusDialog(false)}>{t('cancel')}</Button>
              <Button onClick={handleCreateBonus} className="bg-emerald-600 hover:bg-emerald-600/90" data-testid="save-bonus-btn">
                Cakto Bonus
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      
      {/* Dialog: Ndrysho Kredencialet */}
      <Dialog open={showEditCredentialsDialog} onOpenChange={setShowEditCredentialsDialog}>
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Key className="w-5 h-5" />
              Ndrysho Kredencialet
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div>
              <Label>Emri i Përdoruesit *</Label>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input 
                  value={credentialsForm.username}
                  onChange={(e) => setCredentialsForm({...credentialsForm, username: e.target.value})}
                  placeholder="username"
                  className="pl-10"
                  data-testid="edit-username-input"
                />
              </div>
            </div>
            
            <div className="border-t border-slate-200 dark:border-slate-700 pt-4">
              <p className="text-sm text-slate-500 mb-3">
                Lër bosh nëse nuk dëshiron të ndryshosh fjalëkalimin
              </p>
              
              <div className="space-y-3">
                <div>
                  <Label>Fjalëkalimi i Ri</Label>
                  <div className="relative">
                    <Key className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <Input 
                      type="password"
                      value={credentialsForm.new_password}
                      onChange={(e) => setCredentialsForm({...credentialsForm, new_password: e.target.value})}
                      placeholder="••••••••"
                      className="pl-10"
                      data-testid="edit-password-input"
                    />
                  </div>
                </div>
                
                <div>
                  <Label>Konfirmo Fjalëkalimin</Label>
                  <div className="relative">
                    <Key className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <Input 
                      type="password"
                      value={credentialsForm.confirm_password}
                      onChange={(e) => setCredentialsForm({...credentialsForm, confirm_password: e.target.value})}
                      placeholder="••••••••"
                      className="pl-10"
                      data-testid="edit-confirm-password-input"
                    />
                  </div>
                </div>
              </div>
            </div>
            
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={() => setShowEditCredentialsDialog(false)}>
                {t('cancel')}
              </Button>
              <Button onClick={handleUpdateCredentials} className="bg-brand-blue hover:bg-brand-blue/90" data-testid="save-credentials-btn">
                Ruaj Ndryshimet
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default UserDetailPage;
