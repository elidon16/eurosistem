import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { ScrollArea } from '../components/ui/scroll-area';
import { 
  Bot, Send, User, Trash2, Sparkles, RefreshCw, 
  TrendingUp, AlertTriangle, CheckCircle, Lightbulb, Info
} from 'lucide-react';
import { toast } from 'sonner';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const AIAssistantPage = () => {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    // Generate session ID based on user and date
    const newSessionId = `user_${user?.id}_${new Date().toISOString().split('T')[0]}`;
    setSessionId(newSessionId);
    loadChatHistory(newSessionId);
  }, [user]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const loadChatHistory = async (sid) => {
    try {
      const res = await axios.get(`${API}/ai/chat-history/${sid}`);
      if (res.data && res.data.length > 0) {
        setMessages(res.data.map(m => ({
          role: m.role,
          content: m.content,
          timestamp: m.created_at
        })));
      } else {
        // Add welcome message
        setMessages([{
          role: 'assistant',
          content: `Ciao ${user?.full_name || user?.username}! 👋\n\nSono l'assistente IA di EURO SISTEM. Posso aiutarti con:\n\n• 📊 **Analisi finanziaria** - margini, costi, previsioni\n• 🏗️ **Gestione cantieri** - stato avanzamento, problemi\n• 📦 **Fornitori** - confronto prezzi, suggerimenti\n• 💡 **Consigli** - ottimizzazioni e miglioramenti\n\nCosa posso fare per te oggi?`,
          timestamp: new Date().toISOString()
        }]);
      }
    } catch (err) {
      console.error('Error loading chat history:', err);
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || loading) return;
    
    const userMessage = input.trim();
    setInput('');
    
    // Add user message to UI
    setMessages(prev => [...prev, {
      role: 'user',
      content: userMessage,
      timestamp: new Date().toISOString()
    }]);
    
    setLoading(true);
    
    try {
      const res = await axios.post(`${API}/ai/chat`, {
        message: userMessage,
        session_id: sessionId
      });
      
      // Add AI response
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: res.data.response,
        timestamp: new Date().toISOString()
      }]);
      
      if (res.data.session_id) {
        setSessionId(res.data.session_id);
      }
    } catch (err) {
      console.error('Error:', err);
      toast.error(err.response?.data?.detail || 'Errore nella comunicazione con l\'IA');
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: '❌ Mi dispiace, si è verificato un errore. Riprova tra poco.',
        timestamp: new Date().toISOString()
      }]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const clearHistory = async () => {
    if (!window.confirm(t('confirm_clear_history') || 'Vuoi eliminare la cronologia della chat?')) return;
    
    try {
      await axios.delete(`${API}/ai/chat-history/${sessionId}`);
      setMessages([{
        role: 'assistant',
        content: 'Cronologia eliminata. Come posso aiutarti?',
        timestamp: new Date().toISOString()
      }]);
      toast.success(t('history_cleared') || 'Cronologia eliminata');
    } catch (err) {
      toast.error(t('error'));
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const quickActions = [
    { label: "📊 Analisi finanziaria", prompt: "Fammi un'analisi finanziaria completa dell'azienda" },
    { label: "🏗️ Stato cantieri", prompt: "Qual è lo stato attuale dei cantieri? Ci sono ritardi?" },
    { label: "💰 Margini e profitti", prompt: "Come sono i margini? Dove possiamo migliorare?" },
    { label: "📦 Analisi fornitori", prompt: "Quali fornitori convengono di più? Ci sono alternative?" },
  ];

  return (
    <div className="h-[calc(100vh-120px)] flex flex-col">
      {/* Header */}
      <div className="flex justify-between items-center mb-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-gradient-to-br from-purple-500 to-blue-600 rounded-xl">
            <Bot className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {t('ai_assistant') || 'Assistente IA'}
            </h1>
            <p className="text-sm text-slate-500">GPT-5.2 • EURO SISTEM</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={clearHistory}>
          <Trash2 className="w-4 h-4 mr-2" />
          {t('clear_history') || 'Cancella'}
        </Button>
      </div>

      {/* Quick Actions */}
      {messages.length <= 1 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-4">
          {quickActions.map((action, idx) => (
            <Button
              key={idx}
              variant="outline"
              size="sm"
              className="text-xs justify-start h-auto py-2 px-3"
              onClick={() => {
                setInput(action.prompt);
                setTimeout(() => sendMessage(), 100);
              }}
            >
              {action.label}
            </Button>
          ))}
        </div>
      )}

      {/* Chat Area */}
      <Card className="flex-1 flex flex-col overflow-hidden">
        <ScrollArea className="flex-1 p-4">
          <div className="space-y-4">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.role === 'assistant' && (
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-blue-600 flex items-center justify-center flex-shrink-0">
                    <Bot className="w-4 h-4 text-white" />
                  </div>
                )}
                <div
                  className={`max-w-[80%] p-3 rounded-2xl ${
                    msg.role === 'user'
                      ? 'bg-brand-blue text-white rounded-br-md'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white rounded-bl-md'
                  }`}
                >
                  <div className="whitespace-pre-wrap text-sm leading-relaxed">
                    {msg.content.split('\n').map((line, i) => {
                      // Handle markdown-like formatting
                      let formatted = line;
                      // Bold
                      formatted = formatted.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
                      return (
                        <span key={i}>
                          <span dangerouslySetInnerHTML={{ __html: formatted }} />
                          {i < msg.content.split('\n').length - 1 && <br />}
                        </span>
                      );
                    })}
                  </div>
                  <p className={`text-xs mt-1 ${msg.role === 'user' ? 'text-blue-100' : 'text-slate-400'}`}>
                    {new Date(msg.timestamp).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                {msg.role === 'user' && (
                  <div className="w-8 h-8 rounded-full bg-slate-300 dark:bg-slate-600 flex items-center justify-center flex-shrink-0">
                    <User className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                  </div>
                )}
              </div>
            ))}
            
            {loading && (
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-blue-600 flex items-center justify-center">
                  <Bot className="w-4 h-4 text-white" />
                </div>
                <div className="bg-slate-100 dark:bg-slate-800 p-3 rounded-2xl rounded-bl-md">
                  <div className="flex items-center gap-2 text-slate-500">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span className="text-sm">{t('thinking') || 'Sto pensando...'}</span>
                  </div>
                </div>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>

        {/* Input Area */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-700">
          <div className="flex gap-2">
            <Input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder={t('type_message') || 'Scrivi un messaggio...'}
              disabled={loading}
              className="flex-1"
              data-testid="ai-chat-input"
            />
            <Button 
              onClick={sendMessage} 
              disabled={!input.trim() || loading}
              className="bg-gradient-to-r from-purple-500 to-blue-600 hover:from-purple-600 hover:to-blue-700"
              data-testid="ai-send-btn"
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
          <p className="text-xs text-slate-400 mt-2 text-center">
            {t('ai_disclaimer') || 'L\'IA analizza i dati aziendali per fornirti consigli personalizzati'}
          </p>
        </div>
      </Card>
    </div>
  );
};

export default AIAssistantPage;
