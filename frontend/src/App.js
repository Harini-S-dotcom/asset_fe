import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import axios from 'axios';
import './App.css';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from './components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from './components/ui/dialog';
import { Badge } from './components/ui/badge';
import { Avatar, AvatarFallback } from './components/ui/avatar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui/tabs';
import { toast } from './components/ui/toast';
import { 
  Mail, 
  Calendar, 
  Bell, 
  FileText, 
  Sun, 
  MessageSquare,
  Settings,
  LogOut,
  Check,
  AlertCircle,
  Clock,
  User,
  Shield,
  Sparkles
} from 'lucide-react';

const App = () => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [chatMessages, setChatMessages] = useState([]);
  const [currentMessage, setCurrentMessage] = useState('');
  const [showConnectionDialog, setShowConnectionDialog] = useState(false);
  const [connectionType, setConnectionType] = useState('');
  const [stats, setStats] = useState(null);

  const API_BASE = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8001';

  // Set up axios defaults
  useEffect(() => {
    const token = localStorage.getItem('access_token');
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    }
    checkAuth();
  }, []);

  const checkAuth = async () => {
    const token = localStorage.getItem('access_token');
    if (token) {
      try {
        const response = await axios.get(`${API_BASE}/api/auth/me`);
        setUser(response.data);
        loadDashboardStats();
        // Initialize Jessica conversation
        initializeJessica();
      } catch (error) {
        localStorage.removeItem('access_token');
        delete axios.defaults.headers.common['Authorization'];
      }
    }
    setLoading(false);
  };

  const initializeJessica = () => {
    setChatMessages([{
      id: 1,
      sender: 'jessica',
      message: "Hello! I'm Jessica, your personal secretary agent. I'm here to help you manage your emails, schedule, and stay organized. What would you like me to help you with today?",
      options: [
        "📧 Draft an email",
        "⏰ Set meeting reminders", 
        "🚨 Configure email alerts",
        "📋 Email summaries",
        "☀️ Morning briefings"
      ],
      timestamp: new Date()
    }]);
  };

  const loadDashboardStats = async () => {
    try {
      const response = await axios.get(`${API_BASE}/api/dashboard/stats`);
      setStats(response.data);
    } catch (error) {
      console.error('Failed to load dashboard stats:', error);
    }
  };

  const handleAuth = async (isLogin, formData) => {
    try {
      const endpoint = isLogin ? '/api/auth/login' : '/api/auth/register';
      const response = await axios.post(`${API_BASE}${endpoint}`, formData);
      
      localStorage.setItem('access_token', response.data.access_token);
      axios.defaults.headers.common['Authorization'] = `Bearer ${response.data.access_token}`;
      setUser(response.data.user);
      loadDashboardStats();
      initializeJessica();
    } catch (error) {
      alert(error.response?.data?.detail || 'Authentication failed');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('access_token');
    delete axios.defaults.headers.common['Authorization'];
    setUser(null);
    setChatMessages([]);
    setStats(null);
  };

  const sendMessage = async () => {
    if (!currentMessage.trim()) return;

    const userMessage = {
      id: Date.now(),
      sender: 'user',
      message: currentMessage,
      timestamp: new Date()
    };

    setChatMessages(prev => [...prev, userMessage]);
    setCurrentMessage('');

    try {
      const response = await axios.post(`${API_BASE}/api/chat/message`, {
        message: currentMessage,
        context: {
          email_connected: stats?.connections?.email_connected,
          calendar_connected: stats?.connections?.calendar_connected
        }
      });

      const jessicaMessage = {
        id: Date.now() + 1,
        sender: 'jessica',
        message: response.data.response,
        options: response.data.options,
        actionRequired: response.data.action_required,
        timestamp: new Date()
      };

      setChatMessages(prev => [...prev, jessicaMessage]);

      // Handle action requirements
      if (response.data.action_required === 'connect_email') {
        setConnectionType('email');
        setShowConnectionDialog(true);
      } else if (response.data.action_required === 'connect_calendar') {
        setConnectionType('calendar');
        setShowConnectionDialog(true);
      }

    } catch (error) {
      console.error('Failed to send message:', error);
    }
  };

  const handleConnection = async () => {
    try {
      const endpoint = connectionType === 'email' ? '/api/connections/email' : '/api/connections/calendar';
      await axios.post(`${API_BASE}${endpoint}`, {
        provider: connectionType === 'email' ? 'gmail' : 'google'
      });
      
      setShowConnectionDialog(false);
      loadDashboardStats();
      
      const successMessage = {
        id: Date.now(),
        sender: 'jessica',
        message: `Great! I've successfully connected your ${connectionType}. Now I can help you with ${connectionType === 'email' ? 'email drafting and management' : 'calendar reminders and scheduling'}.`,
        timestamp: new Date()
      };
      
      setChatMessages(prev => [...prev, successMessage]);
    } catch (error) {
      alert(`Failed to connect ${connectionType}`);
    }
  };

  const handleOptionClick = (option) => {
    setCurrentMessage(option);
    sendMessage();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-white"></div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuth={handleAuth} />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <div className="flex h-screen">
        {/* Sidebar */}
        <div className="w-80 bg-black/20 backdrop-blur-xl border-r border-white/10 p-6">
          <div className="flex items-center space-x-3 mb-8">
            <Avatar className="h-12 w-12 bg-gradient-to-r from-purple-500 to-pink-500">
              <AvatarFallback className="text-white font-bold">
                {user?.name?.charAt(0) || 'U'}
              </AvatarFallback>
            </Avatar>
            <div>
              <h2 className="text-white font-semibold text-lg">{user?.name}</h2>
              <p className="text-gray-300 text-sm">{user?.email}</p>
            </div>
          </div>

          {/* Jessica Agent Card */}
          <Card className="bg-gradient-to-r from-purple-600/20 to-pink-600/20 border-purple-500/30 mb-6">
            <CardHeader className="pb-3">
              <div className="flex items-center space-x-3">
                <div className="h-10 w-10 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full flex items-center justify-center">
                  <Sparkles className="h-5 w-5 text-white" />
                </div>
                <div>
                  <CardTitle className="text-white text-lg">Jessica</CardTitle>
                  <p className="text-purple-200 text-sm">Your AI Secretary</p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="flex items-center justify-center">
                <div className="h-2 w-2 bg-green-500 rounded-full animate-pulse mr-2"></div>
                <span className="text-green-400 text-sm">Online & Ready</span>
              </div>
            </CardContent>
          </Card>

          {/* Connection Status */}
          <div className="space-y-3 mb-6">
            <div className="flex items-center justify-between p-3 bg-white/5 rounded-lg border border-white/10">
              <div className="flex items-center space-x-3">
                <Mail className="h-5 w-5 text-blue-400" />
                <span className="text-gray-300">Email</span>
              </div>
              <Badge variant={stats?.connections?.email_connected ? "default" : "secondary"} className="bg-green-500/20 text-green-400">
                {stats?.connections?.email_connected ? 'Connected' : 'Not Connected'}
              </Badge>
            </div>
            
            <div className="flex items-center justify-between p-3 bg-white/5 rounded-lg border border-white/10">
              <div className="flex items-center space-x-3">
                <Calendar className="h-5 w-5 text-green-400" />
                <span className="text-gray-300">Calendar</span>
              </div>
              <Badge variant={stats?.connections?.calendar_connected ? "default" : "secondary"} className="bg-green-500/20 text-green-400">
                {stats?.connections?.calendar_connected ? 'Connected' : 'Not Connected'}
              </Badge>
            </div>
          </div>

          {/* Quick Stats */}
          {stats && (
            <div className="space-y-3 mb-6">
              <h3 className="text-gray-300 text-sm font-medium">Quick Stats</h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-white/5 rounded-lg border border-white/10 text-center">
                  <div className="text-2xl font-bold text-white">{stats.tasks?.total || 0}</div>
                  <div className="text-gray-400 text-xs">Total Tasks</div>
                </div>
                <div className="p-3 bg-white/5 rounded-lg border border-white/10 text-center">
                  <div className="text-2xl font-bold text-yellow-400">{stats.tasks?.pending || 0}</div>
                  <div className="text-gray-400 text-xs">Pending</div>
                </div>
              </div>
            </div>
          )}

          <Button 
            onClick={handleLogout} 
            variant="outline" 
            className="w-full border-white/20 text-gray-300 hover:bg-white/10"
          >
            <LogOut className="h-4 w-4 mr-2" />
            Logout
          </Button>
        </div>

        {/* Main Content */}
        <div className="flex-1 flex flex-col">
          {/* Header */}
          <div className="bg-black/20 backdrop-blur-xl border-b border-white/10 p-6">
            <h1 className="text-3xl font-bold text-white mb-2">Secretary Agent Dashboard</h1>
            <p className="text-gray-300">Chat with Jessica to manage your tasks, emails, and schedule</p>
          </div>

          {/* Chat Area */}
          <div className="flex-1 overflow-hidden flex flex-col">
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {chatMessages.map((message) => (
                <div key={message.id} className={`flex ${message.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] ${
                    message.sender === 'user' 
                      ? 'bg-gradient-to-r from-blue-600 to-purple-600' 
                      : 'bg-white/10 backdrop-blur-sm border border-white/20'
                  } rounded-2xl p-4`}>
                    {message.sender === 'jessica' && (
                      <div className="flex items-center space-x-2 mb-2">
                        <div className="h-6 w-6 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full flex items-center justify-center">
                          <Sparkles className="h-3 w-3 text-white" />
                        </div>
                        <span className="text-purple-300 text-sm font-medium">Jessica</span>
                      </div>
                    )}
                    
                    <p className="text-white mb-3">{message.message}</p>
                    
                    {message.options && (
                      <div className="space-y-2">
                        {message.options.map((option, index) => (
                          <Button
                            key={index}
                            variant="outline"
                            size="sm"
                            onClick={() => handleOptionClick(option)}
                            className="w-full justify-start text-left border-white/20 text-gray-300 hover:bg-white/10"
                          >
                            {option}
                          </Button>
                        ))}
                      </div>
                    )}
                    
                    <div className="text-xs text-gray-400 mt-2">
                      {message.timestamp.toLocaleTimeString()}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Chat Input */}
            <div className="p-6 bg-black/20 backdrop-blur-xl border-t border-white/10">
              <div className="flex space-x-3">
                <Input
                  value={currentMessage}
                  onChange={(e) => setCurrentMessage(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                  placeholder="Type your message to Jessica..."
                  className="flex-1 bg-white/10 border-white/20 text-white placeholder-gray-400"
                />
                <Button onClick={sendMessage} className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700">
                  <MessageSquare className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Connection Dialog */}
      <Dialog open={showConnectionDialog} onOpenChange={setShowConnectionDialog}>
        <DialogContent className="bg-slate-900 border-slate-700">
          <DialogHeader>
            <DialogTitle className="text-white">
              Connect your {connectionType === 'email' ? 'Email' : 'Calendar'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-gray-300">
              To help you with {connectionType === 'email' ? 'email management' : 'scheduling'}, 
              I need to connect to your {connectionType === 'email' ? 'Gmail account' : 'Google Calendar'}.
            </p>
            <div className="flex space-x-3">
              <Button onClick={handleConnection} className="flex-1 bg-gradient-to-r from-blue-600 to-purple-600">
                <Shield className="h-4 w-4 mr-2" />
                Connect {connectionType === 'email' ? 'Gmail' : 'Google Calendar'}
              </Button>
              <Button variant="outline" onClick={() => setShowConnectionDialog(false)} className="border-slate-600">
                Maybe Later
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

// Auth Page Component
const AuthPage = ({ onAuth }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    name: ''
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    onAuth(isLogin, formData);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <Card className="bg-black/40 backdrop-blur-xl border-white/10">
          <CardHeader className="text-center space-y-4">
            <div className="h-16 w-16 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full flex items-center justify-center mx-auto">
              <Sparkles className="h-8 w-8 text-white" />
            </div>
            <div>
              <CardTitle className="text-2xl font-bold text-white">
                Welcome to Secretary Agent
              </CardTitle>
              <p className="text-gray-300 mt-2">
                Meet Jessica, your AI-powered personal secretary
              </p>
            </div>
          </CardHeader>
          
          <CardContent className="space-y-6">
            <Tabs value={isLogin ? "login" : "register"} onValueChange={(value) => setIsLogin(value === "login")} className="w-full">
              <TabsList className="grid w-full grid-cols-2 bg-white/10">
                <TabsTrigger value="login" className="text-gray-300">Login</TabsTrigger>
                <TabsTrigger value="register" className="text-gray-300">Sign Up</TabsTrigger>
              </TabsList>
              
              <TabsContent value="login">
                <form onSubmit={handleSubmit} className="space-y-4">
                  <Input
                    type="email"
                    placeholder="Email"
                    value={formData.email}
                    onChange={(e) => setFormData({...formData, email: e.target.value})}
                    className="bg-white/10 border-white/20 text-white placeholder-gray-400"
                    required
                  />
                  <Input
                    type="password"
                    placeholder="Password"
                    value={formData.password}
                    onChange={(e) => setFormData({...formData, password: e.target.value})}
                    className="bg-white/10 border-white/20 text-white placeholder-gray-400"
                    required
                  />
                  <Button type="submit" className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700">
                    Login to Meet Jessica
                  </Button>
                </form>
              </TabsContent>
              
              <TabsContent value="register">
                <form onSubmit={handleSubmit} className="space-y-4">
                  <Input
                    type="text"
                    placeholder="Full Name"
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                    className="bg-white/10 border-white/20 text-white placeholder-gray-400"
                    required
                  />
                  <Input
                    type="email"
                    placeholder="Email"
                    value={formData.email}
                    onChange={(e) => setFormData({...formData, email: e.target.value})}
                    className="bg-white/10 border-white/20 text-white placeholder-gray-400"
                    required
                  />
                  <Input
                    type="password"
                    placeholder="Password"
                    value={formData.password}
                    onChange={(e) => setFormData({...formData, password: e.target.value})}
                    className="bg-white/10 border-white/20 text-white placeholder-gray-400"
                    required
                  />
                  <Button type="submit" className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700">
                    Create Account & Meet Jessica
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
            
            {/* Feature Preview */}
            <div className="mt-8 space-y-3">
              <h3 className="text-white font-medium text-center">Jessica can help you with:</h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-center space-x-2 text-gray-300 text-sm">
                  <Mail className="h-4 w-4 text-blue-400" />
                  <span>Email Management</span>
                </div>
                <div className="flex items-center space-x-2 text-gray-300 text-sm">
                  <Calendar className="h-4 w-4 text-green-400" />
                  <span>Smart Scheduling</span>
                </div>
                <div className="flex items-center space-x-2 text-gray-300 text-sm">
                  <Bell className="h-4 w-4 text-yellow-400" />
                  <span>Priority Alerts</span>
                </div>
                <div className="flex items-center space-x-2 text-gray-300 text-sm">
                  <FileText className="h-4 w-4 text-purple-400" />
                  <span>Draft Generation</span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default App;