import React, { useState, useRef } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Badge } from '../components/ui/badge';
import { 
  Mic, MicOff, Image, FileText, Sparkles, Loader2, Upload,
  Camera, Eye, Calculator, AlertTriangle, CheckCircle, 
  Volume2, StopCircle, Trash2, Download, RefreshCw, Brain, History
} from 'lucide-react';
import { toast } from 'sonner';
import { useTheme } from '../contexts/ThemeContext';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const AIAdvancedPage = () => {
  const { theme } = useTheme();
  
  // Voice Command State
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState(null);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voiceResult, setVoiceResult] = useState(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  
  // Image Analysis State
  const [selectedImage, setSelectedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [analysisType, setAnalysisType] = useState('general');
  const [imageContext, setImageContext] = useState('');
  const [imageLoading, setImageLoading] = useState(false);
  const [imageResult, setImageResult] = useState(null);
  
  // Auto Preventivo State
  const [preventivoForm, setPreventivoForm] = useState({
    project_description: '',
    project_type: 'residential',
    area_sqm: '',
    rooms_count: '',
    special_requirements: '',
    budget_limit: '',
    include_materials: true
  });
  const [preventivoLoading, setPreventivoLoading] = useState(false);
  const [preventivoResult, setPreventivoResult] = useState(null);
  const [useSmartMode, setUseSmartMode] = useState(true); // NEW: Smart mode toggle

  // ========== VOICE COMMANDS ==========
  
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorderRef.current = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      audioChunksRef.current = [];
      
      mediaRecorderRef.current.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };
      
      mediaRecorderRef.current.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setAudioBlob(blob);
        stream.getTracks().forEach(track => track.stop());
      };
      
      mediaRecorderRef.current.start();
      setIsRecording(true);
      toast.info('Regjistrim... Flisni tani');
    } catch (err) {
      console.error('Recording error:', err);
      toast.error('Nuk mund të aksesojmë mikrofonin');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const sendVoiceCommand = async () => {
    if (!audioBlob) {
      toast.error('Regjistroni një komandë me zë së pari');
      return;
    }
    
    setVoiceLoading(true);
    try {
      const token = localStorage.getItem('token');
      const formData = new FormData();
      formData.append('audio', audioBlob, 'voice_command.webm');
      
      const res = await axios.post(`${API}/ai/voice-command`, formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        }
      });
      
      setVoiceResult(res.data);
      toast.success('Komanda u procesua!');
    } catch (err) {
      console.error('Voice command error:', err);
      toast.error('Gabim në procesimin e komandës');
    } finally {
      setVoiceLoading(false);
    }
  };

  const clearVoiceRecording = () => {
    setAudioBlob(null);
    setVoiceResult(null);
  };

  // ========== IMAGE ANALYSIS ==========
  
  const handleImageSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) {
        toast.error('Imazhi është shumë i madh (max 10MB)');
        return;
      }
      setSelectedImage(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const analyzeImage = async () => {
    if (!selectedImage) {
      toast.error('Zgjidhni një imazh së pari');
      return;
    }
    
    setImageLoading(true);
    try {
      const token = localStorage.getItem('token');
      const formData = new FormData();
      formData.append('image', selectedImage);
      formData.append('analysis_type', analysisType);
      if (imageContext) {
        formData.append('context', imageContext);
      }
      
      const res = await axios.post(`${API}/ai/analyze-image-upload`, formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        }
      });
      
      setImageResult(res.data);
      toast.success('Analiza u kompletua!');
    } catch (err) {
      console.error('Image analysis error:', err);
      toast.error('Gabim në analizën e imazhit');
    } finally {
      setImageLoading(false);
    }
  };

  const clearImage = () => {
    setSelectedImage(null);
    setImagePreview(null);
    setImageResult(null);
    setImageContext('');
  };

  // ========== AUTO PREVENTIVO ==========
  
  const handlePreventivoChange = (field, value) => {
    setPreventivoForm(prev => ({ ...prev, [field]: value }));
  };

  const generatePreventivo = async () => {
    if (!preventivoForm.project_description.trim()) {
      toast.error('Përshkruani projektin');
      return;
    }
    
    setPreventivoLoading(true);
    try {
      const token = localStorage.getItem('token');
      
      const payload = {
        ...preventivoForm,
        area_sqm: preventivoForm.area_sqm ? parseFloat(preventivoForm.area_sqm) : null,
        rooms_count: preventivoForm.rooms_count ? parseInt(preventivoForm.rooms_count) : null,
        budget_limit: preventivoForm.budget_limit ? parseFloat(preventivoForm.budget_limit) : null,
        special_requirements: preventivoForm.special_requirements 
          ? preventivoForm.special_requirements.split(',').map(s => s.trim()).filter(s => s)
          : null
      };
      
      // Use smart endpoint if enabled
      const endpoint = useSmartMode ? `${API}/ai/auto-preventivo-smart` : `${API}/ai/auto-preventivo`;
      
      const res = await axios.post(endpoint, payload, {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      setPreventivoResult(res.data);
      toast.success(useSmartMode ? 'Preventivi inteligjent u gjenerua!' : 'Preventivi u gjenerua!');
    } catch (err) {
      console.error('Preventivo error:', err);
      toast.error('Gabim në gjenerimin e preventivit');
    } finally {
      setPreventivoLoading(false);
    }
  };

  const clearPreventivo = () => {
    setPreventivoForm({
      project_description: '',
      project_type: 'residential',
      area_sqm: '',
      rooms_count: '',
      special_requirements: '',
      budget_limit: '',
      include_materials: true
    });
    setPreventivoResult(null);
  };

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="font-barlow text-2xl md:text-3xl font-bold uppercase tracking-tight text-slate-800 dark:text-white flex items-center gap-2">
            <Sparkles className="w-8 h-8 text-brand-orange" />
            AI Avancuar - MEGA
          </h1>
          <p className="text-slate-500 text-sm mt-1">Komanda me zë, analizë imazhesh dhe preventiva automatike</p>
        </div>
      </div>

      <Tabs defaultValue="voice" className="space-y-4">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="voice" className="flex items-center gap-2" data-testid="voice-tab">
            <Mic className="w-4 h-4" />
            <span className="hidden sm:inline">Komandat me Zë</span>
            <span className="sm:hidden">Zëri</span>
          </TabsTrigger>
          <TabsTrigger value="vision" className="flex items-center gap-2" data-testid="vision-tab">
            <Eye className="w-4 h-4" />
            <span className="hidden sm:inline">Analiza Imazheve</span>
            <span className="sm:hidden">Imazh</span>
          </TabsTrigger>
          <TabsTrigger value="preventivo" className="flex items-center gap-2" data-testid="preventivo-tab">
            <Calculator className="w-4 h-4" />
            <span className="hidden sm:inline">Auto Preventivo</span>
            <span className="sm:hidden">Preventiv</span>
          </TabsTrigger>
        </TabsList>

        {/* ========== VOICE COMMANDS TAB ========== */}
        <TabsContent value="voice">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Recording Panel */}
            <Card className="bg-white dark:bg-slate-900">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Volume2 className="w-5 h-5 text-brand-orange" />
                  Regjistro Komandë
                </CardTitle>
                <CardDescription>
                  Shtypni butonin dhe flisni komandën tuaj në shqip
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Recording Button */}
                <div className="flex flex-col items-center gap-4">
                  <div 
                    className={`w-32 h-32 rounded-full flex items-center justify-center cursor-pointer transition-all ${
                      isRecording 
                        ? 'bg-red-500 animate-pulse' 
                        : 'bg-brand-orange hover:bg-brand-orange/90'
                    }`}
                    onClick={isRecording ? stopRecording : startRecording}
                    data-testid="record-button"
                  >
                    {isRecording ? (
                      <StopCircle className="w-16 h-16 text-white" />
                    ) : (
                      <Mic className="w-16 h-16 text-white" />
                    )}
                  </div>
                  <p className="text-sm text-slate-500">
                    {isRecording ? 'Shtypni për të ndaluar' : 'Shtypni për të regjistruar'}
                  </p>
                </div>

                {/* Audio Preview */}
                {audioBlob && (
                  <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-lg">
                    <p className="text-sm font-medium mb-2">Regjistrimi i gatshëm:</p>
                    <audio 
                      controls 
                      src={URL.createObjectURL(audioBlob)} 
                      className="w-full"
                    />
                  </div>
                )}

                {/* Actions */}
                <div className="flex gap-2">
                  <Button 
                    onClick={sendVoiceCommand} 
                    disabled={!audioBlob || voiceLoading}
                    className="flex-1 bg-brand-orange hover:bg-brand-orange/90"
                    data-testid="send-voice-btn"
                  >
                    {voiceLoading ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4 mr-2" />
                    )}
                    Proceso
                  </Button>
                  <Button 
                    variant="outline" 
                    onClick={clearVoiceRecording}
                    disabled={!audioBlob}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>

                {/* Examples */}
                <div className="text-sm text-slate-500">
                  <p className="font-medium mb-1">Shembuj komandash:</p>
                  <ul className="list-disc list-inside space-y-1 text-xs">
                    <li>"Sa kemi fituar këtë muaj?"</li>
                    <li>"Cilët punëtorë janë në kantier sot?"</li>
                    <li>"Më trego statust e kantiereve"</li>
                    <li>"Sa ore pune kemi bërë këtë javë?"</li>
                  </ul>
                </div>
              </CardContent>
            </Card>

            {/* Results Panel */}
            <Card className="bg-white dark:bg-slate-900">
              <CardHeader>
                <CardTitle className="text-lg">Rezultati</CardTitle>
              </CardHeader>
              <CardContent>
                {voiceLoading ? (
                  <div className="flex flex-col items-center justify-center h-64 gap-4">
                    <Loader2 className="w-12 h-12 text-brand-orange animate-spin" />
                    <p className="text-slate-500">Duke procesuar komandën...</p>
                  </div>
                ) : voiceResult ? (
                  <div className="space-y-4">
                    {/* Transcript */}
                    <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                      <p className="text-xs text-blue-600 uppercase font-medium mb-1">Transkripti</p>
                      <p className="text-slate-800 dark:text-white font-medium">"{voiceResult.transcript}"</p>
                    </div>

                    {/* Intent Badge */}
                    {voiceResult.detected_intent && (
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-slate-500">Qëllimi:</span>
                        <Badge variant={
                          voiceResult.detected_intent === 'QUERY' ? 'default' :
                          voiceResult.detected_intent === 'ACTION' ? 'destructive' :
                          'secondary'
                        }>
                          {voiceResult.detected_intent}
                        </Badge>
                      </div>
                    )}

                    {/* AI Response */}
                    <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-lg">
                      <p className="text-xs text-brand-orange uppercase font-medium mb-2 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        Përgjigja AI
                      </p>
                      <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                        {voiceResult.ai_response}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-64 text-slate-400">
                    <MicOff className="w-16 h-16 mb-4 opacity-50" />
                    <p>Regjistroni një komandë për të filluar</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ========== IMAGE ANALYSIS TAB ========== */}
        <TabsContent value="vision">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Upload Panel */}
            <Card className="bg-white dark:bg-slate-900">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Camera className="w-5 h-5 text-brand-orange" />
                  Ngarko Imazh
                </CardTitle>
                <CardDescription>
                  Ngarko një foto nga kantieri për analizë me AI
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Image Upload Area */}
                <div 
                  className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors ${
                    imagePreview 
                      ? 'border-brand-orange' 
                      : 'border-slate-300 dark:border-slate-600 hover:border-brand-orange'
                  }`}
                  onClick={() => document.getElementById('image-input').click()}
                  data-testid="image-upload-area"
                >
                  {imagePreview ? (
                    <img 
                      src={imagePreview} 
                      alt="Preview" 
                      className="max-h-48 mx-auto rounded-lg"
                    />
                  ) : (
                    <div className="space-y-2">
                      <Upload className="w-12 h-12 mx-auto text-slate-400" />
                      <p className="text-slate-500">Klikoni ose tërhiqni imazhin këtu</p>
                      <p className="text-xs text-slate-400">JPEG, PNG, WebP (max 10MB)</p>
                    </div>
                  )}
                  <input
                    id="image-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageSelect}
                    className="hidden"
                  />
                </div>

                {/* Analysis Options */}
                <div className="space-y-3">
                  <div>
                    <Label htmlFor="analysis-type">Tipi i Analizës</Label>
                    <Select value={analysisType} onValueChange={setAnalysisType}>
                      <SelectTrigger id="analysis-type" data-testid="analysis-type-select">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="general">Analizë e Përgjithshme</SelectItem>
                        <SelectItem value="safety">Kontrolli i Sigurisë</SelectItem>
                        <SelectItem value="materials">Identifikimi i Materialeve</SelectItem>
                        <SelectItem value="progress">Vlerësimi i Përparimit</SelectItem>
                        <SelectItem value="damage">Inspektimi për Dëme</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="image-context">Kontekst Shtesë (opsional)</Label>
                    <Input
                      id="image-context"
                      placeholder="p.sh. Kantieri X, dhoma e gjumit..."
                      value={imageContext}
                      onChange={(e) => setImageContext(e.target.value)}
                    />
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-2">
                  <Button 
                    onClick={analyzeImage}
                    disabled={!selectedImage || imageLoading}
                    className="flex-1 bg-brand-orange hover:bg-brand-orange/90"
                    data-testid="analyze-image-btn"
                  >
                    {imageLoading ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Eye className="w-4 h-4 mr-2" />
                    )}
                    Analizo
                  </Button>
                  <Button 
                    variant="outline" 
                    onClick={clearImage}
                    disabled={!selectedImage}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Analysis Results Panel */}
            <Card className="bg-white dark:bg-slate-900">
              <CardHeader>
                <CardTitle className="text-lg">Rezultati i Analizës</CardTitle>
              </CardHeader>
              <CardContent>
                {imageLoading ? (
                  <div className="flex flex-col items-center justify-center h-80 gap-4">
                    <Loader2 className="w-12 h-12 text-brand-orange animate-spin" />
                    <p className="text-slate-500">Duke analizuar imazhin...</p>
                  </div>
                ) : imageResult ? (
                  <div className="space-y-4 max-h-[500px] overflow-y-auto">
                    {/* Main Analysis */}
                    <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-lg">
                      <p className="text-xs text-brand-orange uppercase font-medium mb-2 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        Analiza AI
                      </p>
                      <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap text-sm">
                        {imageResult.analysis}
                      </p>
                    </div>

                    {/* Detected Objects */}
                    {imageResult.detected_objects?.length > 0 && (
                      <div>
                        <p className="text-sm font-medium mb-2">Objekte të Identifikuara:</p>
                        <div className="flex flex-wrap gap-2">
                          {imageResult.detected_objects.map((obj, idx) => (
                            <Badge key={idx} variant="secondary">{obj}</Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Safety Issues */}
                    {imageResult.safety_issues?.length > 0 && (
                      <div className="p-3 bg-red-50 dark:bg-red-900/20 rounded-lg">
                        <p className="text-sm font-medium text-red-600 mb-2 flex items-center gap-1">
                          <AlertTriangle className="w-4 h-4" />
                          Probleme Sigurie
                        </p>
                        <ul className="space-y-1">
                          {imageResult.safety_issues.map((issue, idx) => (
                            <li key={idx} className="text-sm text-red-700 dark:text-red-400">• {issue}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Recommendations */}
                    {imageResult.recommendations?.length > 0 && (
                      <div className="p-3 bg-green-50 dark:bg-green-900/20 rounded-lg">
                        <p className="text-sm font-medium text-green-600 mb-2 flex items-center gap-1">
                          <CheckCircle className="w-4 h-4" />
                          Rekomandime
                        </p>
                        <ul className="space-y-1">
                          {imageResult.recommendations.map((rec, idx) => (
                            <li key={idx} className="text-sm text-green-700 dark:text-green-400">• {rec}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-80 text-slate-400">
                    <Image className="w-16 h-16 mb-4 opacity-50" />
                    <p>Ngarkoni një imazh për analizë</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ========== AUTO PREVENTIVO TAB ========== */}
        <TabsContent value="preventivo">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Form Panel */}
            <Card className="bg-white dark:bg-slate-900">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Calculator className="w-5 h-5 text-brand-orange" />
                  Gjenero Preventiv
                </CardTitle>
                <CardDescription>
                  Përshkruani projektin dhe AI do të gjenerojë preventiv automatik
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Project Description */}
                <div>
                  <Label htmlFor="project-desc">Përshkrimi i Projektit *</Label>
                  <Textarea
                    id="project-desc"
                    placeholder="p.sh. Instalim elektrik komplet për apartament 100m², 3 dhoma + 2 banjo, me ndriçim LED dhe sistem smart"
                    value={preventivoForm.project_description}
                    onChange={(e) => handlePreventivoChange('project_description', e.target.value)}
                    rows={4}
                    data-testid="project-description"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {/* Project Type */}
                  <div>
                    <Label>Tipi i Projektit</Label>
                    <Select 
                      value={preventivoForm.project_type} 
                      onValueChange={(v) => handlePreventivoChange('project_type', v)}
                    >
                      <SelectTrigger data-testid="project-type-select">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="residential">Rezidencial</SelectItem>
                        <SelectItem value="commercial">Komercial</SelectItem>
                        <SelectItem value="industrial">Industrial</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Area */}
                  <div>
                    <Label htmlFor="area">Sipërfaqe (m²)</Label>
                    <Input
                      id="area"
                      type="number"
                      placeholder="100"
                      value={preventivoForm.area_sqm}
                      onChange={(e) => handlePreventivoChange('area_sqm', e.target.value)}
                    />
                  </div>

                  {/* Rooms */}
                  <div>
                    <Label htmlFor="rooms">Numri i Dhomave</Label>
                    <Input
                      id="rooms"
                      type="number"
                      placeholder="5"
                      value={preventivoForm.rooms_count}
                      onChange={(e) => handlePreventivoChange('rooms_count', e.target.value)}
                    />
                  </div>

                  {/* Budget */}
                  <div>
                    <Label htmlFor="budget">Buxhet Limit (€)</Label>
                    <Input
                      id="budget"
                      type="number"
                      placeholder="5000"
                      value={preventivoForm.budget_limit}
                      onChange={(e) => handlePreventivoChange('budget_limit', e.target.value)}
                    />
                  </div>
                </div>

                {/* Special Requirements */}
                <div>
                  <Label htmlFor="special">Kërkesa Speciale (ndarë me presje)</Label>
                  <Input
                    id="special"
                    placeholder="p.sh. smart home, ndriçim LED, backup generator"
                    value={preventivoForm.special_requirements}
                    onChange={(e) => handlePreventivoChange('special_requirements', e.target.value)}
                  />
                </div>

                {/* Smart Mode Toggle */}
                <div 
                  className={`p-3 rounded-lg cursor-pointer transition-all ${
                    useSmartMode 
                      ? 'bg-purple-100 dark:bg-purple-900/30 border-2 border-purple-400' 
                      : 'bg-slate-50 dark:bg-slate-800 border-2 border-transparent'
                  }`}
                  onClick={() => setUseSmartMode(!useSmartMode)}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Brain className={`w-5 h-5 ${useSmartMode ? 'text-purple-600' : 'text-slate-400'}`} />
                      <div>
                        <p className={`font-medium text-sm ${useSmartMode ? 'text-purple-700 dark:text-purple-400' : 'text-slate-600'}`}>
                          Modaliteti Inteligjent
                        </p>
                        <p className="text-xs text-slate-500">
                          Përdor çmimet historike nga projektet e konfirmuara
                        </p>
                      </div>
                    </div>
                    <div className={`w-10 h-6 rounded-full transition-colors ${useSmartMode ? 'bg-purple-500' : 'bg-slate-300'}`}>
                      <div className={`w-5 h-5 bg-white rounded-full shadow transition-transform mt-0.5 ${useSmartMode ? 'translate-x-4.5 ml-4' : 'ml-0.5'}`} />
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-2 pt-2">
                  <Button 
                    onClick={generatePreventivo}
                    disabled={!preventivoForm.project_description.trim() || preventivoLoading}
                    className="flex-1 bg-brand-orange hover:bg-brand-orange/90"
                    data-testid="generate-preventivo-btn"
                  >
                    {preventivoLoading ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4 mr-2" />
                    )}
                    Gjenero Preventiv
                  </Button>
                  <Button 
                    variant="outline" 
                    onClick={clearPreventivo}
                  >
                    <RefreshCw className="w-4 h-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Results Panel */}
            <Card className="bg-white dark:bg-slate-900">
              <CardHeader>
                <CardTitle className="text-lg">Preventivi i Gjeneruar</CardTitle>
              </CardHeader>
              <CardContent>
                {preventivoLoading ? (
                  <div className="flex flex-col items-center justify-center h-80 gap-4">
                    <Loader2 className="w-12 h-12 text-brand-orange animate-spin" />
                    <p className="text-slate-500">Duke gjeneruar preventiv...</p>
                  </div>
                ) : preventivoResult ? (
                  <div className="space-y-4 max-h-[600px] overflow-y-auto">
                    {/* Summary */}
                    <div className="p-3 bg-brand-orange/10 rounded-lg">
                      <p className="text-sm font-medium text-brand-orange">{preventivoResult.project_summary}</p>
                    </div>

                    {/* Items Table */}
                    <div>
                      <p className="text-sm font-medium mb-2">Artikujt:</p>
                      <div className="border rounded-lg overflow-hidden">
                        <table className="w-full text-sm">
                          <thead className="bg-slate-50 dark:bg-slate-800">
                            <tr>
                              <th className="text-left p-2">Përshkrim</th>
                              <th className="text-right p-2">Sasi</th>
                              <th className="text-right p-2">€/njësi</th>
                              <th className="text-right p-2">Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {preventivoResult.items.map((item, idx) => (
                              <tr key={idx} className="border-t">
                                <td className="p-2">
                                  <Badge variant={item.category === 'materiale' ? 'secondary' : 'outline'} className="text-xs mr-2">
                                    {item.category === 'materiale' ? 'MAT' : 'PUNË'}
                                  </Badge>
                                  {item.description}
                                </td>
                                <td className="text-right p-2">{item.quantity} {item.unit}</td>
                                <td className="text-right p-2">€{item.unit_price.toFixed(2)}</td>
                                <td className="text-right p-2 font-medium">€{item.total_price.toFixed(2)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Totals */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                        <p className="text-xs text-slate-500">Materiale</p>
                        <p className="text-lg font-bold">€{preventivoResult.subtotal_materials.toFixed(2)}</p>
                      </div>
                      <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                        <p className="text-xs text-slate-500">Punë</p>
                        <p className="text-lg font-bold">€{preventivoResult.subtotal_labor.toFixed(2)}</p>
                      </div>
                    </div>

                    <div className="p-4 bg-green-100 dark:bg-green-900/30 rounded-lg flex justify-between items-center">
                      <div>
                        <p className="text-sm text-green-600">TOTALI</p>
                        <p className="text-2xl font-bold text-green-700">€{preventivoResult.total.toFixed(2)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm text-green-600">Kohëzgjatja</p>
                        <p className="text-lg font-bold text-green-700">{preventivoResult.estimated_days} ditë</p>
                      </div>
                    </div>

                    {/* Notes & Recommendations */}
                    {preventivoResult.notes && (
                      <div className="p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg">
                        <p className="text-sm font-medium text-yellow-700 mb-1">Shënime:</p>
                        <p className="text-sm text-yellow-600">{preventivoResult.notes}</p>
                      </div>
                    )}

                    {preventivoResult.ai_recommendations && (
                      <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                        <p className="text-sm font-medium text-blue-700 mb-1 flex items-center gap-1">
                          <Sparkles className="w-3 h-3" />
                          Rekomandime AI:
                        </p>
                        <p className="text-sm text-blue-600">{preventivoResult.ai_recommendations}</p>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex gap-2 pt-2">
                      <Button variant="outline" className="flex-1">
                        <Download className="w-4 h-4 mr-2" />
                        Shkarko PDF
                      </Button>
                      <Button className="flex-1 bg-brand-blue hover:bg-brand-blue/90">
                        <FileText className="w-4 h-4 mr-2" />
                        Ruaj si Preventiv
                      </Button>
                    </div>
                    <Button 
                      variant="ghost" 
                      className="w-full mt-2 text-purple-600"
                      onClick={() => window.location.href = '/preventivi-smart'}
                    >
                      <History className="w-4 h-4 mr-2" />
                      Shiko Storikun & Konfirmo Preventivat
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-80 text-slate-400">
                    <FileText className="w-16 h-16 mb-4 opacity-50" />
                    <p>Plotësoni formularin për të gjeneruar preventiv</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default AIAdvancedPage;
