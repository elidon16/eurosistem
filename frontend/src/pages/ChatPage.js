import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { ScrollArea } from '../components/ui/scroll-area';
import { Checkbox } from '../components/ui/checkbox';
import { 
  MessageSquare, Plus, Users, Send, Search,
  User, Check, CheckCheck, ArrowLeft, MoreVertical,
  Phone, Video, Smile, Paperclip, Mic, X,
  FileText, Image, Download, Play, Pause, Square, Camera
} from 'lucide-react';
import { toast } from 'sonner';
import EmojiPicker from 'emoji-picker-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const WS_URL = `${process.env.REACT_APP_BACKEND_URL.replace('http', 'ws')}/api/ws`;

const ChatPage = () => {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [groups, setGroups] = useState([]);
  const [users, setUsers] = useState([]);
  const [cantieri, setCantieri] = useState([]);
  const [messages, setMessages] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [selectedUser, setSelectedUser] = useState(null);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [showNewGroupDialog, setShowNewGroupDialog] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showMobileChat, setShowMobileChat] = useState(false);
  const messagesEndRef = useRef(null);
  
  // New group form
  const [groupName, setGroupName] = useState('');
  const [groupMembers, setGroupMembers] = useState([]);

  // File & Voice states
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  // Typing indicator state
  const [typingUsers, setTypingUsers] = useState([]);
  const typingTimeoutRef = useRef({});

  // Request notification permission on mount
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  // Send browser push notification
  const sendPushNotification = (title, body, icon) => {
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, {
          body: body,
          icon: icon || '/logo192.png',
          badge: '/logo192.png',
          tag: 'eurosistem-chat',
          renotify: true,
          silent: false
        });
      } catch (err) {
        console.error('Notification error:', err);
      }
    }
  };
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordingIntervalRef = useRef(null);
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);

  // Voice recording functions
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        audioChunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const audioFile = new File([audioBlob], `voice_${Date.now()}.webm`, { type: 'audio/webm' });
        stream.getTracks().forEach(track => track.stop());
        await sendMessage(null, 'voice', audioFile, recordingTime);
        setRecordingTime(0);
      };

      mediaRecorder.start();
      setIsRecording(true);
      recordingIntervalRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    } catch (err) {
      console.error('Error starting recording:', err);
      toast.error('Impossibile avviare la registrazione. Verifica i permessi del microfono.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    if (recordingIntervalRef.current) {
      clearInterval(recordingIntervalRef.current);
      recordingIntervalRef.current = null;
    }
  };

  const cancelRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.ondataavailable = null;
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    setRecordingTime(0);
    if (recordingIntervalRef.current) {
      clearInterval(recordingIntervalRef.current);
      recordingIntervalRef.current = null;
    }
  };

  const formatRecordingTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleFileSelect = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setShowAttachMenu(false);
    const isImage = file.type.startsWith('image/');
    await sendMessage(null, isImage ? 'image' : 'file', file);
    e.target.value = '';
  };

  const handleImageSelect = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setShowAttachMenu(false);
    await sendMessage(null, 'image', file);
    e.target.value = '';
  };

  const fetchMessagesCallback = useCallback(async () => {
    if (selectedGroup || selectedUser) {
      try {
        let url = `${API}/chat/messages`;
        if (selectedGroup) {
          url += `?group_id=${selectedGroup.id}`;
        } else if (selectedUser) {
          url += `?recipient_id=${selectedUser.id}`;
        }
        const res = await axios.get(url);
        setMessages(res.data.reverse());
      } catch (err) {
        console.error("Error fetching messages:", err);
      }
    }
  }, [selectedGroup, selectedUser]);

  const fetchDataCallback = useCallback(async () => {
    try {
      const [groupsRes, usersRes, cantieriRes] = await Promise.all([
        axios.get(`${API}/chat/groups`),
        axios.get(`${API}/users`),
        axios.get(`${API}/cantieri`)
      ]);
      setGroups(groupsRes.data);
      setUsers(usersRes.data.filter(u => u.id !== user?.id && u.active));
      setCantieri(cantieriRes.data);
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchDataCallback();
  }, [fetchDataCallback]);

  useEffect(() => {
    fetchMessagesCallback();
  }, [selectedGroup, selectedUser, fetchMessagesCallback]);

  const ws = useRef(null);

  useEffect(() => {
    if (!user || !user.token) return;

    const connectWebSocket = () => {
      ws.current = new WebSocket(`${WS_URL}/${user.token}`);

      ws.current.onopen = () => {
        console.log('WebSocket connected');
        if (selectedGroup) {
          ws.current.send(JSON.stringify({ type: "join_group", group_id: selectedGroup.id }));
        }
      };

      ws.current.onmessage = (event) => {
        const data = JSON.parse(event.data);
        console.log("Received WS data:", data);

        // ---- Gestione eventi speciali ----

        // Typing indicator
        if (data.event === 'typing') {
          if (data.sender_id !== user.id) {
            setTypingUsers(prev => {
              if (!prev.find(u => u.id === data.sender_id)) {
                return [...prev, { id: data.sender_id, name: data.sender_name }];
              }
              return prev;
            });
            // Rimuovi l'indicatore dopo 3 secondi
            if (typingTimeoutRef.current[data.sender_id]) {
              clearTimeout(typingTimeoutRef.current[data.sender_id]);
            }
            typingTimeoutRef.current[data.sender_id] = setTimeout(() => {
              setTypingUsers(prev => prev.filter(u => u.id !== data.sender_id));
            }, 3000);
          }
          return;
        }

        // Read receipt: aggiorna lo stato dei messaggi
        if (data.event === 'read_receipt') {
          setMessages(prevMessages => 
            prevMessages.map(msg => {
              if (data.message_ids.includes(msg._id || msg.id)) {
                return {
                  ...msg,
                  read_by: [...(msg.read_by || []), data.reader_id]
                };
              }
              return msg;
            })
          );
          return;
        }

        // Delivery receipt: aggiorna lo stato dei messaggi
        if (data.event === 'delivery_receipt') {
          setMessages(prevMessages => 
            prevMessages.map(msg => {
              if (data.message_ids.includes(msg._id || msg.id)) {
                return {
                  ...msg,
                  delivered_to: [...(msg.delivered_to || []), data.deliverer_id]
                };
              }
              return msg;
            })
          );
          return;
        }

        // ---- Messaggio normale ----
        const receivedMessage = data;

        // Notifica push se il messaggio non è nella conversazione corrente o la finestra non è in focus
        if (receivedMessage.sender_id !== user.id) {
          const isCurrentConversation = 
            (selectedGroup && receivedMessage.group_id === selectedGroup.id) ||
            (selectedUser && receivedMessage.sender_id === selectedUser.id);
          
          if (!isCurrentConversation || document.hidden) {
            const msgContent = receivedMessage.type === 'voice' ? 'Messaggio vocale' :
                              receivedMessage.type === 'image' ? 'Foto' :
                              receivedMessage.type === 'file' ? (receivedMessage.file_name || 'File') :
                              (receivedMessage.content || '');
            sendPushNotification(
              receivedMessage.group_id ? `${receivedMessage.sender_name} in ${receivedMessage.group_name || 'Gruppo'}` : receivedMessage.sender_name,
              msgContent.substring(0, 100)
            );
          }

          // Invia delivery receipt
          if (ws.current && ws.current.readyState === WebSocket.OPEN) {
            ws.current.send(JSON.stringify({
              type: 'delivery_receipt',
              message_ids: [receivedMessage._id || receivedMessage.id],
              sender_id: receivedMessage.sender_id
            }));
          }
        }

        // Aggiungi il messaggio solo se appartiene alla conversazione corrente
        setMessages((prevMessages) => {
          if ((selectedGroup && receivedMessage.group_id === selectedGroup.id) ||
              (selectedUser && ((receivedMessage.sender_id === selectedUser.id && receivedMessage.recipient_id === user.id) || (receivedMessage.recipient_id === selectedUser.id && receivedMessage.sender_id === user.id)))) {
            // Evita duplicati
            const exists = prevMessages.find(m => (m._id || m.id) === (receivedMessage._id || receivedMessage.id));
            if (exists) return prevMessages;
            
            // Se il messaggio è nella chat attiva e non l'ho inviato io, segna come letto immediatamente
            if (receivedMessage.sender_id !== user.id && !document.hidden) {
              sendReadReceipt(
                [receivedMessage._id || receivedMessage.id], 
                receivedMessage.sender_id, 
                receivedMessage.group_id
              );
            }
            
            return [...prevMessages, receivedMessage];
          }
          return prevMessages;
        });
      };

      ws.current.onclose = () => {
        console.log('WebSocket disconnected');
      };

      ws.current.onerror = (error) => {
        console.error('WebSocket error:', error);
      };
    };

    connectWebSocket();

    return () => {
      if (ws.current) {
        if (selectedGroup) {
          ws.current.send(JSON.stringify({ type: "leave_group", group_id: selectedGroup.id }));
        }
        ws.current.close();
      }
    };
  }, [user, selectedGroup, selectedUser]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (e, messageType = 'text', file = null, duration = null) => {
    e?.preventDefault();
    if (messageType === 'text' && !newMessage.trim()) return;
    if (messageType !== 'text' && !file) return;

    let fileUrl = null;
    let fileName = null;

    if (file) {
      const formData = new FormData();
      formData.append('file', file);
      try {
        const uploadRes = await axios.post(`${API}/chat/upload-file`, formData, {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        });
        fileUrl = uploadRes.data.file_url;
        fileName = uploadRes.data.file_name;
      } catch (err) {
        toast.error(t('file_upload_error') || 'Errore durante l\'upload del file');
        console.error('File upload error:', err);
        return;
      }
    }

    const messagePayload = {
      group_id: selectedGroup?.id || null,
      recipient_id: selectedUser?.id || null,
      content: messageType === 'text' ? newMessage : null,
      type: messageType,
      file_url: fileUrl,
      file_name: fileName,
      duration: duration,
      sender_id: user.id,
      sender_name: user.full_name
    };

    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify(messagePayload));
      setNewMessage('');
      setMessages((prevMessages) => [...prevMessages, { ...messagePayload, created_at: new Date().toISOString(), _id: `temp-${Date.now()}` }]);
    } else {
      try {
        const res = await axios.post(`${API}/chat/messages`, messagePayload);
        setNewMessage('');
        // Aggiungi immediatamente il messaggio alla lista
        setMessages((prevMessages) => [...prevMessages, res.data]);
      } catch (err) {
        toast.error(t('error'));
        console.error('HTTP POST message error:', err);
      }
    }
  };

  const createGroup = async () => {
    if (!groupName || groupMembers.length === 0) {
      toast.error(t('fill_required_fields') || 'Compila i campi obbligatori');
      return;
    }
    
    try {
      await axios.post(`${API}/chat/groups`, {
        name: groupName,
        members: [...groupMembers, user.id],
        cantiere_id: null
      });
      toast.success(t('group_created') || 'Gruppo creato');
      setShowNewGroupDialog(false);
      setGroupName('');
      setGroupMembers([]);
      fetchDataCallback();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  // Invia typing indicator tramite WebSocket
  const sendTypingIndicator = () => {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify({
        type: 'typing',
        group_id: selectedGroup?.id || null,
        recipient_id: selectedUser?.id || null
      }));
    }
  };

  // Invia read receipt tramite WebSocket
  const sendReadReceipt = (messageIds, senderId, groupId) => {
    if (ws.current && ws.current.readyState === WebSocket.OPEN && messageIds.length > 0) {
      ws.current.send(JSON.stringify({
        type: 'read_receipt',
        message_ids: messageIds,
        sender_id: senderId || null,
        group_id: groupId || null
      }));
    }
  };

  const selectConversation = async (type, item) => {
    setTypingUsers([]); // Reset typing users quando si cambia conversazione
    if (type === 'group') {
      setSelectedGroup(item);
      setSelectedUser(null);
      // Segna tutti i messaggi come letti via HTTP
      try {
        const res = await axios.put(`${API}/chat/messages/mark-all-read?group_id=${item.id}`);
        // Invia read receipt via WebSocket per aggiornare le spunte in tempo reale
        if (res.data?.updated_ids && res.data.updated_ids.length > 0) {
          sendReadReceipt(res.data.updated_ids, null, item.id);
        }
      } catch (err) {
        console.error('Error marking messages read:', err);
      }
    } else {
      setSelectedUser(item);
      setSelectedGroup(null);
      // Segna tutti i messaggi come letti via HTTP
      try {
        const res = await axios.put(`${API}/chat/messages/mark-all-read?sender_id=${item.id}`);
        // Invia read receipt via WebSocket per aggiornare le spunte in tempo reale
        if (res.data?.updated_ids && res.data.updated_ids.length > 0) {
          sendReadReceipt(res.data.updated_ids, item.id, null);
        }
      } catch (err) {
        console.error('Error marking messages read:', err);
      }
    }
    setShowMobileChat(true);
  };

  const getInitials = (name) => {
    return name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '?';
  };

  const getAvatarColor = (name) => {
    const colors = [
      'bg-emerald-500', 'bg-blue-500', 'bg-purple-500', 'bg-pink-500',
      'bg-amber-500', 'bg-cyan-500', 'bg-red-500', 'bg-indigo-500'
    ];
    const index = name?.charCodeAt(0) % colors.length || 0;
    return colors[index];
  };

  // Combine groups and users for display - sorted by unread first, then by last message
  const allConversations = [
    ...groups.map(g => ({ ...g, type: 'group', name: g.name })),
    ...users.map(u => ({ ...u, type: 'user', name: u.full_name, last_message_at: u.last_message_at }))
  ]
    .filter(c => c.name?.toLowerCase().includes(searchQuery.toLowerCase()))
    .sort((a, b) => {
      // Prima le chat non lette
      const aUnread = a.unread_count || 0;
      const bUnread = b.unread_count || 0;
      if (aUnread > 0 && bUnread === 0) return -1;
      if (bUnread > 0 && aUnread === 0) return 1;
      
      // Poi per data ultimo messaggio (più recente prima)
      const aDate = a.last_message_at ? new Date(a.last_message_at) : new Date(0);
      const bDate = b.last_message_at ? new Date(b.last_message_at) : new Date(0);
      return bDate - aDate;
    });

  const formatTime = (dateStr) => {
    const date = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    
    if (date.toDateString() === today.toDateString()) {
      return date.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    } else if (date.toDateString() === yesterday.toDateString()) {
      return 'Ieri';
    } else {
      return date.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' });
    }
  };

  const groupMessagesByDate = (msgs) => {
    const grouped = {};
    msgs.forEach(msg => {
      const date = new Date(msg.created_at).toLocaleDateString('it-IT', { 
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' 
      });
      if (!grouped[date]) grouped[date] = [];
      grouped[date].push(msg);
    });
    return grouped;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[calc(100vh-120px)]">
        <div className="animate-spin w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-120px)] bg-slate-100 dark:bg-slate-900 rounded-lg overflow-hidden" data-testid="chat-page">
      <div className="flex h-full">
        {/* Sidebar - Chat List (WhatsApp style) */}
        <div className={`w-full md:w-96 flex-shrink-0 bg-white dark:bg-slate-800 border-r border-slate-200 dark:border-slate-700 flex flex-col ${showMobileChat ? 'hidden md:flex' : 'flex'}`}>
          {/* Header */}
          <div className="p-4 bg-slate-100 dark:bg-slate-900 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-full ${getAvatarColor(user?.full_name)} flex items-center justify-center text-white font-semibold`}>
                {getInitials(user?.full_name)}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Dialog open={showNewGroupDialog} onOpenChange={setShowNewGroupDialog}>
                <DialogTrigger asChild>
                  <Button size="icon" variant="ghost" className="rounded-full" data-testid="new-group-btn">
                    <Users className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-md">
                  <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                      <Users className="w-5 h-5 text-emerald-500" />
                      {t('new_group') || 'Nuovo Gruppo'}
                    </DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 pt-4">
                    <div>
                      <Label>{t('group_name') || 'Nome Gruppo'} *</Label>
                      <Input
                        value={groupName}
                        onChange={(e) => setGroupName(e.target.value)}
                        placeholder="Es: Team Cantiere Milano"
                        className="mt-1"
                        data-testid="group-name-input"
                      />
                    </div>
                    <div>
                      <Label>{t('add_members') || 'Aggiungi Partecipanti'} *</Label>
                      <ScrollArea className="h-64 mt-2 border rounded-lg p-2">
                        {users.map((u) => (
                          <div
                            key={u.id}
                            className="flex items-center gap-3 p-2 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                            onClick={() => {
                              if (groupMembers.includes(u.id)) {
                                setGroupMembers(groupMembers.filter(id => id !== u.id));
                              } else {
                                setGroupMembers([...groupMembers, u.id]);
                              }
                            }}
                          >
                            <Checkbox checked={groupMembers.includes(u.id)} />
                            <div className={`w-10 h-10 rounded-full ${getAvatarColor(u.full_name)} flex items-center justify-center text-white font-semibold text-sm`}>
                              {getInitials(u.full_name)}
                            </div>
                            <div className="flex-1">
                              <p className="font-medium text-sm">{u.full_name}</p>
                              <p className="text-xs text-slate-500">{u.role}</p>
                            </div>
                          </div>
                        ))}
                      </ScrollArea>
                      {groupMembers.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {groupMembers.map(id => {
                            const member = users.find(u => u.id === id);
                            return member ? (
                              <Badge key={id} variant="secondary" className="gap-1">
                                {member.full_name}
                                <X className="w-3 h-3 cursor-pointer" onClick={() => setGroupMembers(groupMembers.filter(m => m !== id))} />
                              </Badge>
                            ) : null;
                          })}
                        </div>
                      )}
                    </div>
                    <Button onClick={createGroup} className="w-full bg-emerald-500 hover:bg-emerald-600" data-testid="create-group-btn">
                      <Users className="w-4 h-4 mr-2" />
                      {t('create_group') || 'Crea Gruppo'}
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
              <Button size="icon" variant="ghost" className="rounded-full">
                <MoreVertical className="w-5 h-5 text-slate-600 dark:text-slate-300" />
              </Button>
            </div>
          </div>
          
          {/* Search */}
          <div className="p-2 bg-white dark:bg-slate-800">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <Input
                placeholder={t('search') || 'Cerca o inizia una nuova chat'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 bg-slate-100 dark:bg-slate-900 border-0 rounded-lg"
              />
            </div>
          </div>
          
          {/* Chat List */}
          <ScrollArea className="flex-1">
            {allConversations.map((conv) => {
              const isSelected = conv.type === 'group' 
                ? selectedGroup?.id === conv.id 
                : selectedUser?.id === conv.id;
              
              return (
                <div
                  key={`${conv.type}-${conv.id}`}
                  onClick={() => selectConversation(conv.type, conv)}
                  className={`flex items-center gap-3 p-3 cursor-pointer border-b border-slate-100 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/50 ${
                    isSelected ? 'bg-slate-100 dark:bg-slate-700' : ''
                  }`}
                >
                  <div className={`w-12 h-12 rounded-full ${getAvatarColor(conv.name)} flex items-center justify-center text-white font-semibold`}>
                    {conv.type === 'group' ? (
                      <Users className="w-6 h-6" />
                    ) : (
                      getInitials(conv.name)
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <p className={`font-semibold truncate ${conv.unread_count > 0 ? 'text-slate-900 dark:text-white' : 'text-slate-700 dark:text-slate-300'}`}>
                        {conv.name}
                      </p>
                      <span className={`text-xs ${conv.unread_count > 0 ? 'text-emerald-500 font-semibold' : 'text-slate-500'}`}>
                        {conv.last_message_at ? formatTime(conv.last_message_at) : ''}
                      </span>
                    </div>
                    <div className="flex items-center justify-between mt-1">
                      <p className="text-sm text-slate-500 truncate flex items-center gap-1">
                        {conv.last_message && (
                          <>
                            {conv.last_message_sender_id === user.id && (
                              <CheckCheck className="w-4 h-4 text-sky-500 flex-shrink-0" />
                            )}
                            <span className="truncate">
                              {conv.type === 'group' && conv.last_message_sender_id !== user.id && (
                                <span className="font-medium">{conv.last_message_sender_name}: </span>
                              )}
                              {conv.last_message}
                            </span>
                          </>
                        )}
                        {!conv.last_message && conv.type === 'group' && (
                          <span className="flex items-center gap-1">
                            <Users className="w-3 h-3" />
                            {conv.member_names?.length || 0} {t('members') || 'membri'}
                          </span>
                        )}
                        {!conv.last_message && conv.type === 'user' && (
                          <Badge variant="outline" className="text-xs">{conv.role}</Badge>
                        )}
                      </p>
                      {conv.unread_count > 0 && (
                        <span className="bg-emerald-500 text-white text-xs rounded-full min-w-[20px] h-5 flex items-center justify-center px-1.5">
                          {conv.unread_count}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </ScrollArea>
        </div>

        {/* Main Chat Area (WhatsApp style) */}
        <div className={`flex-1 flex flex-col ${!showMobileChat ? 'hidden md:flex' : 'flex'}`}>
          {(selectedGroup || selectedUser) ? (
            <>
              {/* Chat Header */}
              <div className="bg-slate-100 dark:bg-slate-900 p-3 flex items-center gap-3 border-b border-slate-200 dark:border-slate-700">
                <Button 
                  size="icon" 
                  variant="ghost" 
                  className="md:hidden rounded-full"
                  onClick={() => setShowMobileChat(false)}
                >
                  <ArrowLeft className="w-5 h-5" />
                </Button>
                <div className={`w-10 h-10 rounded-full ${getAvatarColor(selectedGroup?.name || selectedUser?.full_name)} flex items-center justify-center text-white font-semibold`}>
                  {selectedGroup ? (
                    <Users className="w-5 h-5" />
                  ) : (
                    getInitials(selectedUser?.full_name)
                  )}
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-slate-800 dark:text-white">
                    {selectedGroup?.name || selectedUser?.full_name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {typingUsers.length > 0 ? (
                      <span className="text-emerald-500 font-medium animate-pulse">
                        {typingUsers.length === 1 
                          ? `${typingUsers[0].name} sta scrivendo...` 
                          : `${typingUsers.map(u => u.name).join(', ')} stanno scrivendo...`}
                      </span>
                    ) : (
                      selectedGroup 
                        ? `${selectedGroup.member_names?.length || 0} partecipanti` 
                        : selectedUser?.role
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button size="icon" variant="ghost" className="rounded-full">
                    <Video className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                  </Button>
                  <Button size="icon" variant="ghost" className="rounded-full">
                    <Phone className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                  </Button>
                  <Button size="icon" variant="ghost" className="rounded-full">
                    <MoreVertical className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                  </Button>
                </div>
              </div>
              
              {/* Messages Area - WhatsApp Background */}
              <div 
                className="flex-1 overflow-hidden"
                style={{
                  backgroundColor: '#efeae2',
                  backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23d5ded6' fill-opacity='0.4'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`,
                }}
              >
                <ScrollArea className="h-full p-4">
                  {Object.entries(groupMessagesByDate(messages)).map(([date, msgs]) => (
                    <div key={date}>
                      {/* Date Divider */}
                      <div className="flex justify-center my-4">
                        <span className="bg-white/90 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs px-3 py-1 rounded-lg shadow-sm">
                          {date}
                        </span>
                      </div>
                      
                      {/* Messages */}
                      {msgs.map((msg) => {
                        const isOwn = msg.sender_id === user.id;
                        const msgType = msg.type || 'text';
                        return (
                          <div key={msg._id || msg.id} className={`flex ${isOwn ? 'justify-end' : 'justify-start'} mb-2`}>
                            <div 
                              className={`max-w-[75%] md:max-w-[65%] px-3 py-2 rounded-lg shadow-sm relative ${
                                isOwn 
                                  ? 'bg-[#d9fdd3] dark:bg-emerald-700 rounded-tr-none' 
                                  : 'bg-white dark:bg-slate-700 rounded-tl-none'
                              }`}
                              style={{
                                minWidth: '80px'
                              }}
                            >
                              {/* Sender name for group chats */}
                              {selectedGroup && !isOwn && (
                                <p className={`text-xs font-semibold mb-1 ${getAvatarColor(msg.sender_name).replace('bg-', 'text-')}`}>
                                  {msg.sender_name}
                                </p>
                              )}
                              
                              {/* Message content based on type */}
                              {msgType === 'text' && (
                                <p className="text-sm text-slate-800 dark:text-white whitespace-pre-wrap break-words pr-12">
                                  {msg.content}
                                </p>
                              )}

                              {msgType === 'image' && (
                                <div className="mb-1">
                                  <img 
                                    src={msg.file_url} 
                                    alt={msg.file_name || 'Immagine'} 
                                    className="rounded-lg max-w-full max-h-64 object-cover cursor-pointer hover:opacity-90 transition-opacity"
                                    onClick={() => window.open(msg.file_url, '_blank')}
                                  />
                                  {msg.content && (
                                    <p className="text-sm text-slate-800 dark:text-white whitespace-pre-wrap break-words pr-12 mt-1">
                                      {msg.content}
                                    </p>
                                  )}
                                </div>
                              )}

                              {msgType === 'file' && (
                                <a 
                                  href={msg.file_url} 
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-3 p-2 bg-white/50 dark:bg-slate-600/50 rounded-lg hover:bg-white/80 dark:hover:bg-slate-600/80 transition-colors pr-12"
                                >
                                  <div className="w-10 h-10 bg-emerald-100 dark:bg-emerald-800 rounded-lg flex items-center justify-center flex-shrink-0">
                                    <FileText className="w-5 h-5 text-emerald-600 dark:text-emerald-300" />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium text-slate-800 dark:text-white truncate">
                                      {msg.file_name || 'Documento'}
                                    </p>
                                    <p className="text-xs text-slate-500">Tocca per scaricare</p>
                                  </div>
                                  <Download className="w-5 h-5 text-slate-400 flex-shrink-0" />
                                </a>
                              )}

                              {msgType === 'voice' && (
                                <div className="flex items-center gap-3 pr-12 min-w-[200px]">
                                  <button 
                                    className="w-8 h-8 rounded-full bg-emerald-500 flex items-center justify-center flex-shrink-0 hover:bg-emerald-600 transition-colors"
                                    onClick={() => {
                                      const audio = new Audio(msg.file_url);
                                      audio.play();
                                    }}
                                  >
                                    <Play className="w-4 h-4 text-white ml-0.5" />
                                  </button>
                                  <div className="flex-1">
                                    <div className="h-1.5 bg-slate-300 dark:bg-slate-500 rounded-full">
                                      <div className="h-full w-0 bg-emerald-500 rounded-full"></div>
                                    </div>
                                  </div>
                                  <span className="text-xs text-slate-500 flex-shrink-0">
                                    {msg.duration ? formatRecordingTime(msg.duration) : '0:00'}
                                  </span>
                                </div>
                              )}
                              
                              {/* Time and read status */}
                              <div className={`absolute bottom-1 right-2 flex items-center gap-1`}>
                                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                  {new Date(msg.created_at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}
                                </span>
                                {isOwn && (
                                  <span>
                                    {/* Doppia spunta blu = letto da altri */}
                                    {msg.read_by?.length > 1 ? (
                                      <CheckCheck className="w-4 h-4 text-sky-500" />
                                    ) : msg.delivered_to?.length > 1 ? (
                                      /* Doppia spunta grigia = consegnato ma non letto */
                                      <CheckCheck className="w-4 h-4 text-slate-400" />
                                    ) : (
                                      /* Singola spunta = inviato */
                                      <Check className="w-4 h-4 text-slate-400" />
                                    )}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                  <div ref={messagesEndRef} />
                </ScrollArea>
              </div>
              
              {/* Input Area - WhatsApp style */}
              <div className="bg-slate-100 dark:bg-slate-900 p-2 flex items-center gap-2 relative">
                {/* Hidden file inputs */}
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileSelect}
                  className="hidden"
                  accept="*/*"
                />
                <input
                  type="file"
                  ref={imageInputRef}
                  onChange={handleImageSelect}
                  className="hidden"
                  accept="image/*,video/*"
                />

                {isRecording ? (
                  /* Recording UI */
                  <div className="flex-1 flex items-center gap-3 bg-white dark:bg-slate-800 rounded-full px-4 py-2">
                    <Button 
                      type="button" 
                      size="icon" 
                      variant="ghost" 
                      className="rounded-full flex-shrink-0 text-red-500 hover:text-red-600"
                      onClick={cancelRecording}
                    >
                      <X className="w-6 h-6" />
                    </Button>
                    <div className="flex items-center gap-2 flex-1">
                      <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse"></div>
                      <span className="text-sm font-mono text-slate-700 dark:text-slate-300">
                        {formatRecordingTime(recordingTime)}
                      </span>
                      <div className="flex-1 h-1 bg-slate-200 dark:bg-slate-600 rounded-full overflow-hidden">
                        <div className="h-full bg-red-500 rounded-full animate-pulse" style={{width: '100%'}}></div>
                      </div>
                    </div>
                    <Button 
                      type="button" 
                      size="icon" 
                      className="rounded-full bg-emerald-500 hover:bg-emerald-600 flex-shrink-0"
                      onClick={stopRecording}
                    >
                      <Send className="w-5 h-5" />
                    </Button>
                  </div>
                ) : (
                  /* Normal Input UI */
                  <>
                    {/* Emoji Picker */}
                    <div className="relative">
                      <Button 
                        size="icon" 
                        variant="ghost" 
                        className="rounded-full flex-shrink-0"
                        onClick={() => {
                          setShowEmojiPicker(!showEmojiPicker);
                          setShowAttachMenu(false);
                        }}
                      >
                        <Smile className="w-6 h-6 text-slate-500" />
                      </Button>
                      {showEmojiPicker && (
                        <div className="absolute bottom-12 left-0 z-50">
                          <EmojiPicker
                            onEmojiClick={(emojiData) => {
                              setNewMessage(prev => prev + emojiData.emoji);
                              setShowEmojiPicker(false);
                            }}
                            width={320}
                            height={400}
                            searchPlaceholder="Cerca emoji..."
                            previewConfig={{ showPreview: false }}
                            skinTonesDisabled
                            lazyLoadEmojis
                          />
                        </div>
                      )}
                    </div>
                    
                    {/* Attachment Menu */}
                    <div className="relative">
                      <Button 
                        size="icon" 
                        variant="ghost" 
                        className="rounded-full flex-shrink-0"
                        onClick={() => setShowAttachMenu(!showAttachMenu)}
                      >
                        <Paperclip className="w-6 h-6 text-slate-500" />
                      </Button>
                      {showAttachMenu && (
                        <div className="absolute bottom-12 left-0 bg-white dark:bg-slate-700 rounded-xl shadow-xl p-3 flex gap-3 z-50 border border-slate-200 dark:border-slate-600">
                          <button 
                            className="flex flex-col items-center gap-1 p-2 hover:bg-slate-100 dark:hover:bg-slate-600 rounded-lg transition-colors"
                            onClick={() => imageInputRef.current?.click()}
                          >
                            <div className="w-12 h-12 rounded-full bg-purple-500 flex items-center justify-center">
                              <Image className="w-6 h-6 text-white" />
                            </div>
                            <span className="text-xs text-slate-600 dark:text-slate-300">Foto</span>
                          </button>
                          <button 
                            className="flex flex-col items-center gap-1 p-2 hover:bg-slate-100 dark:hover:bg-slate-600 rounded-lg transition-colors"
                            onClick={() => fileInputRef.current?.click()}
                          >
                            <div className="w-12 h-12 rounded-full bg-blue-500 flex items-center justify-center">
                              <FileText className="w-6 h-6 text-white" />
                            </div>
                            <span className="text-xs text-slate-600 dark:text-slate-300">File</span>
                          </button>
                          <button 
                            className="flex flex-col items-center gap-1 p-2 hover:bg-slate-100 dark:hover:bg-slate-600 rounded-lg transition-colors"
                            onClick={() => {
                              setShowAttachMenu(false);
                              imageInputRef.current?.click();
                            }}
                          >
                            <div className="w-12 h-12 rounded-full bg-pink-500 flex items-center justify-center">
                              <Camera className="w-6 h-6 text-white" />
                            </div>
                            <span className="text-xs text-slate-600 dark:text-slate-300">Camera</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <form onSubmit={(e) => sendMessage(e, 'text')} className="flex-1 flex items-center gap-2">
                      <Input
                        value={newMessage}
                        onChange={(e) => {
                          setNewMessage(e.target.value);
                          sendTypingIndicator();
                        }}
                        placeholder={t('type_message') || 'Scrivi un messaggio'}
                        className="flex-1 rounded-full bg-white dark:bg-slate-800 border-0"
                        data-testid="chat-message-input"
                        onFocus={() => {
                          setShowAttachMenu(false);
                          setShowEmojiPicker(false);
                        }}
                      />
                      {newMessage.trim() ? (
                        <Button type="submit" size="icon" className="rounded-full bg-emerald-500 hover:bg-emerald-600 flex-shrink-0" data-testid="send-message-btn">
                          <Send className="w-5 h-5" />
                        </Button>
                      ) : (
                        <Button 
                          type="button" 
                          size="icon" 
                          variant="ghost" 
                          className="rounded-full flex-shrink-0"
                          onClick={startRecording}
                        >
                          <Mic className="w-6 h-6 text-slate-500" />
                        </Button>
                      )}
                    </form>
                  </>
                )}
              </div>
            </>
          ) : (
            /* Empty State */
            <div className="flex-1 flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-800">
              <div className="w-64 h-64 mb-4">
                <svg viewBox="0 0 303 172" className="w-full h-full text-slate-300 dark:text-slate-600">
                  <path fill="currentColor" d="M229.565 160.229c32.647-12.996 53.696-45.352 53.696-82.229 0-49.023-41.923-88.741-93.651-88.741-51.728 0-93.651 39.718-93.651 88.741 0 36.877 21.049 69.233 53.696 82.229l-16.653 11.771 48.462-.332 48.462.332z"/>
                </svg>
              </div>
              <h2 className="text-2xl font-light text-slate-600 dark:text-slate-300 mb-2">
                EURO SISTEM Chat
              </h2>
              <p className="text-sm text-slate-500 text-center max-w-md">
                {t('select_conversation') || 'Seleziona una conversazione dalla lista per iniziare a chattare'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChatPage;
