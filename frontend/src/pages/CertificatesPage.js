import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { 
  FileCheck, AlertTriangle, CheckCircle, Clock, Plus, Search,
  User, Car, Calendar, Upload, Trash2, Edit, RefreshCw, Loader2,
  AlertCircle, Filter, Download
} from 'lucide-react';
import { toast } from 'sonner';
import { useTheme } from '../contexts/ThemeContext';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const CertificatesPage = () => {
  const { theme } = useTheme();
  const [loading, setLoading] = useState(true);
  const [certificates, setCertificates] = useState([]);
  const [dashboard, setDashboard] = useState(null);
  const [certTypes, setCertTypes] = useState({ workers: [], vehicles: [] });
  const [workers, setWorkers] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  
  // Filters
  const [filterType, setFilterType] = useState('all');
  const [filterStatus, setFilterStatus] = useState('active');
  const [searchTerm, setSearchTerm] = useState('');
  
  // Dialog state
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [addForm, setAddForm] = useState({
    entity_type: 'worker',
    entity_id: '',
    certificate_type: '',
    issue_date: new Date().toISOString().split('T')[0],
    expiry_date: '',
    notes: ''
  });
  const [addLoading, setAddLoading] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const token = localStorage.getItem('token');
      const headers = { Authorization: `Bearer ${token}` };
      
      const [certsRes, dashRes, typesRes, workersRes, vehiclesRes] = await Promise.all([
        axios.get(`${API}/certificates/all?status=${filterStatus}`, { headers }),
        axios.get(`${API}/certificates/expiring-dashboard?days=60`, { headers }),
        axios.get(`${API}/certificates/types`, { headers }),
        axios.get(`${API}/users`, { headers }),
        axios.get(`${API}/vehicles`, { headers })
      ]);
      
      setCertificates(certsRes.data);
      setDashboard(dashRes.data);
      setCertTypes(typesRes.data);
      setWorkers(workersRes.data.filter(u => u.tipo_dipendente === 'Teknik'));
      setVehicles(vehiclesRes.data);
    } catch (err) {
      console.error('Fetch error:', err);
      toast.error('Gabim në ngarkimin e të dhënave');
    } finally {
      setLoading(false);
    }
  }, [filterStatus]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleAddCertificate = async () => {
    if (!addForm.entity_id || !addForm.certificate_type || !addForm.expiry_date) {
      toast.error('Plotësoni të gjitha fushat e kërkuara');
      return;
    }

    setAddLoading(true);
    try {
      const token = localStorage.getItem('token');
      await axios.post(`${API}/certificates`, addForm, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success('Certifikata u shtua!');
      setShowAddDialog(false);
      setAddForm({
        entity_type: 'worker',
        entity_id: '',
        certificate_type: '',
        issue_date: new Date().toISOString().split('T')[0],
        expiry_date: '',
        notes: ''
      });
      fetchData();
    } catch (err) {
      console.error('Add error:', err);
      toast.error('Gabim në shtimin e certifikatës');
    } finally {
      setAddLoading(false);
    }
  };

  const handleDeleteCertificate = async (certId) => {
    if (!window.confirm('Jeni të sigurt që doni të fshini këtë certifikatë?')) return;
    
    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${API}/certificates/${certId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success('Certifikata u fshi');
      fetchData();
    } catch (err) {
      toast.error('Gabim në fshirjen e certifikatës');
    }
  };

  const getStatusBadge = (cert) => {
    if (cert.is_expired) {
      return <Badge variant="destructive">Skaduar</Badge>;
    }
    if (cert.days_until_expiry <= 7) {
      return <Badge className="bg-red-500">Kritik</Badge>;
    }
    if (cert.days_until_expiry <= 30) {
      return <Badge className="bg-orange-500">Paralajmërim</Badge>;
    }
    return <Badge className="bg-green-500">Aktiv</Badge>;
  };

  const filteredCertificates = certificates.filter(c => {
    if (filterType !== 'all' && c.entity_type !== filterType) return false;
    if (searchTerm && !c.entity_name?.toLowerCase().includes(searchTerm.toLowerCase()) &&
        !c.certificate_type?.toLowerCase().includes(searchTerm.toLowerCase())) return false;
    return true;
  });

  const getCertTypeName = (type, entityType) => {
    const types = entityType === 'worker' ? certTypes.workers : certTypes.vehicles;
    const found = types.find(t => t.id === type);
    return found?.name || type;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="w-12 h-12 text-brand-orange animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="font-barlow text-2xl md:text-3xl font-bold uppercase tracking-tight text-slate-800 dark:text-white flex items-center gap-2">
            <FileCheck className="w-8 h-8 text-brand-orange" />
            Certifikatat & Skadenca
          </h1>
          <p className="text-slate-500 text-sm mt-1">Menaxho certifikatat e punëtorëve dhe automjeteve</p>
        </div>
        <Button 
          onClick={() => setShowAddDialog(true)}
          className="bg-brand-orange hover:bg-brand-orange/90"
        >
          <Plus className="w-4 h-4 mr-2" />
          Shto Certifikatë
        </Button>
      </div>

      {/* Summary Cards */}
      {dashboard && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <Card className="bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800">
            <CardContent className="p-4 text-center">
              <AlertCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
              <p className="text-2xl font-bold text-red-600">{dashboard.summary?.expired || 0}</p>
              <p className="text-xs text-red-500">Skaduar</p>
            </CardContent>
          </Card>
          <Card className="bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800">
            <CardContent className="p-4 text-center">
              <AlertTriangle className="w-8 h-8 text-orange-500 mx-auto mb-2" />
              <p className="text-2xl font-bold text-orange-600">{dashboard.summary?.critical || 0}</p>
              <p className="text-xs text-orange-500">Kritik (7 ditë)</p>
            </CardContent>
          </Card>
          <Card className="bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800">
            <CardContent className="p-4 text-center">
              <Clock className="w-8 h-8 text-yellow-500 mx-auto mb-2" />
              <p className="text-2xl font-bold text-yellow-600">{dashboard.summary?.warning || 0}</p>
              <p className="text-xs text-yellow-500">30 ditë</p>
            </CardContent>
          </Card>
          <Card className="bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800">
            <CardContent className="p-4 text-center">
              <User className="w-8 h-8 text-blue-500 mx-auto mb-2" />
              <p className="text-2xl font-bold text-blue-600">{dashboard.summary?.workers_affected || 0}</p>
              <p className="text-xs text-blue-500">Punëtorë</p>
            </CardContent>
          </Card>
          <Card className="bg-purple-50 dark:bg-purple-900/20 border-purple-200 dark:border-purple-800">
            <CardContent className="p-4 text-center">
              <Car className="w-8 h-8 text-purple-500 mx-auto mb-2" />
              <p className="text-2xl font-bold text-purple-600">{dashboard.summary?.vehicles_affected || 0}</p>
              <p className="text-xs text-purple-500">Automjete</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters */}
      <Card className="bg-white dark:bg-slate-900">
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
                <Input
                  placeholder="Kërko për emër ose tip..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
            <Select value={filterType} onValueChange={setFilterType}>
              <SelectTrigger className="w-full md:w-48">
                <SelectValue placeholder="Tipi" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Të gjitha</SelectItem>
                <SelectItem value="worker">Punëtorë</SelectItem>
                <SelectItem value="vehicle">Automjete</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-full md:w-48">
                <SelectValue placeholder="Statusi" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Aktive</SelectItem>
                <SelectItem value="expired">Skaduar</SelectItem>
                <SelectItem value="renewed">Rinovuar</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Certificates List */}
      <Tabs defaultValue="list" className="space-y-4">
        <TabsList>
          <TabsTrigger value="list">Lista ({filteredCertificates.length})</TabsTrigger>
          <TabsTrigger value="expiring">Skadojnë Shpejt ({dashboard?.summary?.critical + dashboard?.summary?.warning || 0})</TabsTrigger>
        </TabsList>

        <TabsContent value="list">
          <Card className="bg-white dark:bg-slate-900">
            <CardContent className="p-0">
              {filteredCertificates.length === 0 ? (
                <div className="text-center py-12 text-slate-500">
                  <FileCheck className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>Nuk u gjetën certifikata</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 dark:bg-slate-800">
                      <tr>
                        <th className="text-left p-4 font-medium">Entiteti</th>
                        <th className="text-left p-4 font-medium">Certifikata</th>
                        <th className="text-left p-4 font-medium">Lëshuar</th>
                        <th className="text-left p-4 font-medium">Skadon</th>
                        <th className="text-center p-4 font-medium">Ditë</th>
                        <th className="text-center p-4 font-medium">Status</th>
                        <th className="text-center p-4 font-medium">Veprime</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCertificates.map((cert) => (
                        <tr key={cert.id} className="border-t dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800">
                          <td className="p-4">
                            <div className="flex items-center gap-2">
                              {cert.entity_type === 'worker' ? (
                                <User className="w-4 h-4 text-blue-500" />
                              ) : (
                                <Car className="w-4 h-4 text-purple-500" />
                              )}
                              <span className="font-medium">{cert.entity_name}</span>
                            </div>
                          </td>
                          <td className="p-4">{getCertTypeName(cert.certificate_type, cert.entity_type)}</td>
                          <td className="p-4 text-slate-500">{cert.issue_date}</td>
                          <td className="p-4">{cert.expiry_date}</td>
                          <td className="p-4 text-center">
                            <span className={`font-bold ${
                              cert.days_until_expiry < 0 ? 'text-red-600' :
                              cert.days_until_expiry <= 7 ? 'text-red-500' :
                              cert.days_until_expiry <= 30 ? 'text-orange-500' :
                              'text-green-500'
                            }`}>
                              {cert.days_until_expiry}
                            </span>
                          </td>
                          <td className="p-4 text-center">{getStatusBadge(cert)}</td>
                          <td className="p-4 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <Button size="sm" variant="ghost">
                                <Edit className="w-4 h-4" />
                              </Button>
                              <Button 
                                size="sm" 
                                variant="ghost" 
                                className="text-red-500"
                                onClick={() => handleDeleteCertificate(cert.id)}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="expiring">
          <div className="space-y-4">
            {/* Expired */}
            {dashboard?.expired?.length > 0 && (
              <Card className="bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800">
                <CardHeader>
                  <CardTitle className="text-lg text-red-600 flex items-center gap-2">
                    <AlertCircle className="w-5 h-5" />
                    Skaduar ({dashboard.expired.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {dashboard.expired.map((cert, idx) => (
                      <div key={idx} className="flex justify-between items-center p-3 bg-white dark:bg-slate-800 rounded-lg">
                        <div className="flex items-center gap-3">
                          {cert.entity_type === 'worker' ? <User className="w-4 h-4" /> : <Car className="w-4 h-4" />}
                          <div>
                            <p className="font-medium">{cert.entity_name}</p>
                            <p className="text-xs text-slate-500">{getCertTypeName(cert.certificate_type, cert.entity_type)}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-red-600 font-bold">{cert.days_until_expiry} ditë</p>
                          <p className="text-xs text-slate-500">{cert.expiry_date}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Critical */}
            {dashboard?.critical?.length > 0 && (
              <Card className="bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800">
                <CardHeader>
                  <CardTitle className="text-lg text-orange-600 flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5" />
                    Kritike - Brenda 7 ditëve ({dashboard.critical.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {dashboard.critical.map((cert, idx) => (
                      <div key={idx} className="flex justify-between items-center p-3 bg-white dark:bg-slate-800 rounded-lg">
                        <div className="flex items-center gap-3">
                          {cert.entity_type === 'worker' ? <User className="w-4 h-4" /> : <Car className="w-4 h-4" />}
                          <div>
                            <p className="font-medium">{cert.entity_name}</p>
                            <p className="text-xs text-slate-500">{getCertTypeName(cert.certificate_type, cert.entity_type)}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-orange-600 font-bold">{cert.days_until_expiry} ditë</p>
                          <p className="text-xs text-slate-500">{cert.expiry_date}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Warning */}
            {dashboard?.warning?.length > 0 && (
              <Card className="bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800">
                <CardHeader>
                  <CardTitle className="text-lg text-yellow-600 flex items-center gap-2">
                    <Clock className="w-5 h-5" />
                    Paralajmërim - Brenda 30 ditëve ({dashboard.warning.length})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {dashboard.warning.map((cert, idx) => (
                      <div key={idx} className="flex justify-between items-center p-3 bg-white dark:bg-slate-800 rounded-lg">
                        <div className="flex items-center gap-3">
                          {cert.entity_type === 'worker' ? <User className="w-4 h-4" /> : <Car className="w-4 h-4" />}
                          <div>
                            <p className="font-medium">{cert.entity_name}</p>
                            <p className="text-xs text-slate-500">{getCertTypeName(cert.certificate_type, cert.entity_type)}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-yellow-600 font-bold">{cert.days_until_expiry} ditë</p>
                          <p className="text-xs text-slate-500">{cert.expiry_date}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Add Certificate Dialog */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="w-5 h-5 text-brand-orange" />
              Shto Certifikatë
            </DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4">
            <div>
              <Label>Tipi i Entitetit</Label>
              <Select 
                value={addForm.entity_type} 
                onValueChange={(v) => setAddForm(prev => ({ ...prev, entity_type: v, entity_id: '', certificate_type: '' }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="worker">Punëtor</SelectItem>
                  <SelectItem value="vehicle">Automjet</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>
                {addForm.entity_type === 'worker' ? 'Punëtori' : 'Automjeti'}
              </Label>
              <Select 
                value={addForm.entity_id} 
                onValueChange={(v) => setAddForm(prev => ({ ...prev, entity_id: v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Zgjidh..." />
                </SelectTrigger>
                <SelectContent>
                  {addForm.entity_type === 'worker' ? (
                    workers.map(w => (
                      <SelectItem key={w.id} value={w.id}>{w.full_name}</SelectItem>
                    ))
                  ) : (
                    vehicles.map(v => (
                      <SelectItem key={v.id} value={v.id}>{v.targa} - {v.marca} {v.modello}</SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Tipi i Certifikatës</Label>
              <Select 
                value={addForm.certificate_type} 
                onValueChange={(v) => setAddForm(prev => ({ ...prev, certificate_type: v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Zgjidh..." />
                </SelectTrigger>
                <SelectContent>
                  {(addForm.entity_type === 'worker' ? certTypes.workers : certTypes.vehicles).map(t => (
                    <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Data e Lëshimit</Label>
                <Input
                  type="date"
                  value={addForm.issue_date}
                  onChange={(e) => setAddForm(prev => ({ ...prev, issue_date: e.target.value }))}
                />
              </div>
              <div>
                <Label>Data e Skadencës</Label>
                <Input
                  type="date"
                  value={addForm.expiry_date}
                  onChange={(e) => setAddForm(prev => ({ ...prev, expiry_date: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <Label>Shënime (opsionale)</Label>
              <Input
                value={addForm.notes}
                onChange={(e) => setAddForm(prev => ({ ...prev, notes: e.target.value }))}
                placeholder="Shënime..."
              />
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddDialog(false)}>
              Anulo
            </Button>
            <Button 
              onClick={handleAddCertificate}
              disabled={addLoading}
              className="bg-brand-orange hover:bg-brand-orange/90"
            >
              {addLoading ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Plus className="w-4 h-4 mr-2" />
              )}
              Shto
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CertificatesPage;
