import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { 
  Plus, FileText, Euro, Percent, Clock, Package, Trash2, 
  Check, X, Edit, AlertTriangle, PenTool, FileSignature,
  ChevronDown, ChevronUp, Receipt
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const STATI_VARIANTE = [
  { value: 'bozza', label: 'Bozë', color: 'bg-slate-500/10 text-slate-500' },
  { value: 'in_attesa', label: 'Në Pritje Firme', color: 'bg-amber-500/10 text-amber-600' },
  { value: 'approvata', label: 'E Miratuar', color: 'bg-emerald-500/10 text-emerald-500' },
  { value: 'rifiutata', label: 'E Refuzuar', color: 'bg-red-500/10 text-red-500' },
  { value: 'eseguita', label: 'E Ekzekutuar/Faturuar', color: 'bg-brand-blue/10 text-brand-blue' },
];

const VariantiSectionComponent = ({ cantiereId, cantiereName, canEdit = true }) => {
  const [varianti, setVarianti] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [showFirmaDialog, setShowFirmaDialog] = useState(false);
  const [selectedVariante, setSelectedVariante] = useState(null);
  const [expandedVariante, setExpandedVariante] = useState(null);
  
  // Form state
  const [formData, setFormData] = useState({
    titolo: '',
    descrizione: '',
    stato: 'bozza',
    materiali: [],
    ore_lavoro: [],
    markup_percentuale: 20,
    ritenuta_garanzia_percentuale: 5,
    note: ''
  });
  
  // New item forms
  const [newMateriale, setNewMateriale] = useState({
    descrizione: '',
    quantita: '',
    unita_misura: 'pz',
    costo_unitario: ''
  });
  
  const [newOre, setNewOre] = useState({
    descrizione: '',
    ore: '',
    tariffa_oraria: '35'
  });
  
  // Signature canvas
  const canvasRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [firmaCliente, setFirmaCliente] = useState('');

  useEffect(() => {
    fetchVarianti();
    fetchSummary();
  }, [cantiereId]);

  const fetchVarianti = async () => {
    try {
      const res = await axios.get(`${API}/varianti?cantiere_id=${cantiereId}`);
      setVarianti(res.data);
    } catch (err) {
      console.error('Error fetching varianti:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchSummary = async () => {
    try {
      const res = await axios.get(`${API}/cantieri/${cantiereId}/varianti-summary`);
      setSummary(res.data);
    } catch (err) {
      console.error('Error fetching summary:', err);
    }
  };

  const handleCreateVariante = async () => {
    if (!formData.titolo) {
      toast.error('Shkruaj një titull për variantin');
      return;
    }
    
    // Check if user has unsaved material/labor data
    if (newMateriale.descrizione || newMateriale.quantita || newMateriale.costo_unitario) {
      toast.error('Ke material të pa-shtuar! Kliko "Shto Material" para se të ruash.');
      return;
    }
    
    if (newOre.descrizione || newOre.ore) {
      toast.error('Ke orë pune të pa-shtuara! Kliko "Shto Punë" para se të ruash.');
      return;
    }
    
    // Warn if no materials or labor added
    if (formData.materiali.length === 0 && formData.ore_lavoro.length === 0) {
      if (!window.confirm('Nuk ke shtuar asnjë material ose orë pune. Dëshiron të vazhdosh?')) {
        return;
      }
    }
    
    try {
      await axios.post(`${API}/varianti`, {
        cantiere_id: cantiereId,
        ...formData
      });
      toast.success('Varianti u krijua');
      setShowDialog(false);
      resetForm();
      fetchVarianti();
      fetchSummary();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Gabim në krijim');
    }
  };

  const handleDeleteVariante = async (varianteId) => {
    if (!window.confirm('Fshi këtë variant?')) return;
    try {
      await axios.delete(`${API}/varianti/${varianteId}`);
      toast.success('Varianti u fshi');
      fetchVarianti();
      fetchSummary();
    } catch (err) {
      toast.error('Gabim në fshirje');
    }
  };

  const handleUpdateStato = async (varianteId, nuovoStato) => {
    try {
      await axios.put(`${API}/varianti/${varianteId}/stato?stato=${nuovoStato}`);
      toast.success(`Statusi u përditësua: ${nuovoStato}`);
      fetchVarianti();
      fetchSummary();
    } catch (err) {
      toast.error('Gabim në përditësimin e statusit');
    }
  };

  const openFirmaDialog = (variante) => {
    setSelectedVariante(variante);
    setFirmaCliente('');
    setShowFirmaDialog(true);
    setTimeout(() => initCanvas(), 100);
  };

  const initCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#1e40af';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
  };

  const startDrawing = (e) => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    
    // Handle both mouse and touch events
    const x = (e.clientX || e.touches?.[0]?.clientX) - rect.left;
    const y = (e.clientY || e.touches?.[0]?.clientY) - rect.top;
    
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
  };

  const draw = (e) => {
    if (!isDrawing) return;
    
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    
    const x = (e.clientX || e.touches?.[0]?.clientX) - rect.left;
    const y = (e.clientY || e.touches?.[0]?.clientY) - rect.top;
    
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    initCanvas();
  };

  const saveFirma = async () => {
    if (!firmaCliente.trim()) {
      toast.error('Shkruaj emrin e firmuesit');
      return;
    }
    
    const canvas = canvasRef.current;
    const firmaBase64 = canvas.toDataURL('image/png');
    
    try {
      await axios.put(`${API}/varianti/${selectedVariante.id}/firma`, {
        firma_base64: firmaBase64,
        nome_cliente: firmaCliente
      });
      toast.success('Varianti u firmua dhe u miratua!');
      setShowFirmaDialog(false);
      setSelectedVariante(null);
      fetchVarianti();
      fetchSummary();
    } catch (err) {
      toast.error('Gabim në ruajtjen e firmës');
    }
  };

  const generaFattura = async (varianteId) => {
    try {
      const res = await axios.post(`${API}/varianti/${varianteId}/genera-fattura`);
      toast.success(`Fatura ${res.data.number} u gjenerua!`);
      fetchVarianti();
      fetchSummary();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Gabim në gjenerimin e faturës');
    }
  };

  const resetForm = () => {
    setFormData({
      titolo: '',
      descrizione: '',
      stato: 'bozza',
      materiali: [],
      ore_lavoro: [],
      markup_percentuale: 20,
      ritenuta_garanzia_percentuale: 5,
      note: ''
    });
    setNewMateriale({ descrizione: '', quantita: '', unita_misura: 'pz', costo_unitario: '' });
    setNewOre({ descrizione: '', ore: '', tariffa_oraria: '35' });
  };

  const addMateriale = () => {
    if (!newMateriale.descrizione || !newMateriale.quantita || !newMateriale.costo_unitario) {
      toast.error('Plotëso të gjitha fushat e materialit');
      return;
    }
    setFormData({
      ...formData,
      materiali: [...formData.materiali, {
        descrizione: newMateriale.descrizione,
        quantita: parseFloat(newMateriale.quantita),
        unita_misura: newMateriale.unita_misura,
        costo_unitario: parseFloat(newMateriale.costo_unitario)
      }]
    });
    setNewMateriale({ descrizione: '', quantita: '', unita_misura: 'pz', costo_unitario: '' });
  };

  const addOre = () => {
    if (!newOre.descrizione || !newOre.ore || !newOre.tariffa_oraria) {
      toast.error('Plotëso të gjitha fushat');
      return;
    }
    setFormData({
      ...formData,
      ore_lavoro: [...formData.ore_lavoro, {
        descrizione: newOre.descrizione,
        ore: parseFloat(newOre.ore),
        tariffa_oraria: parseFloat(newOre.tariffa_oraria)
      }]
    });
    setNewOre({ descrizione: '', ore: '', tariffa_oraria: '35' });
  };

  const getStatoBadge = (stato) => {
    const s = STATI_VARIANTE.find(st => st.value === stato);
    return s ? <Badge className={s.color}>{s.label}</Badge> : <Badge>{stato}</Badge>;
  };

  // Calculate preview totals
  const calcPreview = () => {
    const markup = formData.markup_percentuale / 100;
    const ritenuta = formData.ritenuta_garanzia_percentuale / 100;
    
    const costoMat = formData.materiali.reduce((s, m) => s + m.costo_unitario * m.quantita, 0);
    const prezzoMatCliente = costoMat * (1 + markup);
    const costoMano = formData.ore_lavoro.reduce((s, o) => s + o.ore * o.tariffa_oraria, 0);
    const subtotale = prezzoMatCliente + costoMano;
    const ritGaranzia = subtotale * ritenuta;
    const totaleCliente = subtotale - ritGaranzia;
    
    return { costoMat, prezzoMatCliente, costoMano, subtotale, ritGaranzia, totaleCliente };
  };

  const preview = calcPreview();

  if (loading) {
    return (
      <div className="flex items-center justify-center h-32">
        <div className="animate-spin w-6 h-6 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="varianti-section">
      {/* Summary Cards */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardContent className="p-4">
              <p className="text-xs text-slate-500 uppercase">Buxheti i Kontratës</p>
              <p className="text-xl font-bold text-slate-800 dark:text-white">
                €{summary.budget_contratto?.toLocaleString('sq-AL', { minimumFractionDigits: 2 }) || '0.00'}
              </p>
            </CardContent>
          </Card>
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardContent className="p-4">
              <p className="text-xs text-slate-500 uppercase">Variante të Miratuara</p>
              <p className="text-xl font-bold text-emerald-500">
                +€{summary.totale_varianti_approvate?.toLocaleString('sq-AL', { minimumFractionDigits: 2 }) || '0.00'}
              </p>
              <p className="text-xs text-slate-400">{summary.num_approvate || 0} variante</p>
            </CardContent>
          </Card>
          <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardContent className="p-4">
              <p className="text-xs text-slate-500 uppercase">Në Pritje të Firmës</p>
              <p className="text-xl font-bold text-amber-500">
                €{summary.totale_varianti_in_attesa?.toLocaleString('sq-AL', { minimumFractionDigits: 2 }) || '0.00'}
              </p>
              <p className="text-xs text-slate-400">{summary.num_in_attesa || 0} variante</p>
            </CardContent>
          </Card>
          <Card className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-sm">
            <CardContent className="p-4">
              <p className="text-xs text-emerald-600 uppercase font-bold">Totali i Përgjithshëm</p>
              <p className="text-xl font-bold text-emerald-600">
                €{summary.totale_complessivo?.toLocaleString('sq-AL', { minimumFractionDigits: 2 }) || '0.00'}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Header with Add button */}
      <div className="flex items-center justify-between">
        <h3 className="font-barlow text-lg font-bold uppercase text-slate-800 dark:text-white">
          Variante / Punë Shtesë
        </h3>
        {canEdit && (
          <Button onClick={() => setShowDialog(true)} className="bg-brand-blue hover:bg-brand-blue/90" data-testid="add-variante-btn">
            <Plus className="w-4 h-4 mr-2" />
            Variant i Ri
          </Button>
        )}
      </div>

      {/* Varianti List */}
      {varianti.length === 0 ? (
        <Card className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
          <CardContent className="p-8 text-center">
            <FileText className="w-12 h-12 mx-auto mb-3 text-slate-400" />
            <p className="text-slate-500">Asnjë variant i regjistruar</p>
            {canEdit && (
              <Button onClick={() => setShowDialog(true)} variant="outline" className="mt-4">
                <Plus className="w-4 h-4 mr-2" />
                Krijo variantin e parë
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {varianti.map((v) => (
            <Card key={v.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
              <CardContent className="p-4">
                {/* Header row */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <h4 className="font-bold text-slate-800 dark:text-white">{v.titolo}</h4>
                    {getStatoBadge(v.stato)}
                    {v.firma_cliente_base64 && (
                      <Badge className="bg-brand-blue/10 text-brand-blue border-brand-blue/30">
                        <FileSignature className="w-3 h-3 mr-1" />
                        E Firmosur
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-lg text-emerald-500">
                      €{v.totale_cliente?.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
                    </span>
                    <Button size="sm" variant="ghost" onClick={() => setExpandedVariante(expandedVariante === v.id ? null : v.id)}>
                      {expandedVariante === v.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </Button>
                  </div>
                </div>
                
                {/* Quick info */}
                <p className="text-sm text-slate-500 mt-1">{v.descrizione}</p>
                
                {/* Expanded details */}
                {expandedVariante === v.id && (
                  <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700 space-y-4">
                    {/* Materiali */}
                    {v.materiali?.length > 0 && (
                      <div>
                        <h5 className="text-sm font-medium mb-2 flex items-center gap-2">
                          <Package className="w-4 h-4 text-brand-blue" />
                          Materialet (kosto + {v.markup_percentuale}% shtesë)
                        </h5>
                        <div className="bg-slate-50 dark:bg-slate-800 rounded p-2 text-sm">
                          {v.materiali.map((m, idx) => (
                            <div key={idx} className="flex justify-between py-1">
                              <span>{m.descrizione} ({m.quantita} {m.unita_misura})</span>
                              <span className="font-mono">
                                <span className="text-slate-400 line-through mr-2">€{(m.costo_unitario * m.quantita).toFixed(2)}</span>
                                €{(m.prezzo_cliente * m.quantita).toFixed(2)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    {/* Ore lavoro */}
                    {v.ore_lavoro?.length > 0 && (
                      <div>
                        <h5 className="text-sm font-medium mb-2 flex items-center gap-2">
                          <Clock className="w-4 h-4 text-amber-500" />
                          Puna Dorë
                        </h5>
                        <div className="bg-slate-50 dark:bg-slate-800 rounded p-2 text-sm">
                          {v.ore_lavoro.map((o, idx) => (
                            <div key={idx} className="flex justify-between py-1">
                              <span>{o.descrizione} ({o.ore}h × €{o.tariffa_oraria})</span>
                              <span className="font-mono">€{o.totale?.toFixed(2)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    {/* Totals */}
                    <div className="bg-emerald-50 dark:bg-emerald-900/20 rounded p-3">
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        <span>Nëntotali:</span>
                        <span className="text-right font-mono">€{v.subtotale?.toFixed(2)}</span>
                        
                        {v.ritenuta_garanzia > 0 && (
                          <>
                            <span className="text-amber-600">Mbajtje garancie ({v.ritenuta_garanzia_percentuale}%):</span>
                            <span className="text-right font-mono text-amber-600">-€{v.ritenuta_garanzia?.toFixed(2)}</span>
                          </>
                        )}
                        
                        <span className="font-bold text-emerald-600">TOTALI KLIENTIT:</span>
                        <span className="text-right font-mono font-bold text-emerald-600">€{v.totale_cliente?.toFixed(2)}</span>
                        
                        <span className="text-slate-500">Marzhi:</span>
                        <span className="text-right font-mono text-slate-500">€{v.margine?.toFixed(2)}</span>
                      </div>
                    </div>
                    
                    {/* Signature preview */}
                    {v.firma_cliente_base64 && (
                      <div className="border border-brand-blue/30 rounded p-3">
                        <p className="text-xs text-brand-blue mb-2">Firmosur nga: {v.firma_cliente_nome}</p>
                        <img src={v.firma_cliente_base64} alt="Firma e klientit" className="max-h-20" />
                        <p className="text-xs text-slate-400 mt-1">
                          Data: {new Date(v.firma_cliente_data).toLocaleString('sq-AL')}
                        </p>
                      </div>
                    )}
                    
                    {/* Actions */}
                    <div className="flex gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                      {v.stato === 'in_attesa' && !v.firma_cliente_base64 && (
                        <Button size="sm" onClick={() => openFirmaDialog(v)} className="bg-brand-blue hover:bg-brand-blue/90">
                          <PenTool className="w-4 h-4 mr-2" />
                          Firma e Klientit
                        </Button>
                      )}
                      {(v.stato === 'approvata' || v.firma_cliente_base64) && v.stato !== 'eseguita' && (
                        <Button size="sm" onClick={() => generaFattura(v.id)} className="bg-emerald-500 hover:bg-emerald-600">
                          <Receipt className="w-4 h-4 mr-2" />
                          Gjenero Faturë
                        </Button>
                      )}
                      {v.stato === 'bozza' && (
                        <Button size="sm" variant="outline" onClick={() => handleUpdateStato(v.id, 'in_attesa')}>
                          Dërgo për Firmë
                        </Button>
                      )}
                      {canEdit && v.stato !== 'eseguita' && (
                        <Button size="sm" variant="ghost" onClick={() => handleDeleteVariante(v.id)}>
                          <Trash2 className="w-4 h-4 text-red-500" />
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create Variante Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5 text-brand-blue" />
              Variant i Ri - Punë Shtesë
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-6 pt-4">
            {/* Basic info */}
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <Label>Titulli *</Label>
                <Input 
                  value={formData.titolo}
                  onChange={(e) => setFormData({...formData, titolo: e.target.value})}
                  placeholder="p.sh. Ndryshim Impiant Kuzhine"
                  data-testid="variante-titolo-input"
                />
              </div>
              <div className="col-span-2">
                <Label>Përshkrimi</Label>
                <Textarea 
                  value={formData.descrizione}
                  onChange={(e) => setFormData({...formData, descrizione: e.target.value})}
                  placeholder="Përshkrim i detajuar i punëve shtesë..."
                  rows={2}
                />
              </div>
              <div>
                <Label>Shtesë Materiale (%)</Label>
                <Input 
                  type="number"
                  value={formData.markup_percentuale}
                  onChange={(e) => setFormData({...formData, markup_percentuale: parseFloat(e.target.value) || 0})}
                />
              </div>
              <div>
                <Label>Mbajtje Garancie (%)</Label>
                <Input 
                  type="number"
                  value={formData.ritenuta_garanzia_percentuale}
                  onChange={(e) => setFormData({...formData, ritenuta_garanzia_percentuale: parseFloat(e.target.value) || 0})}
                />
              </div>
            </div>
            
            {/* Materiali */}
            <div className="space-y-3">
              <Label className="flex items-center gap-2">
                <Package className="w-4 h-4 text-brand-blue" />
                Materialet
              </Label>
              
              {formData.materiali.length > 0 && (
                <div className="space-y-2">
                  {formData.materiali.map((m, idx) => (
                    <div key={idx} className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-800 rounded text-sm">
                      <span>{m.descrizione} - {m.quantita} {m.unita_misura} × €{m.costo_unitario}</span>
                      <Button size="sm" variant="ghost" onClick={() => setFormData({
                        ...formData,
                        materiali: formData.materiali.filter((_, i) => i !== idx)
                      })}>
                        <Trash2 className="w-4 h-4 text-red-500" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
              
              <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded space-y-2">
                <div className="grid grid-cols-4 gap-2">
                  <Input 
                    className="col-span-2"
                    placeholder="Përshkrimi i materialit"
                    value={newMateriale.descrizione}
                    onChange={(e) => setNewMateriale({...newMateriale, descrizione: e.target.value})}
                  />
                  <Input 
                    type="number"
                    placeholder="Sasi"
                    value={newMateriale.quantita}
                    onChange={(e) => setNewMateriale({...newMateriale, quantita: e.target.value})}
                  />
                  <Input 
                    type="number"
                    step="0.01"
                    placeholder="€ Kosto"
                    value={newMateriale.costo_unitario}
                    onChange={(e) => setNewMateriale({...newMateriale, costo_unitario: e.target.value})}
                  />
                </div>
                <Button type="button" variant="outline" size="sm" onClick={addMateriale} className="w-full">
                  <Plus className="w-4 h-4 mr-2" />
                  Shto Material
                </Button>
              </div>
            </div>
            
            {/* Ore lavoro */}
            <div className="space-y-3">
              <Label className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-500" />
                Puna Dorë
              </Label>
              
              {formData.ore_lavoro.length > 0 && (
                <div className="space-y-2">
                  {formData.ore_lavoro.map((o, idx) => (
                    <div key={idx} className="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-800 rounded text-sm">
                      <span>{o.descrizione} - {o.ore}h × €{o.tariffa_oraria}</span>
                      <Button size="sm" variant="ghost" onClick={() => setFormData({
                        ...formData,
                        ore_lavoro: formData.ore_lavoro.filter((_, i) => i !== idx)
                      })}>
                        <Trash2 className="w-4 h-4 text-red-500" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
              
              <div className="p-3 bg-amber-50 dark:bg-amber-900/20 rounded space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  <Input 
                    placeholder="Përshkrimi i punës"
                    value={newOre.descrizione}
                    onChange={(e) => setNewOre({...newOre, descrizione: e.target.value})}
                  />
                  <Input 
                    type="number"
                    step="0.5"
                    placeholder="Orë"
                    value={newOre.ore}
                    onChange={(e) => setNewOre({...newOre, ore: e.target.value})}
                  />
                  <Input 
                    type="number"
                    placeholder="€/orë"
                    value={newOre.tariffa_oraria}
                    onChange={(e) => setNewOre({...newOre, tariffa_oraria: e.target.value})}
                  />
                </div>
                <Button type="button" variant="outline" size="sm" onClick={addOre} className="w-full">
                  <Plus className="w-4 h-4 mr-2" />
                  Shto Punë
                </Button>
              </div>
            </div>
            
            {/* Preview totals */}
            {(formData.materiali.length > 0 || formData.ore_lavoro.length > 0) && (
              <div className="bg-emerald-50 dark:bg-emerald-900/20 rounded p-4">
                <h4 className="font-medium text-emerald-700 mb-2">Parashikim i Totaleve</h4>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <span>Kosto materiale:</span>
                  <span className="text-right font-mono">€{preview.costoMat.toFixed(2)}</span>
                  <span>Çmim materiale (+{formData.markup_percentuale}%):</span>
                  <span className="text-right font-mono">€{preview.prezzoMatCliente.toFixed(2)}</span>
                  <span>Puna dorë:</span>
                  <span className="text-right font-mono">€{preview.costoMano.toFixed(2)}</span>
                  <span>Nëntotali:</span>
                  <span className="text-right font-mono">€{preview.subtotale.toFixed(2)}</span>
                  {formData.ritenuta_garanzia_percentuale > 0 && (
                    <>
                      <span className="text-amber-600">Mbajtje ({formData.ritenuta_garanzia_percentuale}%):</span>
                      <span className="text-right font-mono text-amber-600">-€{preview.ritGaranzia.toFixed(2)}</span>
                    </>
                  )}
                  <span className="font-bold text-emerald-700">TOTALI KLIENTIT:</span>
                  <span className="text-right font-mono font-bold text-emerald-700">€{preview.totaleCliente.toFixed(2)}</span>
                </div>
              </div>
            )}
            
            {/* Actions */}
            <div className="flex justify-end gap-3 pt-4 border-t">
              <Button variant="outline" onClick={() => setShowDialog(false)}>Anulo</Button>
              <Button onClick={handleCreateVariante} className="bg-brand-blue hover:bg-brand-blue/90" data-testid="save-variante-btn">
                Krijo Variant
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Signature Dialog */}
      <Dialog open={showFirmaDialog} onOpenChange={setShowFirmaDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <PenTool className="w-5 h-5 text-brand-blue" />
              Firma e Klientit
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4 pt-4">
            {selectedVariante && (
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded">
                <p className="font-medium">{selectedVariante.titolo}</p>
                <p className="text-lg font-bold text-emerald-500">
                  €{selectedVariante.totale_cliente?.toLocaleString('sq-AL', { minimumFractionDigits: 2 })}
                </p>
              </div>
            )}
            
            <div>
              <Label>Emri i Firmuesit *</Label>
              <Input 
                value={firmaCliente}
                onChange={(e) => setFirmaCliente(e.target.value)}
                placeholder="Emri dhe Mbiemri i klientit"
                data-testid="firma-nome-input"
              />
            </div>
            
            <div>
              <Label>Firma (vizato me gisht ose mouse)</Label>
              <div className="border-2 border-dashed border-brand-blue/50 rounded-lg overflow-hidden">
                <canvas
                  ref={canvasRef}
                  width={350}
                  height={150}
                  className="w-full touch-none cursor-crosshair bg-white"
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  onTouchStart={startDrawing}
                  onTouchMove={draw}
                  onTouchEnd={stopDrawing}
                />
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={clearCanvas} className="mt-2">
                <X className="w-4 h-4 mr-2" />
                Fshi firmën
              </Button>
            </div>
            
            <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded p-3">
              <p className="text-sm text-amber-700 dark:text-amber-400">
                <AlertTriangle className="w-4 h-4 inline mr-1" />
                Me firmën, klienti pranon preventivin për punët shtesë të treguara.
              </p>
            </div>
            
            <div className="flex justify-end gap-3 pt-4 border-t">
              <Button variant="outline" onClick={() => setShowFirmaDialog(false)}>Anulo</Button>
              <Button onClick={saveFirma} className="bg-emerald-500 hover:bg-emerald-600" data-testid="confirm-firma-btn">
                <Check className="w-4 h-4 mr-2" />
                Konfirmo Firmën
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default VariantiSectionComponent;
