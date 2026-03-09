import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Badge } from '../components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { ScrollArea } from '../components/ui/scroll-area';
import { 
  MessageSquare, Plus, Users, Send, Building2,
  User, Check, CheckCheck
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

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
  const messagesEndRef = useRef(null);
  
  // New group form
  const [groupName, setGroupName] = useState('');
  const [groupMembers, setGroupMembers] = useState([]);
  const [groupCantiere, setGroupCantiere] = useState('');

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchMessages, 5000);
    return () => clearInterval(interval);
  }, [selectedGroup, selectedUser]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const fetchData = async () => {
    try {
      const [groupsRes, usersRes, cantieriRes] = await Promise.all([
        axios.get(`${API}/chat/groups`),
        axios.get(`${API}/users`),
        axios.get(`${API}/cantieri`)
      ]);
      setGroups(groupsRes.data);
      setUsers(usersRes.data.filter(u => u.id !== user.id));
      setCantieri(cantieriRes.data);
      
      if (selectedGroup || selectedUser) {
        fetchMessages();
      }
    } catch (err) {
      console.error('Error:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchMessages = async () => {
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
      console.error('Error fetching messages:', err);
    }
  };

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim()) return;
    
    try {
      await axios.post(`${API}/chat/messages`, {
        group_id: selectedGroup?.id || null,
        recipient_id: selectedUser?.id || null,
        content: newMessage
      });
      setNewMessage('');
      fetchMessages();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const createGroup = async () => {
    if (!groupName || groupMembers.length === 0) {
      toast.error(t('fill_required_fields'));
      return;
    }
    
    try {
      await axios.post(`${API}/chat/groups`, {
        name: groupName,
        members: [...groupMembers, user.id],
        cantiere_id: groupCantiere || null
      });
      toast.success(t('saved_successfully'));
      setShowNewGroupDialog(false);
      setGroupName('');
      setGroupMembers([]);
      setGroupCantiere('');
      fetchData();
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const selectConversation = (type, item) => {
    if (type === 'group') {
      setSelectedGroup(item);
      setSelectedUser(null);
    } else {
      setSelectedUser(item);
      setSelectedGroup(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-4 border-brand-blue border-t-transparent rounded-full"></div>
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-120px)]" data-testid="chat-page">
      <div className="flex h-full gap-4">
        {/* Sidebar - Conversations */}
        <div className="w-80 flex-shrink-0">
          <Card className="h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm">
            <CardHeader className="pb-2 border-b border-slate-200 dark:border-slate-700">
              <div className="flex items-center justify-between">
                <CardTitle className="font-barlow text-lg uppercase tracking-tight">
                  {t('chat')}
                </CardTitle>
                <Dialog open={showNewGroupDialog} onOpenChange={setShowNewGroupDialog}>
                  <DialogTrigger asChild>
                    <Button size="sm" variant="outline" data-testid="new-group-btn">
                      <Plus className="w-4 h-4" />
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle className="font-barlow uppercase">{t('new_group')}</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 pt-4">
                      <div>
                        <Label>{t('group_name')} *</Label>
                        <Input
                          value={groupName}
                          onChange={(e) => setGroupName(e.target.value)}
                          placeholder={t('group_name_ph')}
                          data-testid="group-name-input"
                        />
                      </div>
                      <div>
                        <Label>{t('cantieri')} ({t('optional_label')})</Label>
                        <Select value={groupCantiere} onValueChange={setGroupCantiere}>
                          <SelectTrigger>
                            <SelectValue placeholder={t('associate_cantiere')} />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="">{t('none_option')}</SelectItem>
                            {cantieri.map((c) => (
                              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>{t('members')} *</Label>
                        <div className="space-y-2 max-h-48 overflow-y-auto border rounded-sm p-2">
                          {users.map((u) => (
                            <label key={u.id} className="flex items-center gap-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 p-2 rounded">
                              <input
                                type="checkbox"
                                checked={groupMembers.includes(u.id)}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setGroupMembers([...groupMembers, u.id]);
                                  } else {
                                    setGroupMembers(groupMembers.filter(id => id !== u.id));
                                  }
                                }}
                                className="rounded"
                              />
                              <span className="text-sm">{u.full_name}</span>
                              <Badge variant="secondary" className="text-xs ml-auto">{u.role}</Badge>
                            </label>
                          ))}
                        </div>
                      </div>
                      <Button onClick={createGroup} className="w-full bg-brand-blue" data-testid="create-group-btn">
                        {t('create')}
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <ScrollArea className="h-[calc(100%-60px)]">
                {/* Groups */}
                {groups.length > 0 && (
                  <div className="p-2">
                    <p className="text-xs font-medium text-slate-500 uppercase px-2 mb-2">{t('groups')}</p>
                    {groups.map((group) => (
                      <button
                        key={group.id}
                        onClick={() => selectConversation('group', group)}
                        className={`w-full text-left p-3 rounded-sm transition-colors ${
                          selectedGroup?.id === group.id 
                            ? 'bg-brand-blue/10 border-l-2 border-brand-blue' 
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-brand-blue/10 rounded-sm flex items-center justify-center">
                            <Users className="w-5 h-5 text-brand-blue" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm truncate">{group.name}</p>
                            <p className="text-xs text-slate-500 truncate">
                              {group.member_names?.join(', ')}
                            </p>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
                
                {/* Direct Messages */}
                <div className="p-2">
                  <p className="text-xs font-medium text-slate-500 uppercase px-2 mb-2">{t('direct_messages')}</p>
                  {users.map((u) => (
                    <button
                      key={u.id}
                      onClick={() => selectConversation('user', u)}
                      className={`w-full text-left p-3 rounded-sm transition-colors ${
                        selectedUser?.id === u.id 
                          ? 'bg-brand-blue/10 border-l-2 border-brand-blue' 
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-slate-200 dark:bg-slate-700 rounded-sm flex items-center justify-center">
                          <User className="w-5 h-5 text-slate-500" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm truncate">{u.full_name}</p>
                          <Badge variant="secondary" className="text-xs">{u.role}</Badge>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </div>

        {/* Main Chat Area */}
        <Card className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-sm flex flex-col">
          {(selectedGroup || selectedUser) ? (
            <>
              {/* Chat Header */}
              <CardHeader className="pb-2 border-b border-slate-200 dark:border-slate-700 flex-shrink-0">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-sm flex items-center justify-center ${
                    selectedGroup ? 'bg-brand-blue/10' : 'bg-slate-200 dark:bg-slate-700'
                  }`}>
                    {selectedGroup ? (
                      <Users className="w-5 h-5 text-brand-blue" />
                    ) : (
                      <User className="w-5 h-5 text-slate-500" />
                    )}
                  </div>
                  <div>
                    <CardTitle className="font-barlow text-lg uppercase tracking-tight">
                      {selectedGroup?.name || selectedUser?.full_name}
                    </CardTitle>
                    {selectedGroup?.cantiere_name && (
                      <p className="text-xs text-slate-500 flex items-center gap-1">
                        <Building2 className="w-3 h-3" />
                        {selectedGroup.cantiere_name}
                      </p>
                    )}
                  </div>
                </div>
              </CardHeader>
              
              {/* Messages */}
              <CardContent className="flex-1 overflow-hidden p-0">
                <ScrollArea className="h-full p-4">
                  <div className="space-y-4">
                    {messages.map((msg) => {
                      const isOwn = msg.sender_id === user.id;
                      return (
                        <div key={msg.id} className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
                          <div className={`max-w-[70%] ${isOwn ? 'order-2' : 'order-1'}`}>
                            {!isOwn && (
                              <p className="text-xs text-slate-500 mb-1 px-1">{msg.sender_name}</p>
                            )}
                            <div className={`p-3 rounded-lg ${
                              isOwn 
                                ? 'bg-brand-blue text-white' 
                                : 'bg-slate-100 dark:bg-slate-800'
                            }`}>
                              <p className="text-sm">{msg.content}</p>
                            </div>
                            <p className={`text-xs text-slate-400 mt-1 px-1 ${isOwn ? 'text-right' : ''}`}>
                              {new Date(msg.created_at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}
                              {isOwn && (
                                <span className="ml-1">
                                  {msg.read_by?.length > 1 ? (
                                    <CheckCheck className="w-3 h-3 inline text-brand-blue" />
                                  ) : (
                                    <Check className="w-3 h-3 inline" />
                                  )}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </div>
                </ScrollArea>
              </CardContent>
              
              {/* Input */}
              <div className="p-4 border-t border-slate-200 dark:border-slate-700 flex-shrink-0">
                <form onSubmit={sendMessage} className="flex gap-2">
                  <Input
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder={t('type_message')}
                    className="flex-1"
                    data-testid="chat-message-input"
                  />
                  <Button type="submit" className="bg-brand-blue" data-testid="send-message-btn">
                    <Send className="w-4 h-4" />
                  </Button>
                </form>
              </div>
            </>
          ) : (
            <CardContent className="flex-1 flex items-center justify-center">
              <div className="text-center">
                <MessageSquare className="w-16 h-16 mx-auto text-slate-300 mb-4" />
                <p className="text-slate-500">{t('select_conversation')}</p>
              </div>
            </CardContent>
          )}
        </Card>
      </div>
    </div>
  );
};

export default ChatPage;
