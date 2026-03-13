import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useParams, useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { Progress } from '../components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { Calendar } from '../components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '../components/ui/popover';
import { 
  Building2, ArrowLeft, MapPin, Users, Phone, Calendar as CalendarIcon,
  Euro, TrendingUp, Package, Clock, Plus, Camera, AlertTriangle,
  Check, X, FileText, Upload, Trash2, Download, FolderOpen, Image, File, Receipt, Truck, FileSignature, Edit
} from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { it } from 'date-fns/locale';
import DDASectionComponent from '../components/DDASectionComponent';
import VariantiSectionComponent from '../components/VariantiSectionComponent';
import { PhotoUploader, DocumentUploader, PhotoGallery, DocumentList } from '../components/CloudinaryUpload';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const CantiereDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const { user, isSupervisor, isCapoCantiere, isDirigente, isFinanze, isOperaio } = useAuth();
  
  const [cantiere, setCantiere] = useState(null);
  const [avanzamenti, setAvanzamenti] = useState([]);
  const [materiali, setMateriali] = useState([]);
  const [materialiRicevuti, setMaterialiRicevuti] = useState([]);
  const [presenze, setPresenze] = useState([]);
  const [operai, setOperai] = useState([]);
  const [documenti, setDocumenti] = useState([]);
  const [cantiereMedia, setCantiereMedia] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Dialog states
  const [showAvanzamentoDialog, setShowAvanzamentoDialog] = useState(false);
  const [showMaterialeDialog, setShowMaterialeDialog] = useState(false);
  const [showPresenzaDialog, setShowPresenzaDialog] = useState(false);
  const [showDocumentoDialog, setShowDocumentoDialog] = useState(false);
  const [showEditCantiereDialog, setShowEditCantiereDialog] = useState(false);
  
  // Edit Cantiere form
  const [editForm, setEditForm] = useState({
    name: '',
    address: '',
    client_name: '',
    client_phone: '',
    capo_cantiere_id: '',
    start_date: '',
    estimated_end_date: '',
    budget: '',
    description: '',
    status: ''
  });
  const [capiCantiere, setCapiCantiere] = useState([]);
  const [savingCantiere, setSavingCantiere] = useState(false);
  
  // Avanzamento form
  const [avanzamentoDesc, setAvanzamentoDesc] = useState('');
  const [avanzamentoProgress, setAvanzamentoProgress] = useState('');
  const [avanzamentoNotes, setAvanzamentoNotes] = useState('');
  const [avanzamentoPhotos, setAvanzamentoPhotos] = useState([]);
  
  // Materiale form
  const [materialeNome, setMaterialeNome] = useState('');
  const [materialeQty, setMaterialeQty] = useState('');
  const [materialeUnit, setMaterialeUnit] = useState('pz');
  const [materialeUrgency, setMaterialeUrgency] = useState('normale');
  const [materialeNotes, setMaterialeNotes] = useState('');
  
  // Presenza form
  const [presenzaOperaio, setPresenzaOperaio] = useState('');
  const [presenzaDate, setPresenzaDate] = useState(new Date());
  const [presenzaHours, setPresenzaHours] = useState('8');
  
  // Operaio self-registration form
  const [showOperaioPresenzaDialog, setShowOperaioPresenzaDialog] = useState(false);
  const [operaioPresenzaDate, setOperaioPresenzaDate] = useState(new Date());
  const [operaioPresenzaHours, setOperaioPresenzaHours] = useState('8');
  const [operaioPresenzaNotes, setOperaioPresenzaNotes] = useState('');
  const [operaioWasPresent, setOperaioWasPresent] = useState(true);
  
  // Documento form
  const [documentoCategory, setDocumentoCategory] = useState('');
  const [documentoFile, setDocumentoFile] = useState(null);
  const [documentoUploading, setDocumentoUploading] = useState(false);
  
  // Genera Bozza Fattura
  const [showGeneraBozzaDialog, setShowGeneraBozzaDialog] = useState(false);
  const [bozzaClientName, setBozzaClientName] = useState('');
  const [bozzaClientAddress, setBozzaClientAddress] = useState('');
  const [bozzaClientVat, setBozzaClientVat] = useState('');
  const [bozzaIsSituazione, setBozzaIsSituazione] = useState(false);
  const [bozzaNotes, setBozzaNotes] = useState('');
  const [generatingBozza, setGeneratingBozza] = useState(false);
  
  // Preventivo state
  const [showPreventivoDialog, setShowPreventivoDialog] = useState(false);
  const [preventivoItems, setPreventivoItems] = useState([]);
  const [newPreventivoItem, setNewPreventivoItem] = useState({ description: '', quantity: 1, unit_price: 0, unit: 'pz' });
  const [products, setProducts] = useState([]);
  const [uploadingPreventivo, setUploadingPreventivo] = useState(false);
  const [showUploadResult, setShowUploadResult] = useState(false);
  const [uploadedItems, setUploadedItems] = useState([]);
  
  // Permissions based on role
  const canViewPrices = isDirigente || isFinanze || isSupervisor; // Capo cantiere e operaio NON vedono prezzi
  const canUploadDocuments = isDirigente || isFinanze || isSupervisor || isCapoCantiere;
  const canEditPreventivo = isDirigente || isFinanze;
  const canViewAllTabs = isDirigente || isFinanze || isSupervisor || isCapoCantiere;
  // Operaio vede solo: Presenze, Materiali Mancanti, Documenti

  useEffect(() => {
    fetchData();
  }, [id]);

  const fetchData = async () => {
    try {
      const [cantiereRes, avanzamentiRes, materialiRes, presenzeRes, usersRes, documentiRes, materialiRicevutiRes] = await Promise.all([
        axios.get(`${API}/cantieri/${id}`),
        axios.get(`${API}/avanzamenti?cantiere_id=${id}`),
        axios.get(`${API}/materiali?cantiere_id=${id}`),
        axios.get(`${API}/presenze?cantiere_id=${id}`),
        axios.get(`${API}/users?role=operaio`),
        axios.get(`${API}/documenti?cantiere_id=${id}`),
        axios.get(`${API}/cantiere-materiali/${id}`)
      ]);
      
      setCantiere(cantiereRes.data);
      setAvanzamenti(avanzamentiRes.data);
      setMateriali(materialiRes.data);
      setMaterialiRicevuti(materialiRicevutiRes.data || []);
      setPresenze(presenzeRes.data);
      setOperai(usersRes.data);
      setDocumenti(documentiRes.data || []);
      
      // Load media from cantiere
      if (cantiereRes.data.media) {
        setCantiereMedia(cantiereRes.data.media || []);
      }
      
      // Load preventivo items
      if (cantiereRes.data.preventivo_items) {
        setPreventivoItems(cantiereRes.data.preventivo_items);
      }
      
      // Load products for preventivo selection
      try {
        const productsRes = await axios.get(`${API}/prodotti`);
        setProducts(productsRes.data || []);
      } catch (e) {
        console.log('Products not loaded');
      }
    } catch (err) {
      console.error('Error:', err);
      if (err.response?.status === 401) {
        toast.error('Sessione scaduta, effettua nuovamente il login');
      } else if (err.response?.status === 404) {
        toast.error(t('site_not_found'));
      } else {
        toast.error(t('load_error'));
      }
    } finally {
      setLoading(false);
    }
  };

  // Open edit cantiere dialog
  const openEditCantiereDialog = async () => {
    // Load capi cantiere for dropdown
    try {
      const res = await axios.get(`${API}/users?role=capo_cantiere`);
      setCapiCantiere(res.data || []);
    } catch (e) {
      console.log('Could not load capi cantiere');
    }
    
    // Populate form with current values
    setEditForm({
      name: cantiere.name,
      address: cantiere.address,
      client_name: cantiere.client_name,
      client_phone: cantiere.client_phone,
      capo_cantiere_id: cantiere.capo_cantiere_id,
      start_date: cantiere.start_date ? cantiere.start_date.split('T')[0] : '',
      estimated_end_date: cantiere.estimated_end_date ? cantiere.estimated_end_date.split('T')[0] : '',
      budget: cantiere.budget,
      description: cantiere.description,
      status: cantiere.status
    });
    setShowEditCantiereDialog(true);
  };

  // Save cantiere changes
  const saveCantiereChanges = async () => {
    if (!editForm.name || !editForm.address || !editForm.client_name) {
      toast.error('Compila i campi obbligatori');
      return;
    }
    
    setSavingCantiere(true);
    try {
      await axios.put(`${API}/cantieri/${id}`, {
        ...editForm,
        budget: editForm.budget ? parseFloat(editForm.budget) : null
      });
      toast.success('Cantiere aggiornato');
      setShowEditCantiereDialog(false);
      fetchData();
    } catch (err) {
      toast.error((t('error_saving')));
    } finally {
      setSavingCantiere(false);
    }
  };

  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files);
    for (const file of files) {
      const formData = new FormData();
      formData.append('file', file);
      try {
        const res = await axios.post(`${API}/avanzamenti/upload-photo`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        setAvanzamentoPhotos(prev => [...prev, res.data.photo]);
      } catch (err) {
        toast.error(t('upload_photo_error'));
      }
    }
  };

  const submitAvanzamento = async () => {
    if (!avanzamentoDesc || !avanzamentoProgress) {
      toast.error(t('fill_desc_percentage'));
      return;
    }
    try {
      await axios.post(`${API}/avanzamenti`, {
        cantiere_id: id,
        description: avanzamentoDesc,
        progress_percentage: parseInt(avanzamentoProgress),
        notes: avanzamentoNotes,
        photos: avanzamentoPhotos
      });
      toast.success(t('avanzamento_registered'));
      setShowAvanzamentoDialog(false);
      setAvanzamentoDesc('');
      setAvanzamentoProgress('');
      setAvanzamentoNotes('');
      setAvanzamentoPhotos([]);
      fetchData();
    } catch (err) {
      toast.error(t('error_generic'));
    }
  };

  const submitMateriale = async () => {
    if (!materialeNome || !materialeQty) {
      toast.error(t('fill_name_qty'));
      return;
    }
    try {
      await axios.post(`${API}/materiali`, {
        cantiere_id: id,
        product_name: materialeNome,
        quantity: parseFloat(materialeQty),
        unit: materialeUnit,
        urgency: materialeUrgency,
        notes: materialeNotes,
        is_missing: true
      });
      toast.success(t('material_request_sent'));
      setShowMaterialeDialog(false);
      setMaterialeNome('');
      setMaterialeQty('');
      setMaterialeNotes('');
      fetchData();
    } catch (err) {
      toast.error(t('error_generic'));
    }
  };

  const submitPresenza = async () => {
    if (!presenzaOperaio || !presenzaDate) {
      toast.error(t('select_worker_date'));
      return;
    }
    try {
      await axios.post(`${API}/presenze`, {
        cantiere_id: id,
        operaio_id: presenzaOperaio,
        date: format(presenzaDate, 'yyyy-MM-dd'),
        hours_worked: parseFloat(presenzaHours)
      });
      toast.success(t('presenza_registered'));
      setShowPresenzaDialog(false);
      setPresenzaOperaio('');
      setPresenzaHours('8');
      fetchData();
    } catch (err) {
      toast.error(t('error_generic'));
    }
  };

  const updateMaterialeStatus = async (materialeId, status) => {
    try {
      await axios.put(`${API}/materiali/${materialeId}/status?status=${status}`);
      toast.success(t('status_updated'));
      fetchData();
    } catch (err) {
      toast.error(t('error_generic'));
    }
  };

  // Preventivo functions
  const addPreventivoItem = () => {
    if (!newPreventivoItem.description) {
      toast.error(t('fill_required_fields'));
      return;
    }
    setPreventivoItems([...preventivoItems, { ...newPreventivoItem }]);
    setNewPreventivoItem({ description: '', quantity: 1, unit_price: 0, unit: 'pz' });
  };

  const removePreventivoItem = (index) => {
    setPreventivoItems(preventivoItems.filter((_, i) => i !== index));
  };

  const savePreventivoItems = async () => {
    try {
      const total = preventivoItems.reduce((sum, item) => sum + (item.quantity * item.unit_price), 0);
      await axios.put(`${API}/cantieri/${id}/preventivo`, {
        preventivo_items: preventivoItems,
        preventivo_total: total
      });
      toast.success(t('saved_successfully'));
      setShowPreventivoDialog(false);
      fetchData();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const preventivoTotal = preventivoItems.reduce((sum, item) => sum + (item.quantity * item.unit_price), 0);

  // Genera Bozza Fattura dai materiali ricevuti
  const generaBozzaFattura = async () => {
    // Filter only uninvoiced materials
    const materialiDaFatturare = materialiRicevuti.filter(m => !m.invoiced);
    
    if (materialiDaFatturare.length === 0) {
      toast.error(t('no_materials_to_invoice'));
      return;
    }
    
    setGeneratingBozza(true);
    try {
      const res = await axios.post(`${API}/cantieri/${id}/genera-bozza-fattura`, {
        client_name: bozzaClientName || cantiere?.client_name,
        client_address: bozzaClientAddress,
        client_vat: bozzaClientVat,
        is_situazione: bozzaIsSituazione,
        notes: bozzaNotes
      });
      
      toast.success(`${t('draft_created')}: ${res.data.number}${bozzaIsSituazione ? ` (SAL ${res.data.situazione_number})` : ''}`);
      setShowGeneraBozzaDialog(false);
      
      // Reset form
      setBozzaClientName('');
      setBozzaClientAddress('');
      setBozzaClientVat('');
      setBozzaIsSituazione(false);
      setBozzaNotes('');
      
      // Refresh data
      fetchData();
      
      // Navigate to invoices page
      navigate('/invoices');
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    } finally {
      setGeneratingBozza(false);
    }
  };

  // Upload preventivo from file
  const handlePreventivoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    const validTypes = ['.pdf', '.xlsx', '.xls'];
    const ext = file.name.toLowerCase().substring(file.name.lastIndexOf('.'));
    if (!validTypes.includes(ext)) {
      toast.error(t('invalid_file_type') + ' (PDF, Excel)');
      return;
    }
    
    setUploadingPreventivo(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      
      const res = await axios.post(`${API}/cantieri/${id}/preventivo/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      
      toast.success(`${res.data.items_found} ${t('items_found')}`);
      setUploadedItems(res.data.items || []);
      setShowUploadResult(true);
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    } finally {
      setUploadingPreventivo(false);
      e.target.value = '';
    }
  };

  // Apply uploaded items to preventivo
  const applyUploadedItems = (replaceAll = false) => {
    if (replaceAll) {
      setPreventivoItems(uploadedItems);
    } else {
      setPreventivoItems([...preventivoItems, ...uploadedItems]);
    }
    setShowUploadResult(false);
    setUploadedItems([]);
    toast.success(t('items_added'));
  };

  // Document functions
  const handleDocumentoUpload = async () => {
    if (!documentoFile || !documentoCategory) {
      toast.error(t('fill_required_fields'));
      return;
    }
    
    setDocumentoUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', documentoFile);
      formData.append('cantiere_id', id);
      formData.append('category', documentoCategory);
      
      await axios.post(`${API}/documenti/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      
      toast.success(t('document_uploaded'));
      setShowDocumentoDialog(false);
      setDocumentoFile(null);
      setDocumentoCategory('');
      fetchData();
    } catch (err) {
      console.error('Upload error:', err);
      toast.error(t('upload_photo_error'));
    } finally {
      setDocumentoUploading(false);
    }
  };

  // Conferma presenza
  const confirmPresenza = async (presenzaId) => {
    try {
      await axios.put(`${API}/presenze/${presenzaId}/confirm`);
      toast.success(t('hours_confirmed'));
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  // Operaio registra le proprie ore
  const submitOperaioPresenza = async () => {
    try {
      await axios.post(`${API}/operaio/presenza`, {
        cantiere_id: id,
        date: format(operaioPresenzaDate, 'yyyy-MM-dd'),
        hours_worked: parseFloat(operaioPresenzaHours) || 8,
        was_present: operaioWasPresent,
        notes: operaioPresenzaNotes
      });
      toast.success(t('hours_registered'));
      setShowOperaioPresenzaDialog(false);
      setOperaioPresenzaHours('8');
      setOperaioPresenzaNotes('');
      setOperaioWasPresent(true);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || t('error'));
    }
  };

  const handleDeleteDocumento = async (documentId) => {
    if (!window.confirm(t('delete_document_confirm'))) return;
    
    try {
      await axios.delete(`${API}/documenti/${documentId}`);
      toast.success(t('status_updated'));
      fetchData();
    } catch (err) {
      toast.error(t('error_generic'));
    }
  };

  const getFileIcon = (filename) => {
    const ext = filename.split('.').pop().toLowerCase();
    if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) return <Image className="w-5 h-5" />;
    if (['pdf'].includes(ext)) return <FileText className="w-5 h-5 text-red-500" />;
    if (['dwg', 'dxf'].includes(ext)) return <File className="w-5 h-5 text-blue-500" />;
    return <File className="w-5 h-5" />;
  };

  const getCategoryLabel = (category) => {
    const labels = {
      'preventivi': t('preventivi'),
      'contratti': t('contratti'),
      'foto_cantiere': t('foto_cantiere'),
      'disegni_tecnici': t('disegni_tecnici'),
      'altri': t('altri_documenti')
    };
    return labels[category] || category;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }

  if (!cantiere) {
    return <div className="text-center py-12">{t('site_not_found')}</div>;
  }

  return (
    <div className="space-y-6 overflow-x-hidden" data-testid="cantiere-detail-page">
      {/* Back Button and Actions */}
      <div className="flex items-center justify-between">
        <Button variant="ghost" onClick={() => navigate('/cantieri')} className="mb-4">
          <ArrowLeft className="w-4 h-4 mr-2" />
          {t('back')}
        </Button>
        <Button 
          variant="outline" 
          onClick={async () => {
            try {
              const response = await axios.get(`${API}/dossier-ispezione/cantiere/${id}/pdf`, {
                responseType: 'blob'
              });
              const blob = new Blob([response.data], { type: 'application/pdf' });
              const url = window.URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.href = url;
              link.download = `Dossier_Cantiere_${cantiere?.name?.replace(/\s/g, '_')}.pdf`;
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
              toast.success('Dosieri u shkarkua');
            } catch (err) {
              toast.error((t('error_generic')));
            }
          }}
          data-testid="download-dossier-cantiere-btn"
        >
          <Download className="w-4 h-4 mr-2" />
          Dosja e Inspektimit
        </Button>
      </div>

      {/* Header Card */}
      <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
        <CardContent className="p-6">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="w-16 h-16 bg-brand-blue/10 rounded-sm flex items-center justify-center">
                <Building2 className="w-8 h-8 text-brand-blue" />
              </div>
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <h1 className="font-barlow text-2xl font-bold text-slate-800 dark:text-white uppercase">
                    {cantiere.name}
                  </h1>
                  <Badge variant={cantiere.status === 'attivo' ? 'default' : 'secondary'}>
                    {cantiere.status}
                  </Badge>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-sm text-slate-500">
                  <span className="flex items-center gap-2">
                    <MapPin className="w-4 h-4" />
                    {cantiere.address}
                  </span>
                  <span className="flex items-center gap-2">
                    <Users className="w-4 h-4" />
                    {cantiere.client_name}
                  </span>
                  {cantiere.client_phone && (
                    <span className="flex items-center gap-2">
                      <Phone className="w-4 h-4" />
                      {cantiere.client_phone}
                    </span>
                  )}
                  {cantiere.capo_cantiere_name && (
                    <span className="flex items-center gap-2 text-brand-blue">
                      <Users className="w-4 h-4" />
                      {t('capo_prefix')}: {cantiere.capo_cantiere_name}
                    </span>
                  )}
                  {cantiere.start_date && (
                    <span className="flex items-center gap-2">
                      <CalendarIcon className="w-4 h-4" />
                      {t('start_prefix')}: {new Date(cantiere.start_date).toLocaleDateString()}
                    </span>
                  )}
                  {cantiere.budget && (
                    <span className="flex items-center gap-2">
                      <Euro className="w-4 h-4" />
                      {t('budget_prefix')}: €{cantiere.budget.toLocaleString()}
                    </span>
                  )}
                </div>
              </div>
            </div>
            
            <div className="flex flex-col items-end gap-4">
              {/* Edit Button */}
              {(isDirigente || isSupervisor) && (
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={openEditCantiereDialog}
                  data-testid="edit-cantiere-btn"
                >
                  <Edit className="w-4 h-4 mr-2" />
                  {t('edit')}
                </Button>
              )}
              
              <div className="lg:w-64">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-slate-500 uppercase">{t('progress')}</span>
                  <span className="font-mono text-2xl font-bold text-brand-blue">{cantiere.progress}%</span>
                </div>
                <Progress value={cantiere.progress} className="h-3" />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Edit Cantiere Dialog */}
      <Dialog open={showEditCantiereDialog} onOpenChange={setShowEditCantiereDialog}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-barlow uppercase">Ndrysho Kantierin</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>{t('cantiere_name')} *</Label>
                <Input
                  value={editForm.name}
                  onChange={(e) => setEditForm({...editForm, name: e.target.value})}
                  data-testid="edit-cantiere-name"
                />
              </div>
              <div>
                <Label>{t('status')}</Label>
                <Select value={editForm.status} onValueChange={(v) => setEditForm({...editForm, status: v})}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="attivo">{t('active')}</SelectItem>
                    <SelectItem value="in_pausa">{t('paused')}</SelectItem>
                    <SelectItem value="completato">{t('completed')}</SelectItem>
                    <SelectItem value="chiuso">{t('closed')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            
            <div>
              <Label>{t('address')} *</Label>
              <Input
                value={editForm.address}
                onChange={(e) => setEditForm({...editForm, address: e.target.value})}
              />
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>{t('client_name')} *</Label>
                <Input
                  value={editForm.client_name}
                  onChange={(e) => setEditForm({...editForm, client_name: e.target.value})}
                />
              </div>
              <div>
                <Label>{t('client_phone')}</Label>
                <Input
                  value={editForm.client_phone}
                  onChange={(e) => setEditForm({...editForm, client_phone: e.target.value})}
                />
              </div>
            </div>
            
            <div>
              <Label>{t('capo_cantiere')}</Label>
              <Select value={editForm.capo_cantiere_id} onValueChange={(v) => setEditForm({...editForm, capo_cantiere_id: v})}>
                <SelectTrigger>
                  <SelectValue placeholder={t('select')} />
                </SelectTrigger>
                <SelectContent>
                  {capiCantiere.map((u) => (
                    <SelectItem key={u.id} value={u.id}>{u.full_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label>{t('start_date')}</Label>
                <Input
                  type="date"
                  value={editForm.start_date}
                  onChange={(e) => setEditForm({...editForm, start_date: e.target.value})}
                />
              </div>
              <div>
                <Label>{t('end_date')}</Label>
                <Input
                  type="date"
                  value={editForm.estimated_end_date}
                  onChange={(e) => setEditForm({...editForm, estimated_end_date: e.target.value})}
                />
              </div>
            </div>
            
            <div>
              <Label>{t('budget')} (€)</Label>
              <Input
                type="number"
                value={editForm.budget}
                onChange={(e) => setEditForm({...editForm, budget: e.target.value})}
              />
            </div>
            
            <div>
              <Label>{t('description')}</Label>
              <Textarea
                value={editForm.description}
                onChange={(e) => setEditForm({...editForm, description: e.target.value})}
                rows={3}
              />
            </div>
            
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setShowEditCantiereDialog(false)}>
                {t('cancel')}
              </Button>
              <Button onClick={saveCantiereChanges} disabled={savingCantiere}>
                {savingCantiere ? (t('saving')) : (t('save'))}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Preventivo Card */}
      {(isDirigente || isFinanze || isSupervisor) && (
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-emerald-500/10 rounded-sm flex items-center justify-center">
                  <Receipt className="w-5 h-5 text-emerald-500" />
                </div>
                <div>
                  <h3 className="font-barlow text-lg font-bold text-slate-800 dark:text-white uppercase">
                    {t('preventivo')}
                  </h3>
                  <p className="text-sm text-slate-500">{preventivoItems.length} artikuj</p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <p className="text-sm text-slate-500">{t('estimated_total')}</p>
                  <p className="font-mono text-2xl font-bold text-emerald-500">
                    €{preventivoTotal.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
                  </p>
                </div>
                {canEditPreventivo && (
                  <Dialog open={showPreventivoDialog} onOpenChange={setShowPreventivoDialog}>
                    <DialogTrigger asChild>
                      <Button variant="outline" data-testid="edit-preventivo-btn">
                        <Plus className="w-4 h-4 mr-2" />
                        {t('edit')}
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                      <DialogHeader>
                        <DialogTitle className="font-barlow uppercase">{t('preventivo_items')}</DialogTitle>
                      </DialogHeader>
                      <div className="space-y-4 pt-4">
                        {/* Upload from file */}
                        <div className="p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-sm">
                          <div className="flex items-center justify-between">
                            <div>
                              <h4 className="font-medium text-blue-700 dark:text-blue-400">{t('import_from_file')}</h4>
                              <p className="text-sm text-blue-600 dark:text-blue-500">PDF, Excel (.xlsx)</p>
                            </div>
                            <label className="cursor-pointer">
                              <input
                                type="file"
                                accept=".pdf,.xlsx,.xls"
                                onChange={handlePreventivoUpload}
                                className="hidden"
                                disabled={uploadingPreventivo}
                              />
                              <Button 
                                type="button" 
                                variant="outline"
                                className="border-blue-300 text-blue-700 hover:bg-blue-100"
                                disabled={uploadingPreventivo}
                                asChild
                              >
                                <span>
                                  {uploadingPreventivo ? (
                                    <div className="animate-spin w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full mr-2" />
                                  ) : (
                                    <Upload className="w-4 h-4 mr-2" />
                                  )}
                                  {t('upload_file')}
                                </span>
                              </Button>
                            </label>
                          </div>
                        </div>

                        {/* Add new item */}
                        <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-sm space-y-3">
                          <Label className="text-sm font-medium">{t('add_preventivo_item')}</Label>
                          <div className="grid grid-cols-12 gap-2">
                            <div className="col-span-5">
                              <Select 
                                value={newPreventivoItem.description}
                                onValueChange={(v) => {
                                  const product = products.find(p => p.name === v);
                                  setNewPreventivoItem({
                                    ...newPreventivoItem,
                                    description: v,
                                    unit_price: product?.cost_price || 0,
                                    unit: product?.unit
                                  });
                                }}
                              >
                                <SelectTrigger>
                                  <SelectValue placeholder={t('select_product')} />
                                </SelectTrigger>
                                <SelectContent>
                                  {products.map((p) => (
                                    <SelectItem key={p.id} value={p.name}>{p.name} - €{p.cost_price}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="col-span-2">
                              <Input
                                type="number"
                                placeholder={t('quantity')}
                                value={newPreventivoItem.quantity}
                                onChange={(e) => setNewPreventivoItem({...newPreventivoItem, quantity: parseFloat(e.target.value) || 1})}
                              />
                            </div>
                            <div className="col-span-2">
                              <Input
                                type="number"
                                step="0.01"
                                placeholder={t('price')}
                                value={newPreventivoItem.unit_price}
                                onChange={(e) => setNewPreventivoItem({...newPreventivoItem, unit_price: parseFloat(e.target.value) || 0})}
                              />
                            </div>
                            <div className="col-span-2">
                              <span className="flex items-center h-10 text-sm text-slate-500">
                                €{(newPreventivoItem.quantity * newPreventivoItem.unit_price).toFixed(2)}
                              </span>
                            </div>
                            <div className="col-span-1">
                              <Button type="button" size="sm" onClick={addPreventivoItem}>
                                <Plus className="w-4 h-4" />
                              </Button>
                            </div>
                          </div>
                        </div>

                        {/* Items list */}
                        <div className="space-y-2">
                          {preventivoItems.map((item, index) => (
                            <div key={index} className="flex items-center justify-between p-3 bg-white dark:bg-slate-900 border rounded-sm">
                              <div className="flex-1">
                                <p className="font-medium">{item.description}</p>
                                <p className="text-sm text-slate-500">
                                  {item.quantity} {item.unit} × €{item.unit_price.toFixed(2)}
                                </p>
                              </div>
                              <div className="flex items-center gap-3">
                                <span className="font-mono font-bold">€{(item.quantity * item.unit_price).toFixed(2)}</span>
                                <Button size="sm" variant="ghost" className="text-red-500" onClick={() => removePreventivoItem(index)}>
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            </div>
                          ))}
                          {preventivoItems.length === 0 && (
                            <p className="text-center text-slate-500 py-4">{t('no_items')}</p>
                          )}
                        </div>

                        {/* Total and Save */}
                        <div className="flex items-center justify-between pt-4 border-t">
                          <div>
                            <p className="text-sm text-slate-500">{t('estimated_total')}</p>
                            <p className="font-mono text-xl font-bold text-emerald-500">
                              €{preventivoTotal.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
                            </p>
                          </div>
                          <Button onClick={savePreventivoItems} className="bg-emerald-500 hover:bg-emerald-600">
                            {t('save')}
                          </Button>
                        </div>
                      </div>
                    </DialogContent>
                  </Dialog>
                )}
              </div>
            </div>

            {/* Preventivo items preview */}
            {preventivoItems.length > 0 && (
              <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {preventivoItems.slice(0, 4).map((item, index) => (
                    <div key={index} className="p-2 bg-slate-50 dark:bg-slate-800 rounded text-sm">
                      <p className="font-medium truncate">{item.description}</p>
                      <p className="text-slate-500">{item.quantity} × €{item.unit_price}</p>
                    </div>
                  ))}
                  {preventivoItems.length > 4 && (
                    <div className="p-2 bg-slate-50 dark:bg-slate-800 rounded text-sm flex items-center justify-center">
                      <span className="text-slate-500">+{preventivoItems.length - 4} altri</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Upload Results Dialog */}
            <Dialog open={showUploadResult} onOpenChange={setShowUploadResult}>
              <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle className="font-barlow uppercase flex items-center gap-2">
                    <FileText className="w-5 h-5 text-emerald-500" />
                    {t('import_results')}
                  </DialogTitle>
                </DialogHeader>
                <div className="space-y-4 pt-4">
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-900/20 rounded-sm text-emerald-700 dark:text-emerald-400">
                    {uploadedItems.length} {t('items_found')}. {t('review_before_save')}
                  </div>

                  {/* Uploaded items table */}
                  <div className="border rounded-sm overflow-hidden max-h-60 overflow-y-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0">
                        <tr>
                          <th className="px-3 py-2 text-left">{t('description')}</th>
                          <th className="px-3 py-2 text-right">{t('quantity')}</th>
                          <th className="px-3 py-2 text-right">{t('price')}</th>
                          <th className="px-3 py-2 text-right">{t('total')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {uploadedItems.map((item, idx) => (
                          <tr key={idx} className="border-t">
                            <td className="px-3 py-2 truncate max-w-[200px]">{item.description}</td>
                            <td className="px-3 py-2 text-right font-mono">{item.quantity}</td>
                            <td className="px-3 py-2 text-right font-mono">€{item.unit_price?.toFixed(2)}</td>
                            <td className="px-3 py-2 text-right font-mono font-bold">
                              €{(item.quantity * item.unit_price).toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-slate-50 dark:bg-slate-800">
                        <tr className="border-t-2">
                          <td colSpan="3" className="px-3 py-2 text-right font-bold">{t('total')}:</td>
                          <td className="px-3 py-2 text-right font-mono font-bold text-emerald-600">
                            €{uploadedItems.reduce((sum, i) => sum + i.quantity * i.unit_price, 0).toFixed(2)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  <div className="flex justify-end gap-3 pt-4 border-t">
                    <Button variant="outline" onClick={() => setShowUploadResult(false)}>
                      {t('cancel')}
                    </Button>
                    {preventivoItems.length > 0 && (
                      <Button variant="outline" onClick={() => applyUploadedItems(false)}>
                        <Plus className="w-4 h-4 mr-2" />
                        {t('add_to_existing')}
                      </Button>
                    )}
                    <Button className="bg-emerald-500 hover:bg-emerald-600" onClick={() => applyUploadedItems(true)}>
                      <Check className="w-4 h-4 mr-2" />
                      {preventivoItems.length > 0 ? t('replace_all') : t('apply')}
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </CardContent>
        </Card>
      )}

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Avanzamento - Solo Supervisor/Capo Cantiere */}
        {(isSupervisor || isCapoCantiere) && (
          <Dialog open={showAvanzamentoDialog} onOpenChange={setShowAvanzamentoDialog}>
            <DialogTrigger asChild>
              <Button className="h-auto py-4 bg-brand-blue hover:bg-brand-blue/90 font-barlow uppercase tracking-wide" data-testid="add-avanzamento-btn">
                <TrendingUp className="w-5 h-5 mr-2" />
                {t('new_progress')}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="font-barlow uppercase">{t('new_progress')}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div>
                  <Label>{t('description')} *</Label>
                  <Textarea
                    value={avanzamentoDesc}
                    onChange={(e) => setAvanzamentoDesc(e.target.value)}
                    placeholder={t('progress_desc_ph')}
                    data-testid="avanzamento-desc-input"
                  />
                </div>
                <div>
                  <Label>{t('progress_percentage')} *</Label>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    value={avanzamentoProgress}
                    onChange={(e) => setAvanzamentoProgress(e.target.value)}
                    placeholder="0-100"
                    data-testid="avanzamento-progress-input"
                  />
                </div>
                <div>
                  <Label>{t('photos')}</Label>
                  <div className="flex flex-wrap gap-2 mb-2">
                    {avanzamentoPhotos.map((p, i) => (
                      <img key={i} src={p} alt="" className="w-20 h-20 object-cover rounded-sm border" />
                    ))}
                  </div>
                  <Input type="file" accept="image/*" multiple onChange={handlePhotoUpload} />
                </div>
                <div>
                  <Label>{t('notes')}</Label>
                  <Textarea
                    value={avanzamentoNotes}
                    onChange={(e) => setAvanzamentoNotes(e.target.value)}
                    placeholder={t('additional_notes_ph')}
                  />
                </div>
                <Button onClick={submitAvanzamento} className="w-full bg-brand-blue" data-testid="submit-avanzamento-btn">
                  {t('save')}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}

        {/* Materiale Mancante - Visibile a TUTTI */}
        <Dialog open={showMaterialeDialog} onOpenChange={setShowMaterialeDialog}>
          <DialogTrigger asChild>
            <Button variant="outline" className="h-auto py-4 border-amber-500 text-amber-500 hover:bg-amber-500/10 font-barlow uppercase tracking-wide" data-testid="add-material-btn">
              <Package className="w-5 h-5 mr-2" />
              {t('material_request')}
            </Button>
          </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle className="font-barlow uppercase">{t('material_request')}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div>
                  <Label>{t('product_name')} *</Label>
                  <Input
                    value={materialeNome}
                    onChange={(e) => setMaterialeNome(e.target.value)}
                    placeholder={t('material_name_ph')}
                    data-testid="materiale-nome-input"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>{t('quantity')} *</Label>
                    <Input
                      type="number"
                      value={materialeQty}
                      onChange={(e) => setMaterialeQty(e.target.value)}
                      placeholder="0"
                      data-testid="materiale-qty-input"
                    />
                  </div>
                  <div>
                    <Label>{t('unit')}</Label>
                    <Select value={materialeUnit} onValueChange={setMaterialeUnit}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pz">pz</SelectItem>
                        <SelectItem value="m">m</SelectItem>
                        <SelectItem value="kg">kg</SelectItem>
                        <SelectItem value="rotolo">rotolo</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label>{t('urgency')}</Label>
                  <Select value={materialeUrgency} onValueChange={setMaterialeUrgency}>
                    <SelectTrigger data-testid="materiale-urgency-select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="normale">{t('normal')}</SelectItem>
                      <SelectItem value="urgente">{t('urgent')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>{t('notes')}</Label>
                  <Textarea
                    value={materialeNotes}
                    onChange={(e) => setMaterialeNotes(e.target.value)}
                    placeholder={t('notes_ph')}
                  />
                </div>
                <Button onClick={submitMateriale} className="w-full bg-amber-500 hover:bg-amber-600" data-testid="submit-materiale-btn">
                  {t('save')}
                </Button>
              </div>
            </DialogContent>
          </Dialog>

        {/* Presenza - Solo Supervisor/Capo Cantiere */}
        {(isSupervisor || isCapoCantiere) && (
          <Dialog open={showPresenzaDialog} onOpenChange={setShowPresenzaDialog}>
            <DialogTrigger asChild>
              <Button variant="outline" className="h-auto py-4 border-emerald-500 text-emerald-500 hover:bg-emerald-500/10 font-barlow uppercase tracking-wide" data-testid="add-presenza-btn">
                <Clock className="w-5 h-5 mr-2" />
                {t('presenze')}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle className="font-barlow uppercase">{t('register_presenza')}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div>
                  <Label>{t('worker')} *</Label>
                  <Select value={presenzaOperaio} onValueChange={setPresenzaOperaio}>
                    <SelectTrigger data-testid="presenza-operaio-select">
                      <SelectValue placeholder={t('select_worker')} />
                    </SelectTrigger>
                    <SelectContent>
                      {operai.map((o) => (
                        <SelectItem key={o.id} value={o.id}>{o.full_name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>{t('date')} *</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="w-full justify-start text-left font-normal">
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {presenzaDate ? format(presenzaDate, 'PPP', { locale: it }) : t('select_date')}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar
                        mode="single"
                        selected={presenzaDate}
                        onSelect={setPresenzaDate}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                </div>
                <div>
                  <Label>{t('hours_worked')}</Label>
                  <Input
                    type="number"
                    min="0"
                    max="24"
                    step="0.5"
                    value={presenzaHours}
                    onChange={(e) => setPresenzaHours(e.target.value)}
                    data-testid="presenza-hours-input"
                  />
                </div>
                <Button onClick={submitPresenza} className="w-full bg-emerald-500 hover:bg-emerald-600" data-testid="submit-presenza-btn">
                  {t('save')}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
        
        {/* Registra Ore - Solo per OPERAIO */}
        {isOperaio && (
          <Dialog open={showOperaioPresenzaDialog} onOpenChange={setShowOperaioPresenzaDialog}>
            <DialogTrigger asChild>
              <Button variant="outline" className="h-auto py-4 border-emerald-500 text-emerald-500 hover:bg-emerald-500/10 font-barlow uppercase tracking-wide" data-testid="register-hours-btn">
                <Clock className="w-5 h-5 mr-2" />
                {t('register_hours')}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle className="font-barlow uppercase">{t('register_hours')}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div>
                  <Label>{t('date')} *</Label>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="w-full justify-start text-left font-normal">
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {operaioPresenzaDate ? format(operaioPresenzaDate, 'PPP', { locale: it }) : t('select_date')}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0">
                      <Calendar
                        mode="single"
                        selected={operaioPresenzaDate}
                        onSelect={setOperaioPresenzaDate}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                </div>
                <div>
                  <Label>{t('hours_worked')}</Label>
                  <Input
                    type="number"
                    min="0"
                    max="24"
                    step="0.5"
                    value={operaioPresenzaHours}
                    onChange={(e) => setOperaioPresenzaHours(e.target.value)}
                    data-testid="operaio-hours-input"
                  />
                </div>
                <div>
                  <Label>{t('notes')}</Label>
                  <Textarea
                    value={operaioPresenzaNotes}
                    onChange={(e) => setOperaioPresenzaNotes(e.target.value)}
                    placeholder={t('notes_placeholder')}
                    rows={2}
                  />
                </div>
                <Button onClick={submitOperaioPresenza} className="w-full bg-emerald-500 hover:bg-emerald-600" data-testid="submit-operaio-presenza-btn">
                  {t('save')}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Tabs */}
      <Tabs defaultValue={isOperaio ? "presenze" : "avanzamenti"} className="w-full">
        <div className="overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0">
          <TabsList className={`inline-flex w-max md:grid md:w-full ${isOperaio ? 'md:grid-cols-4' : 'md:grid-cols-8'} gap-1`}>
            {!isOperaio && (
              <>
                <TabsTrigger value="avanzamenti" className="font-barlow uppercase text-xs whitespace-nowrap px-3">{t('avanzamenti_tab')}</TabsTrigger>
                <TabsTrigger value="ricevuti" className="font-barlow uppercase text-xs whitespace-nowrap px-3">{t('received_materials')}</TabsTrigger>
                <TabsTrigger value="varianti" className="font-barlow uppercase text-xs whitespace-nowrap px-3">
                  <FileSignature className="w-3 h-3 mr-1" />
                  Varianti
                </TabsTrigger>
                <TabsTrigger value="dda" className="font-barlow uppercase text-xs whitespace-nowrap px-3">
                  <Truck className="w-3 h-3 mr-1" />
                  DDA
                </TabsTrigger>
              </>
            )}
            <TabsTrigger value="presenze" className="font-barlow uppercase text-xs whitespace-nowrap px-3">{t('presenze_tab')}</TabsTrigger>
            <TabsTrigger value="materiali" className="font-barlow uppercase text-xs whitespace-nowrap px-3">{t('missing_materials')}</TabsTrigger>
            <TabsTrigger value="foto" className="font-barlow uppercase text-xs whitespace-nowrap px-3">
              <Camera className="w-3 h-3 mr-1" />
              FOTO
            </TabsTrigger>
            <TabsTrigger value="documenti" className="font-barlow uppercase text-xs whitespace-nowrap px-3">{t('documents')}</TabsTrigger>
          </TabsList>
        </div>
        
        {/* Tab Avanzamenti - Non visibile per Operaio */}
        {!isOperaio && (
        <TabsContent value="avanzamenti" className="mt-4">
          <div className="space-y-4">
            {avanzamenti.length > 0 ? (
              avanzamenti.map((a) => (
                <Card key={a.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <p className="font-manrope font-medium text-slate-800 dark:text-white">{a.description}</p>
                        <p className="text-xs text-slate-500 mt-1">
                          {a.created_by_name} - {new Date(a.created_at).toLocaleString()}
                        </p>
                      </div>
                      <Badge className="bg-brand-blue">{a.progress_percentage}%</Badge>
                    </div>
                    {a.photos && a.photos.length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-3">
                        {a.photos.map((p, i) => (
                          <img key={i} src={p} alt="" className="w-24 h-24 object-cover rounded-sm border" />
                        ))}
                      </div>
                    )}
                    {a.notes && (
                      <p className="text-sm text-slate-500 mt-3 p-2 bg-slate-50 dark:bg-slate-800 rounded">{a.notes}</p>
                    )}
                  </CardContent>
                </Card>
              ))
            ) : (
              <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
                <CardContent className="p-8 text-center">
                  <TrendingUp className="w-12 h-12 mx-auto text-slate-300 mb-2" />
                  <p className="text-slate-500">{t('no_avanzamenti')}</p>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>
        )}
        
        {/* Tab Materiali Ricevuti - Non visibile per Operaio */}
        {!isOperaio && (
        <TabsContent value="ricevuti" className="mt-4">
          <div className="space-y-4">
            {/* Summary with Generate Draft Button */}
            {materialiRicevuti.length > 0 && (
              <Card className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20 border-green-200 dark:border-green-800">
                <CardContent className="p-4">
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="p-2 bg-green-100 dark:bg-green-800 rounded-lg">
                      <Receipt className="w-6 h-6 text-green-600 dark:text-green-400" />
                    </div>
                    <div>
                      <p className="text-sm text-green-700 dark:text-green-300">{t('received_from_purchases')}</p>
                      <p className="text-2xl font-bold text-green-800 dark:text-green-200">
                        {materialiRicevuti.length} {t('items')}
                        <span className="text-sm font-normal ml-2">
                          ({materialiRicevuti.filter(m => !m.invoiced).length} {t('to_invoice')})
                        </span>
                      </p>
                    </div>
                    {canViewPrices && (
                    <div className="ml-auto text-right">
                      <p className="text-sm text-green-700 dark:text-green-300">{t('total_value')}</p>
                      <p className="text-xl font-bold text-green-800 dark:text-green-200">
                        €{materialiRicevuti.reduce((sum, m) => sum + (m.quantity * m.unit_price), 0).toFixed(2)}
                      </p>
                    </div>
                    )}
                  </div>
                  
                  {/* Generate Draft Invoice Button */}
                  {(isDirigente || isFinanze) && materialiRicevuti.filter(m => !m.invoiced).length > 0 && (
                    <div className="mt-4 pt-4 border-t border-green-200 dark:border-green-700">
                      <Button 
                        onClick={() => {
                          setBozzaClientName(cantiere?.client_name);
                          setShowGeneraBozzaDialog(true);
                        }}
                        className="w-full bg-amber-500 hover:bg-amber-600 text-white"
                        data-testid="generate-draft-invoice-btn"
                      >
                        <FileText className="w-4 h-4 mr-2" />
                        {t('generate_draft_invoice')}
                        <Badge className="ml-2 bg-amber-600">{materialiRicevuti.filter(m => !m.invoiced).length}</Badge>
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
            
            {/* Items List */}
            {materialiRicevuti.length > 0 ? (
              <div className="grid gap-3">
                {materialiRicevuti.map((m) => (
                  <Card key={m.id} className={`bg-white dark:bg-slate-900 border rounded-sm ${m.invoiced ? 'border-green-300 dark:border-green-700 opacity-70' : 'border-slate-200 dark:border-slate-800'}`}>
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <p className="font-manrope font-medium text-slate-800 dark:text-white">{m.description}</p>
                            {m.invoiced && (
                              <Badge className="bg-green-500 text-white text-xs">
                                <Check className="w-3 h-3 mr-1" />
                                {t('invoiced')}
                              </Badge>
                            )}
                            {m.code && (
                              <Badge variant="outline" className="text-xs">{m.code}</Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-4 mt-1 text-sm text-slate-500">
                            <span className="flex items-center gap-1">
                              <Package className="w-3 h-3" />
                              {m.quantity} {m.unit}
                            </span>
                            {canViewPrices && (
                            <span className="flex items-center gap-1">
                              <Euro className="w-3 h-3" />
                              €{m.unit_price?.toFixed(2)}/{m.unit}
                            </span>
                            )}
                            {m.fornitore_name && (
                              <span className="text-slate-400">
                                {t('from')}: {m.fornitore_name}
                              </span>
                            )}
                          </div>
                        </div>
                        {canViewPrices ? (
                        <div className="text-right">
                          <p className="font-semibold text-slate-800 dark:text-white">
                            €{(m.quantity * m.unit_price).toFixed(2)}
                          </p>
                          <p className="text-xs text-slate-400">
                            {new Date(m.created_at).toLocaleDateString()}
                          </p>
                        </div>
                        ) : (
                        <div className="text-right">
                          <p className="text-xs text-slate-400">
                            {new Date(m.created_at).toLocaleDateString()}
                          </p>
                        </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
                <CardContent className="p-8 text-center">
                  <Receipt className="w-12 h-12 mx-auto text-slate-300 mb-2" />
                  <p className="text-slate-500">{t('no_received_materials')}</p>
                  <p className="text-sm text-slate-400 mt-1">{t('add_from_purchase_invoices')}</p>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>
        )}
        
        {/* Tab Varianti (Lavori Extra) - Non visibile per Operaio */}
        {!isOperaio && (
        <TabsContent value="varianti" className="mt-4">
          <VariantiSectionComponent 
            cantiereId={id}
            cantiereName={cantiere?.name}
            canEdit={isDirigente || isSupervisor || isCapoCantiere}
          />
        </TabsContent>
        )}
        
        {/* Tab DDA (Diario Digitale Avanzato) - Non visibile per Operaio */}
        {!isOperaio && (
        <TabsContent value="dda" className="mt-4">
          <DDASectionComponent 
            cantiereId={id} 
            canEdit={isDirigente || isSupervisor || isCapoCantiere}
          />
        </TabsContent>
        )}
        
        {/* Tab Materiali Mancanti - Visibile a TUTTI */}
        <TabsContent value="materiali" className="mt-4">
          <div className="space-y-4">
            {materiali.length > 0 ? (
              materiali.map((m) => (
                <Card key={m.id} className={`bg-white dark:bg-slate-900 border rounded-sm ${m.is_missing && m.status === 'pending' ? 'border-amber-500/50' : 'border-slate-200 dark:border-slate-800'}`}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <p className="font-manrope font-medium text-slate-800 dark:text-white">{m.product_name}</p>
                          {m.urgency === 'urgente' && (
                            <Badge variant="destructive" className="text-xs">
                              <AlertTriangle className="w-3 h-3 mr-1" />
                              {t('urgent')}
                            </Badge>
                          )}
                          {m.urgency === 'alta' && (
                            <Badge className="bg-orange-500 text-xs">{t('high')}</Badge>
                          )}
                        </div>
                        <p className="text-sm text-slate-500">
                          {m.quantity} {m.unit} - {t('requested_by')} {m.requested_by_name}
                        </p>
                        {m.notes && (
                          <p className="text-xs text-slate-400 mt-1 italic">"{m.notes}"</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={m.status === 'delivered' ? 'default' : m.status === 'ordered' ? 'outline' : 'secondary'}>
                          {m.status === 'pending' ? t('in_waiting') : 
                           m.status === 'ordered' ? t('ordered') :
                           m.status === 'delivered' ? t('consegnato') : m.status}
                        </Badge>
                        {(isDirigente || isSupervisor || isFinanze) && m.status === 'pending' && (
                          <Button size="sm" variant="outline" onClick={() => updateMaterialeStatus(m.id, 'ordered')}>
                            <Package className="w-4 h-4 mr-1" />
                            {t('mark_ordered')}
                          </Button>
                        )}
                        {(isDirigente || isSupervisor || isFinanze) && m.status === 'ordered' && (
                          <Button size="sm" className="bg-green-600 hover:bg-green-700" onClick={() => updateMaterialeStatus(m.id, 'delivered')}>
                            <Check className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            ) : (
              <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
                <CardContent className="p-8 text-center">
                  <Package className="w-12 h-12 mx-auto text-slate-300 mb-2" />
                  <p className="text-slate-500">{t('no_missing_materials')}</p>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>
        
        {/* Tab Presenze - Visibile a TUTTI */}
        <TabsContent value="presenze" className="mt-4">
          <div className="space-y-4">
            {presenze.length > 0 ? (
              presenze.map((p) => (
                <Card key={p.id} className={`bg-white dark:bg-slate-900 border rounded-sm ${p.needs_confirmation && !p.confirmed ? 'border-amber-500' : 'border-slate-200 dark:border-slate-800'}`}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-manrope font-medium text-slate-800 dark:text-white">{p.operaio_name}</p>
                        <p className="text-sm text-slate-500">{new Date(p.date).toLocaleDateString()}</p>
                        {p.needs_confirmation && !p.confirmed && p.assigned_hours && (
                          <p className="text-xs text-amber-600 mt-1">
                            {t('assigned_hours')}: {p.assigned_hours}h
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <Badge className={p.needs_confirmation && !p.confirmed ? 'bg-amber-500' : 'bg-brand-blue'}>{p.hours_worked}h</Badge>
                          <p className="text-xs text-slate-400 mt-1">
                            {p.confirmed ? (
                              <span className="text-green-600">{t('confirmed')}</span>
                            ) : p.needs_confirmation ? (
                              <span className="text-amber-600">{t('to_confirm')}</span>
                            ) : (
                              t('pending')
                            )}
                          </p>
                          {p.confirmed && p.confirmed_by_name && (
                            <p className="text-xs text-slate-400">
                              {t('by')} {p.confirmed_by_name}
                            </p>
                          )}
                        </div>
                        {/* Butoni Konfirmo - vetëm për ata që mund të konfirmojnë */}
                        {p.needs_confirmation && !p.confirmed && (isDirigente || isSupervisor || isFinanze || isCapoCantiere) && (
                          <Button
                            size="sm"
                            className="bg-green-600 hover:bg-green-700"
                            onClick={() => confirmPresenza(p.id)}
                          >
                            <Check className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            ) : (
              <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
                <CardContent className="p-8 text-center">
                  <Clock className="w-12 h-12 mx-auto text-slate-300 mb-2" />
                  <p className="text-slate-500">{t('no_presenze')}</p>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        {/* FOTO Tab - Gallery */}
        <TabsContent value="foto" className="mt-4">
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader className="flex flex-row items-center justify-between py-3">
              <CardTitle className="font-barlow uppercase text-base flex items-center gap-2">
                <Camera className="w-4 h-4" />
                Galeria e Fotove
              </CardTitle>
              {canUploadDocuments && (
                <PhotoUploader
                  entityType="cantiere"
                  entityId={id}
                  folder={`cantieri/${id}`}
                  onUploadComplete={fetchData}
                  buttonText="Ngarko Foto"
                />
              )}
            </CardHeader>
            <CardContent>
              <PhotoGallery 
                photos={cantiereMedia.filter(m => m.type === 'photo' || !m.type)} 
                onDelete={async (photo) => {
                  if (!window.confirm('A jeni i sigurtë që doni të fshini këtë foto?')) return;
                  try {
                    // Find the upload record
                    const uploadsRes = await axios.get(`${API}/cloudinary/media/cantiere/${id}`);
                    const upload = uploadsRes.data.find(u => u.public_id === photo.public_id);
                    if (upload) {
                      await axios.delete(`${API}/cloudinary/media/${upload.id}`);
                      toast.success('Foto u fshi me sukses');
                      fetchData();
                    }
                  } catch (err) {
                    toast.error('Gabim gjatë fshirjes së fotos');
                  }
                }}
                canDelete={isDirigente || isSupervisor}
              />
            </CardContent>
          </Card>
          
          {/* Document Upload Section */}
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 mt-4">
            <CardHeader className="flex flex-row items-center justify-between py-3">
              <CardTitle className="font-barlow uppercase text-base flex items-center gap-2">
                <FileText className="w-4 h-4" />
                Dokumentet e Kantierit
              </CardTitle>
              {canUploadDocuments && (
                <DocumentUploader
                  entityType="cantiere"
                  entityId={id}
                  folder={`documenti/cantieri/${id}`}
                  fileType="document"
                  onUploadComplete={fetchData}
                  buttonText="Ngarko Dokument"
                />
              )}
            </CardHeader>
            <CardContent>
              <DocumentList 
                documents={cantiereMedia.filter(m => m.type === 'document')} 
                onDelete={async (doc) => {
                  if (!window.confirm('A jeni i sigurtë që doni të fshini këtë dokument?')) return;
                  try {
                    const uploadsRes = await axios.get(`${API}/cloudinary/media/cantiere/${id}`);
                    const upload = uploadsRes.data.find(u => u.public_id === doc.public_id);
                    if (upload) {
                      await axios.delete(`${API}/cloudinary/media/${upload.id}`);
                      toast.success('Dokumenti u fshi me sukses');
                      fetchData();
                    }
                  } catch (err) {
                    toast.error('Gabim gjatë fshirjes së dokumentit');
                  }
                }}
                canDelete={isDirigente || isSupervisor}
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* Documenti Tab */}
        <TabsContent value="documenti" className="mt-4">
          <div className="space-y-4">
            {/* Upload Button */}
            {canUploadDocuments && (
              <Dialog open={showDocumentoDialog} onOpenChange={setShowDocumentoDialog}>
                <DialogTrigger asChild>
                  <Button className="bg-brand-blue hover:bg-brand-blue/90" data-testid="upload-document-btn">
                    <Upload className="w-4 h-4 mr-2" />
                    {t('upload_document')}
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle className="font-barlow uppercase">{t('upload_document')}</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div>
                      <Label>{t('document_category')}</Label>
                      <Select value={documentoCategory} onValueChange={setDocumentoCategory}>
                        <SelectTrigger data-testid="document-category-select">
                          <SelectValue placeholder={t('select_category')} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="preventivi">{t('preventivi')}</SelectItem>
                          <SelectItem value="contratti">{t('contratti')}</SelectItem>
                          <SelectItem value="foto_cantiere">{t('foto_cantiere')}</SelectItem>
                          <SelectItem value="disegni_tecnici">{t('disegni_tecnici')}</SelectItem>
                          <SelectItem value="altri">{t('altri_documenti')}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>{t('file_name')}</Label>
                      <Input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,.gif,.webp,.dwg,.dxf,.doc,.docx,.xls,.xlsx"
                        onChange={(e) => setDocumentoFile(e.target.files[0])}
                        className="cursor-pointer"
                        data-testid="document-file-input"
                      />
                      <p className="text-xs text-slate-500 mt-1">
                        PDF, Immagini, DWG, DXF, Word, Excel
                      </p>
                    </div>
                    <Button 
                      onClick={handleDocumentoUpload} 
                      disabled={documentoUploading}
                      className="w-full bg-brand-blue hover:bg-brand-blue/90"
                      data-testid="submit-document-btn"
                    >
                      {documentoUploading ? (
                        <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                      ) : (
                        <>
                          <Upload className="w-4 h-4 mr-2" />
                          {t('upload_document')}
                        </>
                      )}
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            )}

            {/* Documents List by Category */}
            {['preventivi', 'contratti', 'foto_cantiere', 'disegni_tecnici', 'altri'].map(category => {
              const categoryDocs = documenti.filter(d => d.category === category);
              if (categoryDocs.length === 0) return null;
              
              return (
                <Card key={category} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
                  <CardHeader className="pb-2">
                    <CardTitle className="font-barlow text-sm uppercase tracking-tight flex items-center gap-2">
                      <FolderOpen className="w-4 h-4 text-brand-blue" />
                      {getCategoryLabel(category)}
                      <Badge variant="secondary" className="ml-auto">{categoryDocs.length}</Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {categoryDocs.map(doc => (
                        <div key={doc.id} className="flex items-center justify-between py-3">
                          <div className="flex items-center gap-3">
                            {getFileIcon(doc.filename)}
                            <div>
                              <p className="font-manrope font-medium text-sm text-slate-800 dark:text-white">
                                {doc.filename}
                              </p>
                              <p className="text-xs text-slate-500">
                                {doc.uploaded_by_name} - {new Date(doc.uploaded_at).toLocaleDateString()}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button 
                              size="sm" 
                              variant="ghost"
                              onClick={() => window.open(doc.file_url, '_blank')}
                              data-testid={`download-doc-${doc.id}`}
                            >
                              <Download className="w-4 h-4" />
                            </Button>
                            {canUploadDocuments && (
                              <Button 
                                size="sm" 
                                variant="ghost"
                                className="text-red-500 hover:text-red-600"
                                onClick={() => handleDeleteDocumento(doc.id)}
                                data-testid={`delete-doc-${doc.id}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              );
            })}

            {documenti.length === 0 && (
              <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
                <CardContent className="p-8 text-center">
                  <FileText className="w-12 h-12 mx-auto text-slate-300 mb-2" />
                  <p className="text-slate-500">{t('no_documents')}</p>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Dialog Genera Bozza Fattura */}
      <Dialog open={showGeneraBozzaDialog} onOpenChange={setShowGeneraBozzaDialog}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-amber-500" />
              {t('generate_draft_invoice')}
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            {/* Riepilogo materiali */}
            <div className="p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg border border-amber-200 dark:border-amber-800">
              <p className="text-sm text-amber-700 dark:text-amber-300">
                {t('materials_to_invoice')}:
                <span className="font-bold ml-2">
                  {materialiRicevuti.filter(m => !m.invoiced).length} {t('items')}
                </span>
              </p>
              <p className="text-lg font-bold text-amber-800 dark:text-amber-200">
                €{materialiRicevuti.filter(m => !m.invoiced).reduce((sum, m) => sum + (m.quantity * m.unit_price), 0).toFixed(2)}
              </p>
            </div>

            {/* Client Info */}
            <div className="space-y-3">
              <div>
                <Label>{t('client_name')}</Label>
                <Input 
                  value={bozzaClientName}
                  onChange={(e) => setBozzaClientName(e.target.value)}
                  placeholder={t('client_name_placeholder')}
                />
              </div>
              
              <div>
                <Label>{t('client_address')}</Label>
                <Input 
                  value={bozzaClientAddress}
                  onChange={(e) => setBozzaClientAddress(e.target.value)}
                  placeholder={t('client_address_placeholder')}
                />
              </div>
              
              <div>
                <Label>{t('client_vat')}</Label>
                <Input 
                  value={bozzaClientVat}
                  onChange={(e) => setBozzaClientVat(e.target.value)}
                  placeholder={t('client_vat_placeholder')}
                />
              </div>
            </div>

            {/* Situazione (SAL) Option */}
            <div className="flex items-center gap-3 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
              <input
                type="checkbox"
                id="bozza_situazione"
                checked={bozzaIsSituazione}
                onChange={(e) => setBozzaIsSituazione(e.target.checked)}
                className="w-5 h-5 rounded border-blue-300 text-blue-600 focus:ring-blue-500"
              />
              <div>
                <Label htmlFor="bozza_situazione" className="font-semibold text-blue-700 dark:text-blue-400 cursor-pointer">
                  {t('situazione_sal')}
                </Label>
                <p className="text-sm text-blue-600 dark:text-blue-500">
                  {t('situazione_description')}
                </p>
              </div>
            </div>

            {/* Notes */}
            <div>
              <Label>{t('notes')}</Label>
              <Textarea 
                value={bozzaNotes}
                onChange={(e) => setBozzaNotes(e.target.value)}
                placeholder={t('invoice_notes_placeholder')}
                rows={2}
              />
            </div>

            {/* Actions */}
            <div className="flex gap-2 pt-2">
              <Button 
                variant="outline" 
                onClick={() => setShowGeneraBozzaDialog(false)}
                className="flex-1"
              >
                {t('cancel')}
              </Button>
              <Button 
                onClick={generaBozzaFattura}
                disabled={generatingBozza}
                className="flex-1 bg-amber-500 hover:bg-amber-600"
              >
                {generatingBozza ? (
                  <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full mr-2" />
                ) : (
                  <FileText className="w-4 h-4 mr-2" />
                )}
                {t('generate')}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CantiereDetailPage;
