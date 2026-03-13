import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { Textarea } from '../components/ui/textarea';
import { 
  Calendar, Plus, Check, X, Clock, User, FileText, 
  Umbrella, Thermometer, AlertTriangle, Trash2
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const LEAVE_TYPES = {
  ferie: { label: 'Pushime', icon: Umbrella, color: 'bg-blue-100 text-blue-700' },
  permesso: { label: 'Leje', icon: Clock, color: 'bg-purple-100 text-purple-700' },
  malattia: { label: 'Sëmundje', icon: Thermometer, color: 'bg-red-100 text-red-700' },
  altro: { label: 'Tjetër', icon: FileText, color: 'bg-slate-100 text-slate-700' }
};

const STATUS_BADGES = {
  pending: { label: 'Në Pritje', color: 'bg-amber-100 text-amber-700' },
  approved: { label: 'Aprovuar', color: 'bg-green-100 text-green-700' },
  rejected: { label: 'Refuzuar', color: 'bg-red-100 text-red-700' }
};

const LeaveManagementPage = () => {
  const { user } = useAuth();
  const [requests, setRequests] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [calendarData, setCalendarData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [showApproveDialog, setShowApproveDialog] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));

  const [formData, setFormData] = useState({
    user_id: '',
    leave_type: 'ferie',
    start_date: '',
    end_date: '',
    notes: ''
  });

  const isAdmin = user?.role === 'dirigente' || user?.role === 'supervisor';

  useEffect(() => {
    fetchData();
  }, [statusFilter, selectedMonth]);

  const fetchData = async () => {
    try {
      const token = localStorage.getItem('token');
      const headers = { Authorization: `Bearer ${token}` };

      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.append('status', statusFilter);
      params.append('month', selectedMonth);

      const [reqRes, empRes, calRes] = await Promise.all([
        axios.get(`${API}/leave-requests?${params}`, { headers }),
        isAdmin ? axios.get(`${API}/users`, { headers }) : Promise.resolve({ data: [] }),
        isAdmin ? axios.get(`${API}/leave-calendar?month=${selectedMonth}`, { headers }) : Promise.resolve({ data: { leaves: [] } })
      ]);

      setRequests(reqRes.data);
      setEmployees(empRes.data);
      setCalendarData(calRes.data.leaves || []);
    } catch (err) {
      console.error('Error:', err);
      toast.error('Gabim në ngarkimin e të dhënave');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!formData.start_date || !formData.end_date) {
      toast.error('Zgjidhni datat');
      return;
    }

    // If not admin, user_id is self
    const submitData = {
      ...formData,
      user_id: isAdmin && formData.user_id ? formData.user_id : user.id
    };

    try {
      const token = localStorage.getItem('token');
      await axios.post(`${API}/leave-requests`, submitData, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success('Kërkesa u dërgua');
      setShowNewDialog(false);
      setFormData({ user_id: '', leave_type: 'ferie', start_date: '', end_date: '', notes: '' });
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Gabim');
    }
  };

  const handleApprove = async (status) => {
    if (!selectedRequest) return;

    try {
      const token = localStorage.getItem('token');
      await axios.put(`${API}/leave-requests/${selectedRequest.id}`, { status }, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success(status === 'approved' ? 'Kërkesa u aprovua' : 'Kërkesa u refuzua');
      setShowApproveDialog(false);
      setSelectedRequest(null);
      fetchData();
    } catch (err) {
      toast.error('Gabim');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Fshi kërkesën?')) return;

    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${API}/leave-requests/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      toast.success('Kërkesa u fshi');
      fetchData();
    } catch (err) {
      toast.error('Gabim');
    }
  };

  // Generate calendar days
  const generateCalendarDays = () => {
    const [year, month] = selectedMonth.split('-').map(Number);
    const firstDay = new Date(year, month - 1, 1);
    const lastDay = new Date(year, month, 0);
    const days = [];

    // Add empty cells for days before first day of month
    for (let i = 0; i < firstDay.getDay(); i++) {
      days.push({ empty: true });
    }

    // Add days of month
    for (let d = 1; d <= lastDay.getDate(); d++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const leaves = calendarData.filter(l => 
        l.start_date <= dateStr && l.end_date >= dateStr
      );
      days.push({ day: d, date: dateStr, leaves });
    }

    return days;
  };

  const calendarDays = generateCalendarDays();

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="font-barlow text-2xl md:text-3xl font-bold uppercase tracking-tight text-slate-800 dark:text-white">
            {isAdmin ? 'Menaxhimi i Pushimeve' : 'Pushimet e Mia'}
          </h1>
          <p className="text-slate-500 text-sm mt-1">Pushime, leje, sëmundje</p>
        </div>
        <Button onClick={() => setShowNewDialog(true)} className="bg-brand-orange hover:bg-brand-orange/90">
          <Plus className="w-4 h-4 mr-2" />
          Kërkesë e Re
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <Select value={selectedMonth} onValueChange={setSelectedMonth}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Array.from({ length: 12 }, (_, i) => {
              const date = new Date();
              date.setMonth(date.getMonth() - i + 3);
              const value = date.toISOString().slice(0, 7);
              return (
                <SelectItem key={value} value={value}>
                  {date.toLocaleDateString('sq-AL', { month: 'long', year: 'numeric' })}
                </SelectItem>
              );
            })}
          </SelectContent>
        </Select>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Të gjitha</SelectItem>
            <SelectItem value="pending">Në Pritje</SelectItem>
            <SelectItem value="approved">Aprovuara</SelectItem>
            <SelectItem value="rejected">Refuzuara</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Requests List */}
        <div className="lg:col-span-2">
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader>
              <CardTitle className="text-sm uppercase">Kërkesat</CardTitle>
            </CardHeader>
            <CardContent>
              {requests.length > 0 ? (
                <div className="space-y-3">
                  {requests.map((req) => {
                    const typeInfo = LEAVE_TYPES[req.leave_type] || LEAVE_TYPES.altro;
                    const statusInfo = STATUS_BADGES[req.status] || STATUS_BADGES.pending;
                    const TypeIcon = typeInfo.icon;

                    return (
                      <div key={req.id} className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${typeInfo.color}`}>
                          <TypeIcon className="w-5 h-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{req.user_name}</span>
                            <Badge className={statusInfo.color}>{statusInfo.label}</Badge>
                          </div>
                          <p className="text-sm text-slate-500">
                            {typeInfo.label}: {req.start_date} - {req.end_date} ({req.days} ditë)
                          </p>
                          {req.notes && <p className="text-xs text-slate-400 mt-1">{req.notes}</p>}
                        </div>
                        <div className="flex gap-1">
                          {isAdmin && req.status === 'pending' && (
                            <>
                              <Button size="sm" variant="ghost" className="text-green-600" onClick={() => { setSelectedRequest(req); setShowApproveDialog(true); }}>
                                <Check className="w-4 h-4" />
                              </Button>
                            </>
                          )}
                          {(req.status === 'pending' || isAdmin) && (
                            <Button size="sm" variant="ghost" className="text-red-500" onClick={() => handleDelete(req.id)}>
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-8 text-slate-500">
                  <Calendar className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p>Asnjë kërkesë</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Calendar View (Admin only) */}
        {isAdmin && (
          <div>
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
              <CardHeader>
                <CardTitle className="text-sm uppercase">Kalendari</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-7 gap-1 text-xs">
                  {['Di', 'Hë', 'Ma', 'Më', 'En', 'Pr', 'Sh'].map(d => (
                    <div key={d} className="text-center font-medium text-slate-500 py-1">{d}</div>
                  ))}
                  {calendarDays.map((d, idx) => (
                    <div 
                      key={idx} 
                      className={`aspect-square p-1 rounded text-center ${
                        d.empty ? '' : 
                        d.leaves?.length > 0 ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700' : 
                        'bg-slate-50 dark:bg-slate-800'
                      }`}
                    >
                      {!d.empty && (
                        <>
                          <span className="text-[10px]">{d.day}</span>
                          {d.leaves?.length > 0 && (
                            <div className="text-[8px] text-blue-600">{d.leaves.length}</div>
                          )}
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      {/* New Request Dialog */}
      <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Kërkesë e Re për Pushim</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {isAdmin && (
              <div>
                <Label>Punonjësi</Label>
                <Select value={formData.user_id} onValueChange={(v) => setFormData({ ...formData, user_id: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Zgjidh punonjësin" />
                  </SelectTrigger>
                  <SelectContent>
                    {employees.map(e => (
                      <SelectItem key={e.id} value={e.id}>{e.full_name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div>
              <Label>Lloji</Label>
              <Select value={formData.leave_type} onValueChange={(v) => setFormData({ ...formData, leave_type: v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(LEAVE_TYPES).map(([key, val]) => (
                    <SelectItem key={key} value={key}>{val.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Data Fillimit</Label>
                <Input type="date" value={formData.start_date} onChange={(e) => setFormData({ ...formData, start_date: e.target.value })} />
              </div>
              <div>
                <Label>Data Mbarimit</Label>
                <Input type="date" value={formData.end_date} onChange={(e) => setFormData({ ...formData, end_date: e.target.value })} />
              </div>
            </div>
            <div>
              <Label>Shënime (opsional)</Label>
              <Textarea value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} placeholder="Arsyeja..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowNewDialog(false)}>Anulo</Button>
            <Button onClick={handleCreate}>Dërgo Kërkesën</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Approve Dialog */}
      <Dialog open={showApproveDialog} onOpenChange={setShowApproveDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Aprovimi i Kërkesës</DialogTitle>
          </DialogHeader>
          {selectedRequest && (
            <div className="space-y-4">
              <p><strong>{selectedRequest.user_name}</strong> kërkon {LEAVE_TYPES[selectedRequest.leave_type]?.label || 'pushim'}:</p>
              <p className="text-lg font-mono">{selectedRequest.start_date} - {selectedRequest.end_date}</p>
              <p className="text-sm text-slate-500">{selectedRequest.days} ditë</p>
              {selectedRequest.notes && <p className="text-sm bg-slate-100 dark:bg-slate-800 p-2 rounded">{selectedRequest.notes}</p>}
            </div>
          )}
          <DialogFooter className="flex gap-2">
            <Button variant="outline" onClick={() => setShowApproveDialog(false)}>Anulo</Button>
            <Button variant="destructive" onClick={() => handleApprove('rejected')}>
              <X className="w-4 h-4 mr-1" />
              Refuzo
            </Button>
            <Button className="bg-green-600 hover:bg-green-700" onClick={() => handleApprove('approved')}>
              <Check className="w-4 h-4 mr-1" />
              Aprovo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default LeaveManagementPage;
