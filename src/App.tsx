/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Send, 
  Plus, 
  MessageSquare, 
  Trash2, 
  PanelLeftClose, 
  PanelLeftOpen,
  Bot,
  User,
  MoreVertical,
  Settings,
  Sparkles,
  Command,
  Search,
  X,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Headphones,
  Edit2,
  Check,
  LogOut,
  LogIn,
  Bell,
  Calendar as CalendarIcon,
  CheckCircle2,
  Circle,
  Image as ImageIcon,
  FileText,
  Globe,
  ExternalLink,
  UserCircle,
  Video,
  VideoOff,
  Camera,
  CameraOff,
  Eye,
  RefreshCw,
  AlertCircle,
  Square,
  Download,
  Upload,
  Layers,
  RotateCw,
  Languages,
  Copy,
  ArrowDown,
  Clock
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Markdown from 'react-markdown';
import { cn, generateUUID } from './lib/utils';
import { Message, ChatSession } from './types';
import { 
  sendMessageStream, 
  generateTitle, 
  textToSpeech, 
  generateImage, 
  generateVideo, 
  analyzeFrame,
  detectObjects,
  analyzeVideoFile,
  DetectedObject,
  extractText
} from './services/gemini';
import { 
  auth, 
  signIn, 
  logout, 
  handleFirestoreError, 
  OperationType 
} from './firebase';
import { 
  GoogleGenAI, 
  GenerateContentResponse, 
  ThinkingLevel, 
  Modality, 
  Type, 
  FunctionDeclaration 
} from "@google/genai";
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';

const MiniVoiceVisualizer = ({ isSpeaking }: { isSpeaking: boolean }) => {
  return (
    <div className="flex items-center gap-0.5 h-3 px-1.5 bg-accent/10 rounded-full border border-accent/20">
      {[...Array(4)].map((_, i) => (
        <motion.div
          key={i}
          animate={isSpeaking ? {
            height: ['30%', '100%', '30%'],
            opacity: 1,
          } : {
            height: '30%',
            opacity: 0.3,
          }}
          transition={{
            duration: 0.5,
            repeat: Infinity,
            delay: i * 0.1,
            ease: "easeInOut"
          }}
          className="w-0.5 bg-accent rounded-full"
        />
      ))}
    </div>
  );
};

const VoiceVisualizer = ({ isListening, isProcessing, isSpeaking }: { isListening: boolean, isProcessing: boolean, isSpeaking: boolean }) => {
  return (
    <div className="flex items-center gap-1.5 h-12 px-4 bg-accent/5 rounded-2xl border border-accent/10 backdrop-blur-sm">
      {[...Array(12)].map((_, i) => (
        <motion.div
          key={i}
          animate={
            isListening ? {
              height: ['20%', '80%', '20%'],
              opacity: 1,
            } : isSpeaking ? {
              height: ['30%', '100%', '30%'],
              opacity: 1,
            } : isProcessing ? {
              height: ['20%', '40%', '20%'],
              opacity: [0.3, 0.8, 0.3],
            } : {
              height: '15%',
              opacity: 0.3
            }
          }
          transition={{
            duration: isSpeaking ? 0.5 : isListening ? 0.7 : 1.2,
            repeat: Infinity,
            delay: i * 0.08,
            ease: "easeInOut"
          }}
          className="w-1.5 bg-accent rounded-full shadow-[0_0_10px_rgba(var(--accent-color-rgb),0.3)]"
        />
      ))}
    </div>
  );
};

export default function App() {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [reminders, setReminders] = useState<any[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isTyping, setIsTyping] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isVoiceMode, setIsVoiceMode] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [isExecutingTool, setIsExecutingTool] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isRemindersOpen, setIsRemindersOpen] = useState(false);
  const [isVideoModeOpen, setIsVideoModeOpen] = useState(false);
  const [isLiveVisionActive, setIsLiveVisionActive] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<string | null>(null);
  const [visionHistory, setVisionHistory] = useState<string[]>([]);
  const [detectedObjects, setDetectedObjects] = useState<DetectedObject[]>([]);
  const [isAnnotating, setIsAnnotating] = useState(true);
  const [isFlashActive, setIsFlashActive] = useState(false);
  const [videoStream, setVideoStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isRecordingVideo, setIsRecordingVideo] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const [recordedChunks, setRecordedChunks] = useState<Blob[]>([]);
  const [selectedVideoFile, setSelectedVideoFile] = useState<File | null>(null);
  const [videoAnalysisResult, setVideoAnalysisResult] = useState<string | null>(null);
  const [isAnalyzingVideoFile, setIsAnalyzingVideoFile] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [isVisionVoiceActive, setIsVisionVoiceActive] = useState(true);
  const [isSearchEnabled, setIsSearchEnabled] = useState(true);
  const [isOCRMode, setIsOCRMode] = useState(false);
  const [extractedText, setExtractedText] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<{ name: string, type: string, data: string } | null>(null);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let activeStream: MediaStream | null = null;
    let isMounted = true;

    const stopStream = (stream: MediaStream | null) => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };

    if (isVideoModeOpen) {
      setCameraError(null);
      
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError("Your browser does not support camera and microphone access.");
        return;
      }

      const constraints = { 
        video: { 
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: facingMode
        }, 
        audio: true 
      };

      navigator.mediaDevices.getUserMedia(constraints)
        .then(stream => {
          if (!isMounted) {
            stopStream(stream);
            return;
          }
          activeStream = stream;
          setVideoStream(stream);
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
          }
        })
        .catch(err => {
          if (!isMounted) return;
          console.error("Camera error:", err);
          
          if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError' || err.message.toLowerCase().includes('denied')) {
            setCameraError("Camera and microphone access was denied. Please click the camera icon in your browser's address bar to allow access, then click 'Retry Connection'.");
          } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
            // Try video only if audio fails
            navigator.mediaDevices.getUserMedia({ video: { facingMode: facingMode } })
              .then(stream => {
                if (!isMounted) {
                  stopStream(stream);
                  return;
                }
                activeStream = stream;
                setVideoStream(stream);
                if (videoRef.current) {
                  videoRef.current.srcObject = stream;
                }
              })
              .catch(() => {
                setCameraError("No camera or microphone found on your device. Please ensure your hardware is connected and try again.");
              });
          } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
            setCameraError("Your camera or microphone is already being used by another application. Please close other apps and try again.");
          } else {
            setCameraError(`Unable to access camera: ${err.message}. Please ensure you're on a secure connection (HTTPS) and have granted permissions.`);
          }
        });
    } else {
      setCameraError(null);
    }

    return () => {
      isMounted = false;
      stopStream(activeStream);
      setVideoStream(null);
      setIsLiveVisionActive(false);
    };
  }, [isVideoModeOpen, facingMode]);

  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [accentColor, setAccentColor] = useState('#3b82f6');
  const [persona, setPersona] = useState<string>('default');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [newReminderText, setNewReminderText] = useState('');
  const [newReminderDate, setNewReminderDate] = useState('');
  const [pendingToolCall, setPendingToolCall] = useState<{
    id: string;
    name: string;
    args: any;
    assistantMessageId: string;
  } | null>(null);
  const recognitionRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  const handleScroll = () => {
    if (chatContainerRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = chatContainerRef.current;
      const isNearBottom = scrollHeight - scrollTop - clientHeight < 100;
      setShowScrollButton(!isNearBottom);
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const formatDateSeparator = (date: Date) => {
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    if (date.toDateString() === today.toDateString()) return 'Today';
    if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return date.toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' });
  };

  const currentSession = sessions.find(s => s.id === currentSessionId);

  const stopAudio = React.useCallback(() => {
    if (audioSourceRef.current) {
      try {
        audioSourceRef.current.stop();
      } catch (e) {
        // Ignore if already stopped
      }
      audioSourceRef.current = null;
    }
    setIsPlayingAudio(false);
    setSpeakingMessageId(null);
  }, []);

  const playPCM = React.useCallback(async (base64Data: string) => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      }
      const audioContext = audioContextRef.current;
      
      // Ensure context is running (needed for some browsers after user interaction)
      if (audioContext.state === 'suspended') {
        await audioContext.resume();
      }
      
      stopAudio();

      const binaryString = atob(base64Data);
      const len = binaryString.length;
      const bytes = new Int16Array(len / 2);
      for (let i = 0; i < len; i += 2) {
        bytes[i / 2] = (binaryString.charCodeAt(i) & 0xff) | ((binaryString.charCodeAt(i + 1) & 0xff) << 8);
      }
      
      const float32Data = new Float32Array(bytes.length);
      for (let i = 0; i < bytes.length; i++) {
        float32Data[i] = bytes[i] / 32768.0;
      }
      
      const buffer = audioContext.createBuffer(1, float32Data.length, 24000);
      buffer.getChannelData(0).set(float32Data);
      
      const source = audioContext.createBufferSource();
      source.buffer = buffer;
      source.connect(audioContext.destination);
      
      source.onended = () => {
        setIsPlayingAudio(false);
        setSpeakingMessageId(null);
        // We don't auto-start recording here anymore, we'll handle it in useEffect or specific logic
      };

      audioSourceRef.current = source;
      setIsPlayingAudio(true);
      source.start();
      return source;
    } catch (error) {
      console.error('Failed to play PCM:', error);
      setIsPlayingAudio(false);
      return null;
    }
  }, [stopAudio]);

  const executePendingTool = async () => {
    if (!pendingToolCall) return;
    
    const { name, args, assistantMessageId } = pendingToolCall;
    setIsExecutingTool(true);
    
    if (name === 'sendMessage') {
      const { recipient, message } = args;
      let statusMessage = '';
      
      if (navigator.share) {
        try {
          await navigator.share({
            title: `Message for ${recipient}`,
            text: message,
          });
          statusMessage = `\n\n*Message sent to ${recipient} via share menu.*`;
        } catch (error) {
          console.error('Error sharing:', error);
          statusMessage = `\n\n*Failed to open share menu. You can copy the message: "${message}"*`;
        }
      } else {
        const mailtoUrl = `mailto:?subject=Message for ${recipient}&body=${encodeURIComponent(message)}`;
        window.open(mailtoUrl, '_blank');
        statusMessage = `\n\n*Message sent to ${recipient} via mail client.*`;
      }

      setSessions(prev => prev.map(s => 
        s.id === currentSessionId 
          ? { 
              ...s, 
              messages: (s.messages || []).map(m => 
                m.id === assistantMessageId 
                  ? { ...m, content: m.content.replace(/\*Nova is waiting for your confirmation.*\*/, '') + statusMessage } 
                  : m
              ) 
            } 
          : s
      ));
    }
    
    setPendingToolCall(null);
    setIsExecutingTool(false);
  };

  const cancelPendingTool = () => {
    if (!pendingToolCall) return;
    const { assistantMessageId } = pendingToolCall;
    
    setSessions(prev => prev.map(s => 
      s.id === currentSessionId 
        ? { 
            ...s, 
            messages: (s.messages || []).map(m => 
              m.id === assistantMessageId 
                ? { ...m, content: m.content.replace(/\*Nova is waiting for your confirmation.*\*/, '') + "\n\n*Action cancelled.*" } 
                : m
            ) 
          } 
        : s
    ));
    
    setPendingToolCall(null);
  };

  const toggleRecording = React.useCallback(() => {
    if (!recognitionRef.current) {
      console.error('Speech recognition is not supported in your browser.');
      return;
    }

    if (isRecording) {
      recognitionRef.current.stop();
      setIsRecording(false);
    } else {
      // Stop any playing audio if user starts recording
      stopAudio();
      try {
        recognitionRef.current.start();
        setIsRecording(true);
      } catch (error) {
        console.error('Failed to start recording:', error);
      }
    }
  }, [isRecording, stopAudio]);

  const speakMessage = React.useCallback(async (content: string, messageId?: string) => {
    if (!content) return;
    stopAudio();
    if (messageId) setSpeakingMessageId(messageId);
    const audioData = await textToSpeech(content);
    if (audioData) {
      const source = await playPCM(audioData);
      if (source && isVoiceMode) {
        source.onended = () => {
          setIsPlayingAudio(false);
          setSpeakingMessageId(null);
          if (isVoiceMode) {
            setTimeout(() => {
              if (isVoiceMode && !isRecording) {
                toggleRecording();
              }
            }, 500);
          }
        };
      }
    } else {
      setSpeakingMessageId(null);
    }
  }, [playPCM, isVoiceMode, isRecording, toggleRecording, stopAudio]);

  const captureAndAnalyze = React.useCallback(async () => {
    if (!videoRef.current || isAnalyzing) return;
    
    setIsAnalyzing(true);
    setIsFlashActive(true);
    setTimeout(() => setIsFlashActive(false), 150);

    try {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0);
        const base64Image = canvas.toDataURL('image/jpeg', 0.8);
        
        if (isOCRMode) {
          const text = await extractText(base64Image);
          setExtractedText(text);
          if (isVisionVoiceActive) {
            speakMessage(`Extracted text: ${text.slice(0, 200)}`, 'ocr-analysis');
          }
        } else {
          // Run analysis and object detection in parallel
          const [analysis, objects] = await Promise.all([
            analyzeFrame(base64Image),
            isAnnotating ? detectObjects(base64Image) : Promise.resolve([])
          ]);

          setAnalysisResult(analysis);
          setVisionHistory(prev => [analysis, ...prev].slice(0, 5));
          setDetectedObjects(objects);
          
          // If vision voice is active, speak the result
          if (isVisionVoiceActive) {
            speakMessage(analysis, 'vision-analysis');
          }
        }
      }
    } catch (error) {
      console.error('Capture/Analyze error:', error);
    } finally {
      setIsAnalyzing(false);
    }
  }, [isAnalyzing, isVoiceMode, speakMessage, isAnnotating, isOCRMode, isVisionVoiceActive]);

  // Video Recording Functions
  const startRecording = () => {
    if (!videoStream) return;
    
    const recorder = new MediaRecorder(videoStream);
    const chunks: Blob[] = [];
    
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) {
        chunks.push(e.data);
      }
    };
    
    recorder.onstop = () => {
      setRecordedChunks(chunks);
    };
    
    recorder.start();
    setMediaRecorder(recorder);
    setIsRecordingVideo(true);
  };

  const stopRecording = () => {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.stop();
      setIsRecordingVideo(false);
    }
  };

  const saveRecording = () => {
    if (recordedChunks.length === 0) return;
    
    const blob = new Blob(recordedChunks, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nova-recording-${Date.now()}.webm`;
    a.click();
    URL.revokeObjectURL(url);
    setRecordedChunks([]);
  };

  // Video Upload and Analysis
  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setSelectedVideoFile(file);
    setVideoAnalysisResult(null);
    setIsAnalyzingVideoFile(true);

    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = reader.result as string;
        const result = await analyzeVideoFile(base64, file.type);
        setVideoAnalysisResult(result);
        setIsAnalyzingVideoFile(false);
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error('Video upload analysis error:', error);
      setIsAnalyzingVideoFile(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result as string;
      setSelectedFile({
        name: file.name,
        type: file.type,
        data: base64
      });
    };
    reader.readAsDataURL(file);
  };

  // Drawing Annotations
  useEffect(() => {
    if (!canvasRef.current || !videoRef.current || !isAnnotating) return;
    
    const canvas = canvasRef.current;
    const video = videoRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrame: number;

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      if (detectedObjects.length > 0) {
        detectedObjects.forEach(obj => {
          const [ymin, xmin, ymax, xmax] = obj.box_2d;
          const x = (xmin / 1000) * canvas.width;
          const y = (ymin / 1000) * canvas.height;
          const width = ((xmax - xmin) / 1000) * canvas.width;
          const height = ((ymax - ymin) / 1000) * canvas.height;

          ctx.strokeStyle = '#3b82f6';
          ctx.lineWidth = 3;
          ctx.strokeRect(x, y, width, height);

          ctx.fillStyle = '#3b82f6';
          ctx.font = 'bold 14px Inter';
          const labelWidth = ctx.measureText(obj.label).width;
          ctx.fillRect(x, y - 25, labelWidth + 20, 25);
          
          ctx.fillStyle = 'white';
          ctx.fillText(obj.label, x + 10, y - 8);
        });
      }

      animationFrame = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(animationFrame);
  }, [detectedObjects, isAnnotating]);

  // Live Vision Loop
  useEffect(() => {
    let interval: any;
    if (isLiveVisionActive && isVideoModeOpen && videoStream) {
      interval = setInterval(() => {
        if (!isAnalyzing) {
          captureAndAnalyze();
        }
      }, 5000); // Analyze every 5 seconds in live mode
    }
    return () => clearInterval(interval);
  }, [isLiveVisionActive, isVideoModeOpen, videoStream, isAnalyzing, captureAndAnalyze]);

  const handleSend = React.useCallback(async (overrideInput?: string, fromVoice: boolean = false) => {
    const messageContent = overrideInput || input;
    if (!messageContent.trim() || !currentSessionId || isTyping || !user) return;

    const isVoiceInput = fromVoice || !!overrideInput;

    // Stop recording if we're sending a message
    if (isRecording) {
      recognitionRef.current?.stop();
    }

    const userMessageId = generateUUID();
    const userMessage: Message = {
      id: userMessageId,
      role: 'user',
      content: messageContent,
      timestamp: Date.now(),
      image: selectedImage || undefined,
      file: selectedFile || undefined
    };

    try {
      const userId = user.uid;
      
      // Update state immediately for better UX
      setSessions(prev => prev.map(s => {
        if (s.id === currentSessionId) {
          const updatedMessages = [...(s.messages || []), userMessage];
          localStorage.setItem(`nova_messages_${userId}_${currentSessionId}`, JSON.stringify(updatedMessages));
          return { ...s, messages: updatedMessages, lastUpdated: Date.now() };
        }
        return s;
      }));

      setInput('');
      setSelectedImage(null);
      setSelectedFile(null);
      setIsTyping(true);

      // Generate title if it's the first message
      const currentMessages = currentSession?.messages || [];
      if (currentMessages.length === 0) {
        generateTitle(messageContent).then((title) => {
          setSessions(prev => {
            const updated = prev.map(s => s.id === currentSessionId ? { ...s, title } : s);
            localStorage.setItem(`nova_sessions_${userId}`, JSON.stringify(updated.map(({messages, ...rest}) => rest)));
            return updated;
          });
        }).catch(err => console.error('Title generation failed:', err));
      }

      const assistantMessageId = generateUUID();
      let assistantContent = '';
      let groundingMetadata: any = null;

      // Create assistant message placeholder
      const assistantMessage: Message = {
        id: assistantMessageId,
        role: 'assistant',
        content: '',
        timestamp: Date.now()
      };
      
      setSessions(prev => prev.map(s => {
        if (s.id === currentSessionId) {
          const updatedMessages = [...(s.messages || []), assistantMessage];
          localStorage.setItem(`nova_messages_${userId}_${currentSessionId}`, JSON.stringify(updatedMessages));
          return { ...s, messages: updatedMessages };
        }
        return s;
      }));

      const stream = sendMessageStream([...currentMessages, userMessage], isVoiceMode || isVoiceInput, persona, isSearchEnabled);
      
      try {
        for await (const chunk of stream) {
          if (chunk.type === 'text') {
            assistantContent += chunk.content;
            setSessions(prev => prev.map(s => {
              if (s.id === currentSessionId) {
                const updatedMessages = s.messages.map(m => m.id === assistantMessageId ? { ...m, content: assistantContent } : m);
                localStorage.setItem(`nova_messages_${userId}_${currentSessionId}`, JSON.stringify(updatedMessages));
                return { ...s, messages: updatedMessages };
              }
              return s;
            }));
          } else if (chunk.type === 'grounding') {
            groundingMetadata = chunk.metadata;
            setSessions(prev => prev.map(s => {
              if (s.id === currentSessionId) {
                const updatedMessages = (s.messages || []).map(m => m.id === assistantMessageId ? { ...m, groundingMetadata } : m);
                localStorage.setItem(`nova_messages_${userId}_${currentSessionId}`, JSON.stringify(updatedMessages));
                return { ...s, messages: updatedMessages };
              }
              return s;
            }));
          } else if (chunk.type === 'functionCall') {
            setIsExecutingTool(true);
            try {
              for (const call of chunk.calls) {
                if (call.name === 'playMusic') {
                  const { query } = call.args as { query: string };
                  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
                  window.open(searchUrl, '_blank');
                  assistantContent += `\n\n*Searching for and playing: ${query} on YouTube...*`;
                } else if (call.name === 'generateImage') {
                  const { prompt } = call.args as { prompt: string };
                  assistantContent += `\n\n*Generating image for: "${prompt}"...*`;
                  
                  setSessions(prev => prev.map(s => {
                    if (s.id === currentSessionId) {
                      const updatedMessages = s.messages.map(m => m.id === assistantMessageId ? { ...m, content: assistantContent } : m);
                      localStorage.setItem(`nova_messages_${userId}_${currentSessionId}`, JSON.stringify(updatedMessages));
                      return { ...s, messages: updatedMessages };
                    }
                    return s;
                  }));

                  const imageUrl = await generateImage(prompt);
                  if (imageUrl) {
                    assistantContent = assistantContent.replace(`\n\n*Generating image for: "${prompt}"...*`, `\n\n*Image generated for: "${prompt}"*`);
                    setSessions(prev => prev.map(s => {
                      if (s.id === currentSessionId) {
                        const updatedMessages = (s.messages || []).map(m => m.id === assistantMessageId ? { ...m, image: imageUrl, content: assistantContent } : m);
                        localStorage.setItem(`nova_messages_${userId}_${currentSessionId}`, JSON.stringify(updatedMessages));
                        return { ...s, messages: updatedMessages };
                      }
                      return s;
                    }));
                  } else {
                    assistantContent += `\n\n*Failed to generate image.*`;
                  }
                } else if (call.name === 'generateVideo') {
                  const { prompt } = call.args as { prompt: string };
                  assistantContent += `\n\n*Generating video for: "${prompt}"...*`;
                  
                  setSessions(prev => prev.map(s => {
                    if (s.id === currentSessionId) {
                      const updatedMessages = s.messages.map(m => m.id === assistantMessageId ? { ...m, content: assistantContent } : m);
                      localStorage.setItem(`nova_messages_${userId}_${currentSessionId}`, JSON.stringify(updatedMessages));
                      return { ...s, messages: updatedMessages };
                    }
                    return s;
                  }));

                  const videoUrl = await generateVideo(prompt);
                  if (videoUrl) {
                    assistantContent = assistantContent.replace(`\n\n*Generating video for: "${prompt}"...*`, `\n\n*Video generated for: "${prompt}"*`);
                    setSessions(prev => prev.map(s => {
                      if (s.id === currentSessionId) {
                        const updatedMessages = (s.messages || []).map(m => m.id === assistantMessageId ? { ...m, video: videoUrl, content: assistantContent } : m);
                        localStorage.setItem(`nova_messages_${userId}_${currentSessionId}`, JSON.stringify(updatedMessages));
                        return { ...s, messages: updatedMessages };
                      }
                      return s;
                    }));
                  } else {
                    assistantContent += `\n\n*Failed to generate video.*`;
                  }
                } else if (call.name === 'openApp') {
                  const { appName, query } = call.args as { appName: string, query?: string };
                  const appLower = appName.toLowerCase();
                  let appUrl = '';
                  let appDisplayName = appName;

                  const appMappings: Record<string, string> = {
                    'whatsapp': 'whatsapp://',
                    'instagram': 'instagram://',
                    'spotify': 'spotify://',
                    'maps': 'https://www.google.com/maps/search/?api=1&query=',
                    'google maps': 'https://www.google.com/maps/search/?api=1&query=',
                    'calendar': 'https://calendar.google.com/',
                    'google calendar': 'https://calendar.google.com/',
                    'youtube': 'https://www.youtube.com/results?search_query=',
                    'facebook': 'fb://',
                    'twitter': 'twitter://',
                    'x': 'twitter://',
                    'linkedin': 'linkedin://',
                    'gmail': 'mailto:',
                    'mail': 'mailto:',
                    'settings': 'app-settings:',
                    'camera': 'camera:',
                    'photos': 'photos-redirect://',
                    'clock': 'clock-app:',
                    'notes': 'notes://',
                    'reminders': 'x-apple-reminder://',
                    'tiktok': 'snssdk1128://',
                    'snapchat': 'snapchat://',
                    'telegram': 'tg://',
                    'discord': 'discord://',
                    'slack': 'slack://',
                    'zoom': 'zoomus://',
                    'teams': 'msteams://',
                    'skype': 'skype:',
                    'netflix': 'nflx://',
                    'prime video': 'aiv://',
                    'disney+': 'disneyplus://',
                    'hulu': 'hulu://',
                    'app store': 'itms-apps://',
                    'play store': 'market://',
                    'uber': 'uber://',
                    'lyft': 'lyft://',
                    'doordash': 'doordash://',
                    'grubhub': 'grubhub://',
                  };

                  if (appMappings[appLower]) {
                    appUrl = appMappings[appLower];
                    if (query) {
                      if (appLower.includes('maps')) {
                        appUrl += encodeURIComponent(query);
                      } else if (appLower === 'youtube') {
                        appUrl += encodeURIComponent(query);
                      } else if (appLower === 'spotify') {
                        appUrl = `spotify:search:${encodeURIComponent(query)}`;
                      }
                    }
                  } else {
                    if (appLower.includes('.') && !appLower.includes(' ')) {
                      appUrl = appLower.startsWith('http') ? appLower : `https://${appLower}`;
                    } else {
                      appUrl = `https://www.google.com/search?q=${encodeURIComponent(appName + (query ? ' ' + query : ''))}`;
                    }
                  }

                  window.open(appUrl, '_blank');
                  assistantContent += `\n\n*Opening ${appDisplayName}${query ? ' and searching for: ' + query : ''}...*`;
                } else if (call.name === 'sendMessage') {
                  const { recipient, message } = call.args as { recipient: string, message: string };
                  setPendingToolCall({
                    id: call.id || generateUUID(),
                    name: 'sendMessage',
                    args: { recipient, message },
                    assistantMessageId
                  });
                  assistantContent += `\n\n*Nova is waiting for your confirmation to send a message to ${recipient}...*`;
                }
                
                setSessions(prev => prev.map(s => {
                  if (s.id === currentSessionId) {
                    const updatedMessages = s.messages.map(m => m.id === assistantMessageId ? { ...m, content: assistantContent } : m);
                    localStorage.setItem(`nova_messages_${userId}_${currentSessionId}`, JSON.stringify(updatedMessages));
                    return { ...s, messages: updatedMessages };
                  }
                  return s;
                }));
              }
            } finally {
              setIsExecutingTool(false);
            }
          }
        }
      } catch (streamError) {
        console.error('Stream processing error:', streamError);
        assistantContent += `\n\n*Error: ${streamError instanceof Error ? streamError.message : 'An error occurred during generation.'}*`;
        setSessions(prev => prev.map(s => {
          if (s.id === currentSessionId) {
            const updatedMessages = s.messages.map(m => m.id === assistantMessageId ? { ...m, content: assistantContent } : m);
            localStorage.setItem(`nova_messages_${userId}_${currentSessionId}`, JSON.stringify(updatedMessages));
            return { ...s, messages: updatedMessages };
          }
          return s;
        }));
      }

      if ((isVoiceMode || isVoiceInput) && assistantContent) {
        await speakMessage(assistantContent, assistantMessageId);
      }
    } catch (error) {
      console.error('Error sending message:', error);
    } finally {
      setIsTyping(false);
    }
  }, [input, currentSessionId, isTyping, isRecording, currentSession, isVoiceMode, toggleRecording, speakMessage, user]);

  // Update Speech Recognition handlers when state changes
  useEffect(() => {
    if (recognitionRef.current) {
      recognitionRef.current.onresult = (event: any) => {
        let finalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          }
        }

        if (finalTranscript) {
          if (isVoiceMode) {
            handleSend(finalTranscript, true);
          } else {
            setInput(prev => prev + (prev ? ' ' : '') + finalTranscript);
          }
        }
      };

      recognitionRef.current.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error);
        setIsRecording(false);
      };

      recognitionRef.current.onend = () => {
        setIsRecording(false);
      };
    }
  }, [isVoiceMode, handleSend]);

  // Initialize Speech Recognition
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = true;
      recognitionRef.current.interimResults = true;
    }
  }, []);

  // Auth state listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      console.log("Auth state changed:", user ? `User logged in: ${user.uid}` : "No user");
      setUser(user);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // Fetch sessions and reminders from localStorage
  useEffect(() => {
    if (!user || !isAuthReady) {
      setSessions([]);
      setReminders([]);
      return;
    }

    const userId = user.uid;
    const savedSessions = localStorage.getItem(`nova_sessions_${userId}`);
    if (savedSessions) {
      const parsedSessions = JSON.parse(savedSessions);
      setSessions(parsedSessions.map((s: any) => ({ ...s, messages: s.messages || [] })));
      if (parsedSessions.length > 0 && !currentSessionId) {
        setCurrentSessionId(parsedSessions[0].id);
      }
    } else {
      createNewSession();
    }

    const savedReminders = localStorage.getItem(`nova_reminders_${userId}`);
    if (savedReminders) {
      setReminders(JSON.parse(savedReminders));
    }
  }, [user, isAuthReady]);

  // Fetch messages for the current session from localStorage
  useEffect(() => {
    if (!user || !currentSessionId) return;

    const userId = user.uid;
    const savedMessages = localStorage.getItem(`nova_messages_${userId}_${currentSessionId}`);
    if (savedMessages) {
      const fetchedMessages = JSON.parse(savedMessages);
      setSessions(prev => prev.map(s => 
        s.id === currentSessionId ? { ...s, messages: fetchedMessages } : s
      ));
    }
  }, [user, currentSessionId]);

  // Load settings from local storage (theme/accent still local for now, but could move to Firestore)
  useEffect(() => {
    const savedVoiceMode = localStorage.getItem('nova_voice_mode');
    if (savedVoiceMode === 'true') {
      setIsVoiceMode(true);
    }

    const savedTheme = localStorage.getItem('nova_theme') as 'light' | 'dark';
    if (savedTheme) {
      setTheme(savedTheme);
    }

    const savedAccent = localStorage.getItem('nova_accent');
    if (savedAccent) {
      setAccentColor(savedAccent);
    }
  }, []);

  // Apply theme and accent color
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.style.setProperty('--accent-color', accentColor);
    
    // Calculate a suitable foreground color for the accent
    // Simple heuristic: if it's very light, use dark text, otherwise white
    const hex = accentColor.replace('#', '');
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    const brightness = (r * 299 + g * 587 + b * 114) / 1000;
    root.style.setProperty('--accent-foreground', brightness > 180 ? '#000000' : '#ffffff');
    
    localStorage.setItem('nova_theme', theme);
    localStorage.setItem('nova_accent', accentColor);
  }, [theme, accentColor]);

  // Save sessions to local storage
  useEffect(() => {
    if (sessions.length > 0) {
      localStorage.setItem('nova_sessions', JSON.stringify(sessions));
    }
  }, [sessions]);

  // Save voice mode to local storage
  useEffect(() => {
    localStorage.setItem('nova_voice_mode', isVoiceMode.toString());
  }, [isVoiceMode]);

  // Scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [sessions, currentSessionId]);

  const createNewSession = async () => {
    if (!user) return;
    const userId = user.uid;
    const id = generateUUID();
    const newSession: ChatSession = {
      id: id,
      title: 'New Chat',
      userId: userId,
      lastUpdated: Date.now(),
      createdAt: Date.now(),
      messages: []
    };
    
    setSessions(prev => {
      const updated = [newSession, ...prev];
      localStorage.setItem(`nova_sessions_${userId}`, JSON.stringify(updated.map(({messages, ...rest}) => rest)));
      return updated;
    });
    setCurrentSessionId(id);
  };

  const deleteSession = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) return;
    const userId = user.uid;
    
    setSessions(prev => {
      const updated = prev.filter(s => s.id !== id);
      localStorage.setItem(`nova_sessions_${userId}`, JSON.stringify(updated.map(({messages, ...rest}) => rest)));
      return updated;
    });
    localStorage.removeItem(`nova_messages_${userId}_${id}`);
    
    if (currentSessionId === id) {
      setCurrentSessionId(null);
    }
  };

  const startEditing = (session: ChatSession, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingSessionId(session.id);
    setEditingTitle(session.title);
  };

  const saveTitle = async (e?: React.FormEvent | React.MouseEvent) => {
    e?.stopPropagation();
    if (editingSessionId && editingTitle.trim() && user) {
      const userId = user.uid;
      setSessions(prev => {
        const updated = prev.map(s => s.id === editingSessionId ? { ...s, title: editingTitle.trim(), lastUpdated: Date.now() } : s);
        localStorage.setItem(`nova_sessions_${userId}`, JSON.stringify(updated.map(({messages, ...rest}) => rest)));
        return updated;
      });
    }
    setEditingSessionId(null);
  };

  const cancelEditing = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingSessionId(null);
  };

  const addReminder = async () => {
    if (!user || !newReminderText.trim() || !newReminderDate) return;
    const userId = user.uid;
    const id = generateUUID();
    const newReminder = {
      id: id,
      userId: userId,
      text: newReminderText,
      dueDate: new Date(newReminderDate).toISOString(),
      completed: false,
      createdAt: Date.now()
    };

    setReminders(prev => {
      const updated = [newReminder, ...prev];
      localStorage.setItem(`nova_reminders_${userId}`, JSON.stringify(updated));
      return updated;
    });
    setNewReminderText('');
    setNewReminderDate('');
  };

  const toggleReminder = async (id: string, completed: boolean) => {
    if (!user) return;
    const userId = user.uid;
    setReminders(prev => {
      const updated = prev.map(r => r.id === id ? { ...r, completed: !completed } : r);
      localStorage.setItem(`nova_reminders_${userId}`, JSON.stringify(updated));
      return updated;
    });
  };

  const deleteReminder = async (id: string) => {
    if (!user) return;
    const userId = user.uid;
    setReminders(prev => {
      const updated = prev.filter(r => r.id !== id);
      localStorage.setItem(`nova_reminders_${userId}`, JSON.stringify(updated));
      return updated;
    });
  };



  if (!isAuthReady) {
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center bg-[var(--bg-primary)]">
        <motion.div 
          animate={{ rotate: 360 }}
          transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
          className="w-12 h-12 border-4 border-accent border-t-transparent rounded-full mb-4"
        />
        <p className="text-[var(--text-secondary)] font-bold animate-pulse uppercase tracking-widest text-xs">Initializing Nova...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center bg-[var(--bg-primary)] p-4">
        <div className="max-w-md w-full space-y-12 text-center">
          <div className="space-y-6">
            <motion.div 
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="w-24 h-24 bg-accent rounded-[2.5rem] flex items-center justify-center mx-auto shadow-2xl shadow-accent/30 relative"
            >
              <Bot className="w-12 h-12 text-accent-foreground" />
              <motion.div 
                animate={{ scale: [1, 1.2, 1], opacity: [0.5, 0.8, 0.5] }}
                transition={{ duration: 3, repeat: Infinity }}
                className="absolute inset-0 bg-accent rounded-[2.5rem] blur-2xl -z-10"
              />
            </motion.div>
            <div className="space-y-2">
              <h1 className="text-5xl font-black tracking-tighter text-[var(--text-primary)]">Nova <span className="text-accent">AI</span></h1>
              <p className="text-[var(--text-secondary)] font-medium text-lg">Your next-generation intelligent companion.</p>
            </div>
          </div>

          <div className="space-y-4">
            <button 
              onClick={() => signIn()}
              className="w-full flex items-center justify-center gap-4 px-8 py-5 bg-accent text-accent-foreground rounded-[2rem] font-black text-lg hover:opacity-90 transition-all shadow-2xl shadow-accent/20 active:scale-[0.98] group"
            >
              <LogIn size={24} className="group-hover:translate-x-1 transition-transform" />
              <span>Sign in with Google</span>
            </button>
            <p className="text-[10px] font-black text-[var(--text-secondary)] uppercase tracking-[0.2em] opacity-40">Secure authentication via Firebase</p>
          </div>

          <div className="grid grid-cols-3 gap-6 pt-12">
            {[
              { icon: Sparkles, label: 'Creative' },
              { icon: Globe, label: 'Global' },
              { icon: Bot, label: 'Smart' }
            ].map((item, i) => (
              <div key={i} className="flex flex-col items-center gap-2">
                <div className="w-10 h-10 rounded-2xl bg-[var(--bg-secondary)] flex items-center justify-center text-[var(--text-secondary)] border border-[var(--border-color)]">
                  <item.icon size={18} />
                </div>
                <span className="text-[10px] font-black text-[var(--text-secondary)] uppercase tracking-widest">{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[var(--bg-primary)] font-sans selection:bg-accent/20 selection:text-accent">
      {/* Sidebar */}
      <motion.aside 
        initial={false}
        animate={{ 
          width: isSidebarOpen ? 280 : 0, 
          opacity: isSidebarOpen ? 1 : 0,
          x: isSidebarOpen ? 0 : -20
        }}
        className="relative flex flex-col border-r border-[var(--border-color)] bg-[var(--bg-secondary)]/80 backdrop-blur-xl overflow-hidden z-30"
      >
        <div className="flex items-center justify-between p-5 border-b border-[var(--border-color)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-accent rounded-2xl flex items-center justify-center shadow-2xl shadow-accent/40 group-hover:rotate-12 transition-transform duration-500">
              <Bot className="w-6 h-6 text-accent-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tighter bg-gradient-to-br from-[var(--text-primary)] to-[var(--text-secondary)] bg-clip-text text-transparent">Nova AI</h1>
              <p className="text-[10px] font-black text-accent uppercase tracking-[0.2em] leading-none">Intelligence</p>
            </div>
          </div>
          <button 
            onClick={() => setIsSidebarOpen(false)}
            className="p-2 hover:bg-[var(--bg-primary)] rounded-xl text-[var(--text-secondary)] transition-all hover:text-[var(--text-primary)]"
          >
            <PanelLeftClose size={20} />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <button 
            onClick={createNewSession}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-accent text-accent-foreground rounded-2xl hover:opacity-90 transition-all shadow-lg shadow-accent/20 active:scale-[0.98] group"
          >
            <Plus size={18} className="group-hover:rotate-90 transition-transform duration-300" />
            <span className="text-sm font-bold">New Assistant</span>
          </button>

          <div className="relative group">
            <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] group-focus-within:text-accent transition-colors" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats..."
              className="w-full pl-10 pr-8 py-2.5 bg-[var(--bg-primary)]/50 border border-[var(--border-color)] rounded-2xl text-xs focus:bg-[var(--bg-secondary)] focus:border-accent/50 focus:ring-4 focus:ring-accent/5 transition-all outline-none"
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 hover:bg-[var(--bg-secondary)] rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 space-y-1 custom-scrollbar">
          {sessions
            .filter(s => s.title.toLowerCase().includes(searchQuery.toLowerCase()))
            .map(session => (
            <motion.div
              layout
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              key={session.id}
              onClick={() => setCurrentSessionId(session.id)}
              className={cn(
                "w-full group flex items-center gap-3 px-4 py-3.5 rounded-2xl text-left transition-all cursor-pointer relative overflow-hidden",
                currentSessionId === session.id 
                  ? "bg-accent/10 text-[var(--text-primary)] shadow-sm" 
                  : "hover:bg-[var(--bg-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}
            >
              {currentSessionId === session.id && (
                <motion.div 
                  layoutId="active-session"
                  className="absolute left-0 top-0 bottom-0 w-1 bg-accent"
                />
              )}
              <MessageSquare size={18} className={cn(
                "shrink-0 transition-colors",
                currentSessionId === session.id ? "text-accent" : "text-[var(--text-secondary)] group-hover:text-accent/70"
              )} />
              
              {editingSessionId === session.id ? (
                <div className="flex-1 flex items-center gap-1 min-w-0" onClick={e => e.stopPropagation()}>
                  <input
                    autoFocus
                    type="text"
                    value={editingTitle}
                    onChange={e => setEditingTitle(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') saveTitle();
                      if (e.key === 'Escape') setEditingSessionId(null);
                    }}
                    className="flex-1 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded px-1 py-0.5 text-sm focus:outline-none focus:ring-1 focus:ring-accent"
                  />
                  <button onClick={saveTitle} className="p-1 hover:bg-[var(--bg-primary)] rounded text-green-600">
                    <Check size={14} />
                  </button>
                  <button onClick={cancelEditing} className="p-1 hover:bg-[var(--bg-primary)] rounded text-red-500">
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <>
                  <span className="flex-1 text-sm font-medium truncate">{session.title}</span>
                  <div className={cn(
                    "flex items-center gap-0.5 transition-all",
                    currentSessionId === session.id ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                  )}>
                    <button 
                      onClick={(e) => startEditing(session, e)}
                      className="p-1 hover:bg-[var(--bg-secondary)] rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      title="Rename"
                    >
                      <Edit2 size={14} />
                    </button>
                    <button 
                      onClick={(e) => deleteSession(session.id, e)}
                      className="p-1 hover:bg-[var(--bg-secondary)] rounded-md text-[var(--text-secondary)] hover:text-red-500"
                      title="Delete"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          ))}
        </div>

        <div className="p-4 border-t border-[var(--border-color)] space-y-3 bg-[var(--bg-secondary)]/50">
          <button 
            onClick={() => setIsVoiceMode(!isVoiceMode)}
            className={cn(
              "w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-sm font-medium transition-all group",
              isVoiceMode 
                ? "bg-accent/10 text-accent border border-accent/20 shadow-sm" 
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-primary)] border border-transparent"
            )}
          >
            <div className={cn(
              "w-9 h-9 rounded-xl flex items-center justify-center transition-all",
              isVoiceMode ? "bg-accent text-accent-foreground shadow-lg shadow-accent/20" : "bg-[var(--bg-primary)] text-[var(--text-secondary)] group-hover:bg-accent/10 group-hover:text-accent"
            )}>
              {isVoiceMode ? <Headphones size={18} /> : <Volume2 size={18} />}
            </div>
            <div className="flex-1 text-left">
              <p className="text-xs font-bold">Voice Mode</p>
              <p className="text-[10px] opacity-60 font-medium">{isVoiceMode ? 'Active' : 'Inactive'}</p>
            </div>
            <div className={cn(
              "w-9 h-5 rounded-full relative transition-all duration-300",
              isVoiceMode ? "bg-accent" : "bg-gray-200 dark:bg-gray-800"
            )}>
              <motion.div 
                animate={{ x: isVoiceMode ? 18 : 2 }}
                className="absolute top-1 w-3 h-3 bg-white rounded-full shadow-sm"
              />
            </div>
          </button>

          <button 
            onClick={() => setIsSettingsOpen(true)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl hover:bg-[var(--bg-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all group border border-transparent hover:border-[var(--border-color)]"
          >
            <div className="w-9 h-9 rounded-xl bg-[var(--bg-primary)] flex items-center justify-center group-hover:bg-accent group-hover:text-accent-foreground transition-all shadow-sm">
              <Settings size={18} />
            </div>
            <div className="flex-1 text-left">
              <p className="text-xs font-bold">Settings</p>
              <p className="text-[10px] opacity-60 font-medium">Theme & Preferences</p>
            </div>
          </button>

          <div className="pt-3 border-t border-[var(--border-color)]">
            {user ? (
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-3 overflow-hidden">
                  <div className="w-10 h-10 rounded-xl bg-accent flex items-center justify-center overflow-hidden shrink-0 shadow-md">
                    {user.photoURL ? (
                      <img src={user.photoURL} alt={user.displayName || ''} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <User className="w-6 h-6 text-accent-foreground" />
                    )}
                  </div>
                  <div className="flex flex-col overflow-hidden">
                    <span className="text-xs font-bold truncate text-[var(--text-primary)]">{user.displayName || 'User'}</span>
                    <span className="text-[10px] text-[var(--text-secondary)] truncate font-medium">{user.email}</span>
                  </div>
                </div>
                <button 
                  onClick={() => logout()}
                  className="p-2 hover:bg-red-500/10 rounded-xl text-[var(--text-secondary)] hover:text-red-500 transition-all shrink-0"
                  title="Logout"
                >
                  <LogOut size={18} />
                </button>
              </div>
            ) : (
              <button 
                onClick={() => signIn()}
                className="w-full flex items-center justify-center gap-3 px-4 py-3 bg-accent text-accent-foreground rounded-2xl text-xs font-bold hover:opacity-90 transition-all shadow-lg shadow-accent/20 active:scale-[0.98]"
              >
                <LogIn size={18} />
                <span>Sign in with Google</span>
              </button>
            )}
          </div>
        </div>
      </motion.aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col relative min-w-0 bg-[var(--bg-primary)]">
        {/* Header */}
        <header className="h-16 border-b border-[var(--border-color)] bg-[var(--bg-primary)]/80 backdrop-blur-xl sticky top-0 z-40 flex items-center justify-between px-6">
          <div className="flex items-center gap-4">
            {!isSidebarOpen && (
              <button 
                onClick={() => setIsSidebarOpen(true)}
                className="p-2 hover:bg-[var(--bg-secondary)] rounded-lg transition-colors text-[var(--text-secondary)]"
              >
                <PanelLeftOpen size={20} />
              </button>
            )}
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-accent rounded-lg flex items-center justify-center shadow-lg shadow-accent/20">
                <Sparkles size={16} className="text-accent-foreground" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[var(--text-primary)]">Nova AI</h2>
                <div className="flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
                  <span className="text-[10px] font-bold text-green-500 uppercase tracking-wider">Online</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button 
              onClick={() => setIsVideoModeOpen(true)}
              className="flex items-center gap-2 px-3 py-1.5 bg-[var(--bg-secondary)] hover:bg-[var(--bg-primary)] text-[var(--text-secondary)] border border-[var(--border-color)] rounded-xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 group"
            >
              <Video size={14} className="group-hover:text-accent transition-colors" />
              <span>Video</span>
            </button>
            <button 
              onClick={() => setIsVoiceMode(!isVoiceMode)}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 group border",
                isVoiceMode 
                  ? "bg-accent text-accent-foreground border-accent shadow-lg shadow-accent/20" 
                  : "bg-[var(--bg-secondary)] hover:bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-color)]"
              )}
            >
              {isVoiceMode ? <Headphones size={14} className="animate-pulse" /> : <Volume2 size={14} className="group-hover:text-accent transition-colors" />}
              <span>Voice</span>
            </button>
          </div>
        </header>

        {/* Chat Area */}
        <div 
          ref={chatContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto relative custom-scrollbar"
        >
          <AnimatePresence>
            {isVoiceMode && (
              <motion.div 
                initial={{ y: -20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -20, opacity: 0 }}
                className="sticky top-4 left-0 right-0 z-20 flex justify-center pointer-events-none"
              >
                <div className={cn(
                  "px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest shadow-lg flex items-center gap-3 border transition-all duration-500 backdrop-blur-md",
                  isRecording ? "bg-red-600 text-white border-red-400" : 
                  isPlayingAudio ? "bg-accent text-accent-foreground border-accent/40" :
                  isTyping ? "bg-gray-800 dark:bg-gray-700 text-white border-gray-600" :
                  "bg-[var(--bg-secondary)]/90 text-[var(--text-secondary)] border-[var(--border-color)]"
                )}>
                  <VoiceVisualizer 
                    isListening={isRecording} 
                    isProcessing={isTyping} 
                    isSpeaking={isPlayingAudio} 
                  />
                  <span className="pointer-events-none">
                    {isRecording ? 'Listening...' : 
                     isTyping ? 'Processing...' : 
                     isPlayingAudio ? 'Speaking...' : 
                     'Voice Mode Active'}
                  </span>
                  {isPlayingAudio && (
                    <button 
                      onClick={stopAudio}
                      className="ml-2 pl-2 border-l border-white/20 hover:text-accent-foreground/80 pointer-events-auto"
                    >
                      Stop
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="max-w-3xl mx-auto px-4 py-12">
            {(!currentSession || !currentSession.messages || currentSession.messages.length === 0) ? (
              <div className="flex flex-col items-center justify-center h-full mt-12 text-center space-y-8">
                <motion.div 
                  initial={{ scale: 0.8, opacity: 0, rotate: -10 }}
                  animate={{ scale: 1, opacity: 1, rotate: 0 }}
                  transition={{ type: "spring", damping: 12 }}
                  className="w-20 h-20 bg-accent rounded-3xl flex items-center justify-center shadow-2xl shadow-accent/30 relative"
                >
                  <Sparkles className="w-10 h-10 text-accent-foreground" />
                  <motion.div 
                    animate={{ scale: [1, 1.2, 1], opacity: [0.5, 0.8, 0.5] }}
                    transition={{ duration: 3, repeat: Infinity }}
                    className="absolute inset-0 bg-accent rounded-3xl blur-xl -z-10"
                  />
                </motion.div>
                <div className="space-y-3">
                  <h1 className="text-4xl font-black tracking-tight text-[var(--text-primary)] sm:text-5xl">
                    Nova <span className="text-accent">AI</span>
                  </h1>
                  <p className="text-[var(--text-secondary)] max-w-md mx-auto text-lg font-medium leading-relaxed">
                    Your intelligent companion for creation, exploration, and problem-solving.
                  </p>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full max-w-2xl pt-4">
                  {(isVoiceMode ? [
                    { text: "What's the weather like?", icon: Globe },
                    { text: "Tell me a joke", icon: Sparkles },
                    { text: "Set a 5 minute timer", icon: Bot },
                    { text: "What's on my calendar?", icon: MessageSquare }
                  ] : [
                    { text: "Write a professional email", icon: FileText },
                    { text: "Explain quantum physics", icon: Globe },
                    { text: "Help me plan a trip", icon: Sparkles },
                    { text: "Debug some React code", icon: Bot }
                  ]).map((suggestion, i) => (
                    <motion.button 
                      key={i}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.1 }}
                      onClick={() => setInput(suggestion.text)}
                      className="p-5 text-left bg-[var(--bg-secondary)]/50 backdrop-blur-sm border border-[var(--border-color)] rounded-2xl hover:border-accent hover:bg-accent/5 hover:shadow-xl transition-all group relative overflow-hidden"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-xl bg-[var(--bg-primary)] flex items-center justify-center group-hover:bg-accent group-hover:text-accent-foreground transition-all">
                          <suggestion.icon size={18} />
                        </div>
                        <p className="text-sm font-bold text-[var(--text-primary)] group-hover:translate-x-1 transition-transform">
                          {suggestion.text}
                        </p>
                      </div>
                    </motion.button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {currentSession?.messages?.map((message, index) => {
                  const prevMessage = index > 0 ? currentSession.messages[index - 1] : null;
                  const isSameSender = prevMessage?.role === message.role;
                  const messageDate = new Date(message.timestamp);
                  const prevMessageDate = prevMessage ? new Date(prevMessage.timestamp) : null;
                  const showDateSeparator = !prevMessageDate || messageDate.toDateString() !== prevMessageDate.toDateString();

                  return (
                    <React.Fragment key={message.id}>
                      {showDateSeparator && (
                        <div className="flex justify-center my-8">
                          <span className="px-4 py-1 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-full text-[10px] font-black uppercase tracking-widest text-[var(--text-muted)] shadow-sm">
                            {formatDateSeparator(messageDate)}
                          </span>
                        </div>
                      )}
                      <motion.div 
                        initial={{ y: 20, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        className={cn(
                          "flex gap-4 group",
                          message.role === 'user' ? "flex-row-reverse" : "flex-row",
                          isSameSender ? "-mt-4" : "mt-0"
                        )}
                      >
                        <div className={cn(
                          "w-8 h-8 rounded-xl flex-shrink-0 flex items-center justify-center shadow-sm transition-transform group-hover:scale-110",
                          message.role === 'user' ? "bg-[var(--bg-secondary)] border border-[var(--border-color)]" : "bg-accent",
                          isSameSender ? "opacity-0 pointer-events-none" : "opacity-100"
                        )}>
                          {message.role === 'user' ? <User size={14} className="text-[var(--text-secondary)]" /> : <Bot size={14} className="text-accent-foreground" />}
                        </div>
                        <div className={cn(
                          "flex flex-col max-w-[85%] space-y-2",
                          message.role === 'user' ? "items-end" : "items-start"
                        )}>
                          <div className={cn(
                            "px-5 py-4 rounded-2xl text-sm shadow-sm transition-all relative",
                            message.role === 'user' 
                              ? "bg-accent text-accent-foreground rounded-tr-none shadow-accent/10" 
                              : "bg-[var(--bg-secondary)]/80 backdrop-blur-md border border-[var(--border-color)] text-[var(--text-primary)] rounded-tl-none glass",
                            isSameSender && message.role === 'user' ? "rounded-tr-2xl" : "",
                            isSameSender && message.role === 'assistant' ? "rounded-tl-2xl" : ""
                          )}>
                            {message.image && (
                              <div className="mb-4 rounded-xl overflow-hidden border border-[var(--border-color)]/20 shadow-xl">
                                <img src={message.image} alt="Content" className="w-full h-auto max-h-96 object-contain" referrerPolicy="no-referrer" />
                              </div>
                            )}
                            {message.video && (
                              <div className="mb-4 rounded-xl overflow-hidden border border-[var(--border-color)]/20 shadow-xl">
                                <video src={message.video} controls className="w-full h-auto max-h-96 object-contain" />
                              </div>
                            )}
                            {message.file && (
                              <div className="mb-4 p-4 bg-[var(--bg-primary)]/50 rounded-xl border border-[var(--border-color)] flex items-center gap-4">
                                <div className="w-10 h-10 bg-accent/10 rounded-xl flex items-center justify-center">
                                  <FileText size={20} className="text-accent shrink-0" />
                                </div>
                                <div className="flex flex-col overflow-hidden">
                                  <span className="text-sm font-bold truncate">{message.file.name}</span>
                                  <span className="text-[10px] font-black opacity-50 uppercase tracking-widest">{message.file.type.split('/')[1] || 'file'}</span>
                                </div>
                              </div>
                            )}
                            <div className="markdown-body leading-relaxed">
                              <Markdown>{message.content}</Markdown>
                            </div>

                            {message.groundingMetadata?.groundingChunks && (
                              <div className="mt-4 pt-3 border-t border-[var(--border-color)]/50 space-y-2">
                                <p className="text-[10px] font-bold uppercase tracking-wider opacity-50 flex items-center gap-1.5">
                                  <Globe size={10} />
                                  Sources
                                </p>
                                <div className="flex flex-wrap gap-2">
                                  {message.groundingMetadata.groundingChunks.map((chunk: any, i: number) => (
                                    chunk.web && (
                                      <a 
                                        key={i}
                                        href={chunk.web.uri}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center gap-1.5 px-2 py-1 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg text-[10px] hover:border-accent transition-all"
                                      >
                                        <span className="truncate max-w-[150px]">{chunk.web.title}</span>
                                        <ExternalLink size={8} />
                                      </a>
                                    )
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                            
                          {pendingToolCall && pendingToolCall.assistantMessageId === message.id && pendingToolCall.name === 'sendMessage' && (
                            <div className="mt-4 p-3 bg-accent/5 border border-accent/10 rounded-xl space-y-3">
                              <div className="flex items-center gap-2 text-accent font-semibold text-xs uppercase tracking-wider">
                                <MessageSquare size={14} />
                                Confirm Message
                              </div>
                              <div className="space-y-1.5">
                                <div className="text-[10px] text-accent/60 font-bold uppercase tracking-widest">Recipient</div>
                                <div className="text-sm font-medium text-[var(--text-primary)]">{pendingToolCall.args.recipient}</div>
                              </div>
                              <div className="space-y-1.5">
                                <div className="text-[10px] text-accent/60 font-bold uppercase tracking-widest">Message</div>
                                <div className="text-sm text-[var(--text-secondary)] bg-[var(--bg-primary)]/50 p-2 rounded-lg border border-[var(--border-color)] italic">
                                  "{pendingToolCall.args.message}"
                                </div>
                              </div>
                              <div className="flex gap-2 pt-1">
                                <button 
                                  onClick={executePendingTool}
                                  className="flex-1 bg-accent text-accent-foreground py-2 rounded-lg text-xs font-bold hover:opacity-90 transition-all active:scale-95 flex items-center justify-center gap-2 shadow-sm"
                                >
                                  <Check size={14} />
                                  Confirm & Send
                                </button>
                                <button 
                                  onClick={cancelPendingTool}
                                  className="px-3 bg-[var(--bg-secondary)] text-[var(--text-secondary)] border border-[var(--border-color)] py-2 rounded-lg text-xs font-bold hover:bg-[var(--bg-primary)] transition-all active:scale-95"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}

                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-[10px] text-gray-400 px-1 flex items-center gap-1">
                              <Clock size={8} />
                              {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                            {message.role === 'assistant' && (
                              <div className="flex items-center gap-1">
                                {speakingMessageId === message.id && (
                                  <div className="mr-1">
                                    <MiniVoiceVisualizer isSpeaking={true} />
                                  </div>
                                )}
                                <button 
                                  onClick={() => isPlayingAudio && speakingMessageId === message.id ? stopAudio() : speakMessage(message.content, message.id)}
                                  className={cn(
                                    "p-1 rounded-md transition-all",
                                    isPlayingAudio && speakingMessageId === message.id ? "text-accent bg-accent/10" : "text-[var(--text-secondary)] hover:bg-[var(--bg-primary)] hover:text-[var(--text-primary)]"
                                  )}
                                  title={isPlayingAudio && speakingMessageId === message.id ? "Stop speaking" : "Speak message"}
                                >
                                  {isPlayingAudio && speakingMessageId === message.id ? <VolumeX size={12} /> : <Volume2 size={12} />}
                                </button>
                              </div>
                            )}
                            {message.role === 'user' && (
                              <span className="text-[9px] font-black uppercase tracking-widest text-accent/40">Sent</span>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    </React.Fragment>
                  );
                })}
                {isTyping && currentSession?.messages && currentSession.messages.length > 0 && currentSession.messages[currentSession.messages.length - 1]?.role === 'user' && (
                  <div className="flex gap-4">
                    <div className="w-8 h-8 rounded-lg bg-accent flex-shrink-0 flex items-center justify-center">
                      <Bot size={16} className="text-accent-foreground" />
                    </div>
                    <div className="flex items-center gap-1 px-4 py-3 bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded-2xl rounded-tl-none shadow-sm">
                      <div className="w-1.5 h-1.5 bg-[var(--text-secondary)] rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                      <div className="w-1.5 h-1.5 bg-[var(--text-secondary)] rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                      <div className="w-1.5 h-1.5 bg-[var(--text-secondary)] rounded-full animate-bounce"></div>
                    </div>
                  </div>
                )}
                {pendingToolCall && (
                  <motion.div 
                    initial={{ scale: 0.95, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="flex justify-center py-4"
                  >
                    <div className="bg-[var(--bg-secondary)] border-2 border-accent/20 rounded-3xl p-6 shadow-xl max-w-sm w-full space-y-4">
                      <div className="flex items-center gap-3 text-accent">
                        <div className="w-10 h-10 bg-accent/10 rounded-full flex items-center justify-center">
                          <Bot size={20} />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-[var(--text-primary)]">Action Required</h3>
                          <p className="text-[10px] text-accent/60 uppercase tracking-wider font-bold">Nova needs your confirmation</p>
                        </div>
                      </div>
                      
                      <div className="bg-[var(--bg-primary)] rounded-2xl p-4 space-y-3">
                        <div className="space-y-1">
                          <p className="text-[10px] text-[var(--text-secondary)] font-bold uppercase">Recipient</p>
                          <p className="text-sm font-semibold text-[var(--text-primary)]">{pendingToolCall.args.recipient}</p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-[10px] text-[var(--text-secondary)] font-bold uppercase">Message</p>
                          <p className="text-sm text-[var(--text-primary)] leading-relaxed italic">"{pendingToolCall.args.message}"</p>
                        </div>
                      </div>

                      <div className="flex gap-2 pt-2">
                        <button 
                          onClick={cancelPendingTool}
                          className="flex-1 px-4 py-2.5 rounded-xl text-sm font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-primary)] transition-all"
                        >
                          Cancel
                        </button>
                        <button 
                          onClick={executePendingTool}
                          className="flex-1 px-4 py-2.5 rounded-xl text-sm font-bold bg-accent text-accent-foreground hover:opacity-90 shadow-lg shadow-accent/20 transition-all active:scale-95"
                        >
                          Confirm & Send
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
                {isExecutingTool && (
                  <div className="flex justify-center py-6">
                    <motion.div 
                      initial={{ scale: 0.9, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="flex items-center gap-4 px-6 py-3 bg-accent/10 text-accent rounded-2xl text-xs font-black uppercase tracking-widest border border-accent/20 shadow-xl shadow-accent/5 backdrop-blur-sm"
                    >
                      <div className="flex gap-1.5">
                        <motion.div 
                          animate={{ scale: [1, 1.5, 1], opacity: [0.5, 1, 0.5] }}
                          transition={{ duration: 1, repeat: Infinity, delay: 0 }}
                          className="w-2 h-2 bg-accent rounded-full" 
                        />
                        <motion.div 
                          animate={{ scale: [1, 1.5, 1], opacity: [0.5, 1, 0.5] }}
                          transition={{ duration: 1, repeat: Infinity, delay: 0.2 }}
                          className="w-2 h-2 bg-accent rounded-full" 
                        />
                        <motion.div 
                          animate={{ scale: [1, 1.5, 1], opacity: [0.5, 1, 0.5] }}
                          transition={{ duration: 1, repeat: Infinity, delay: 0.4 }}
                          className="w-2 h-2 bg-accent rounded-full" 
                        />
                      </div>
                      <span>Nova is executing a task</span>
                    </motion.div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          <AnimatePresence>
            {showScrollButton && (
              <motion.button
                initial={{ opacity: 0, scale: 0.8, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.8, y: 10 }}
                onClick={scrollToBottom}
                className="fixed bottom-32 right-8 p-3 bg-accent text-accent-foreground rounded-full shadow-2xl hover:scale-110 transition-all active:scale-95 z-50 border border-accent/20"
              >
                <ArrowDown size={20} />
              </motion.button>
            )}
          </AnimatePresence>
        </div>

        {/* Input Area */}
        <div className="p-6 bg-gradient-to-t from-[var(--bg-primary)] via-[var(--bg-primary)] to-transparent">
          <div className="max-w-3xl mx-auto relative">
            {(selectedImage || selectedFile) && (
              <motion.div 
                initial={{ y: 10, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="mb-3 flex flex-wrap gap-2"
              >
                {selectedImage && (
                  <div className="relative w-20 h-20 rounded-2xl overflow-hidden border-2 border-accent shadow-lg">
                    <img src={selectedImage} alt="Preview" className="w-full h-full object-cover" />
                    <button onClick={() => setSelectedImage(null)} className="absolute top-1 right-1 p-1 bg-black/50 text-white rounded-full hover:bg-black/70 transition-colors">
                      <X size={12} />
                    </button>
                  </div>
                )}
                {selectedFile && (
                  <div className="relative flex items-center gap-3 px-4 py-2 bg-[var(--bg-secondary)] border-2 border-accent rounded-2xl shadow-lg">
                    <FileText size={18} className="text-accent" />
                    <span className="text-xs font-bold truncate max-w-[150px]">{selectedFile.name}</span>
                    <button onClick={() => setSelectedFile(null)} className="p-1 hover:bg-[var(--bg-primary)] rounded-full transition-colors">
                      <X size={12} />
                    </button>
                  </div>
                )}
              </motion.div>
            )}
            <div className="relative flex items-end gap-2 bg-[var(--bg-secondary)]/80 backdrop-blur-xl border border-[var(--border-color)] rounded-[2rem] p-3 shadow-2xl focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/5 transition-all glass">
              <div className="flex items-center gap-1">
                <button
                  onClick={() => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.accept = 'image/*';
                    input.onchange = (e: any) => {
                      const file = e.target.files[0];
                      if (file) {
                        const reader = new FileReader();
                        reader.onload = (e) => setSelectedImage(e.target?.result as string);
                        reader.readAsDataURL(file);
                      }
                    };
                    input.click();
                  }}
                  className="p-3 text-[var(--text-secondary)] hover:bg-accent/10 hover:text-accent rounded-2xl transition-all"
                  title="Upload Image"
                >
                  <ImageIcon size={20} />
                </button>
                <button
                  onClick={() => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.onchange = (e: any) => {
                      const file = e.target.files[0];
                      if (file) {
                        const reader = new FileReader();
                        reader.onload = (e) => setSelectedFile({
                          name: file.name,
                          type: file.type,
                          data: e.target?.result as string
                        });
                        reader.readAsDataURL(file);
                      }
                    };
                    input.click();
                  }}
                  className="p-3 text-[var(--text-secondary)] hover:bg-accent/10 hover:text-accent rounded-2xl transition-all"
                  title="Upload File"
                >
                  <FileText size={20} />
                </button>
                <button
                  onClick={() => setIsSearchEnabled(!isSearchEnabled)}
                  className={cn(
                    "p-3 rounded-2xl transition-all active:scale-95",
                    isSearchEnabled ? "text-accent bg-accent/10" : "text-[var(--text-secondary)] hover:bg-accent/10 hover:text-accent"
                  )}
                  title={isSearchEnabled ? "Web Search Enabled" : "Web Search Disabled"}
                >
                  <Globe size={20} />
                </button>
              </div>
              
              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Ask Nova anything..."
                className="flex-1 max-h-48 min-h-[48px] py-3.5 px-4 bg-transparent border-none focus:ring-0 text-sm font-medium resize-none text-[var(--text-primary)] placeholder-[var(--text-secondary)]/40"
              />

              <div className="flex items-center gap-1">
                <button
                  onClick={toggleRecording}
                  className={cn(
                    "p-3 rounded-2xl transition-all active:scale-95 relative overflow-hidden",
                    isRecording 
                      ? "bg-red-500 text-white shadow-lg shadow-red-500/30" 
                      : "text-[var(--text-secondary)] hover:bg-accent/10 hover:text-accent"
                  )}
                  title={isRecording ? "Stop recording" : "Start voice input"}
                >
                  {isRecording ? <MicOff size={20} className="relative z-10" /> : <Mic size={20} className="relative z-10" />}
                </button>
                <button
                  onClick={() => handleSend()}
                  disabled={!input.trim() || isTyping}
                  className={cn(
                    "p-3 rounded-2xl transition-all active:scale-95 disabled:opacity-50 disabled:active:scale-100 shadow-lg",
                    input.trim() ? "bg-accent text-accent-foreground shadow-accent/20 hover:opacity-90" : "bg-[var(--bg-primary)] text-[var(--text-secondary)]"
                  )}
                >
                  <Send size={20} />
                </button>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-center gap-6">
              <div className="flex items-center gap-2 text-[10px] text-[var(--text-secondary)] font-black uppercase tracking-[0.15em] opacity-40">
                <Command size={10} />
                <span>Enter to send</span>
              </div>
              <div className="w-1.5 h-1.5 bg-[var(--border-color)] rounded-full opacity-30"></div>
              <div className="flex items-center gap-2 text-[10px] text-[var(--text-secondary)] font-black uppercase tracking-[0.15em] opacity-40">
                <span>Shift + Enter for new line</span>
              </div>
            </div>
          </div>
        </div>
      </main>
      <AnimatePresence>
        {isVideoModeOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black backdrop-blur-xl"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="w-full h-full bg-gray-950 overflow-hidden relative"
            >
              <video 
                autoPlay 
                muted 
                playsInline 
                ref={videoRef}
                onLoadedMetadata={() => {
                  if (videoRef.current && canvasRef.current) {
                    canvasRef.current.width = videoRef.current.videoWidth;
                    canvasRef.current.height = videoRef.current.videoHeight;
                  }
                }}
                className={`w-full h-full object-cover transition-opacity duration-1000 ${videoStream ? 'opacity-80' : 'opacity-0'}`}
              />
              <canvas 
                ref={canvasRef}
                className="absolute inset-0 w-full h-full pointer-events-none z-10"
              />
              
              <AnimatePresence>
                {isFlashActive && (
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 bg-white z-20"
                  />
                )}
              </AnimatePresence>
              
              {cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center bg-gray-950/90 backdrop-blur-md z-10">
                  <div className="w-20 h-20 bg-red-500/20 rounded-full flex items-center justify-center mb-6 border border-red-500/30">
                    <AlertCircle className="w-10 h-10 text-red-500" />
                  </div>
                  <h3 className="text-2xl font-black text-white mb-4 tracking-tight">Camera Access Required</h3>
                  <p className="text-white/60 max-w-md mb-8 leading-relaxed">
                    {cameraError}
                  </p>
                  <button 
                    onClick={() => {
                      setCameraError(null);
                      setIsVideoModeOpen(false);
                      setTimeout(() => setIsVideoModeOpen(true), 100);
                    }}
                    className="px-8 py-4 bg-accent text-accent-foreground rounded-2xl font-black uppercase tracking-widest text-xs hover:opacity-90 transition-all active:scale-95 shadow-2xl shadow-accent/40"
                  >
                    Retry Connection
                  </button>
                </div>
              )}
              
              <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-black/60 pointer-events-none" />
              
              <div className="absolute top-8 left-8 flex items-center gap-4 z-30">
                <div className="w-10 h-10 bg-accent rounded-xl flex items-center justify-center shadow-2xl shadow-accent/40">
                  <Bot className="w-6 h-6 text-accent-foreground" />
                </div>
                <div>
                  <h2 className="text-white text-lg font-black tracking-tight leading-none">Nova <span className="text-accent">Live</span></h2>
                  <div className="flex items-center gap-1.5 mt-1">
                    <div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.8)]" />
                    <span className="text-[9px] text-white/50 uppercase tracking-[0.2em] font-black">Vision Active</span>
                  </div>
                </div>
              </div>

              <div className="absolute top-8 right-8 z-30">
                <button 
                  onClick={() => setIsVideoModeOpen(false)}
                  className="p-3 bg-white/10 hover:bg-white/20 text-white rounded-xl backdrop-blur-xl border border-white/10 transition-all active:scale-95 shadow-xl"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Side Utility Bar */}
              <div className="absolute top-1/2 -translate-y-1/2 right-8 flex flex-col gap-3 z-30">
                <button 
                  onClick={() => setIsVisionVoiceActive(!isVisionVoiceActive)}
                  className={cn(
                    "p-3.5 rounded-xl backdrop-blur-xl border transition-all active:scale-95 shadow-lg",
                    isVisionVoiceActive ? "bg-accent/20 text-accent border-accent/30" : "bg-white/5 hover:bg-white/10 text-white border-white/10"
                  )}
                  title={isVisionVoiceActive ? "Disable Voice Feedback" : "Enable Voice Feedback"}
                >
                  {isVisionVoiceActive ? <Volume2 size={20} /> : <VolumeX size={20} />}
                </button>
                <button 
                  onClick={() => {
                    setIsOCRMode(!isOCRMode);
                    if (!isOCRMode) setExtractedText(null);
                  }}
                  className={cn(
                    "p-3.5 rounded-xl backdrop-blur-xl border transition-all active:scale-95 shadow-lg",
                    isOCRMode ? "bg-purple-500/20 text-purple-500 border-purple-500/30" : "bg-white/5 hover:bg-white/10 text-white border-white/10"
                  )}
                  title={isOCRMode ? "Disable OCR Mode" : "Enable OCR Mode"}
                >
                  <Languages size={20} />
                </button>
                <button 
                  onClick={() => setFacingMode(prev => prev === 'user' ? 'environment' : 'user')}
                  className="p-3.5 bg-white/5 hover:bg-white/10 text-white rounded-xl backdrop-blur-xl border border-white/10 transition-all active:scale-95 shadow-lg"
                  title="Switch Camera"
                >
                  <RotateCw size={20} />
                </button>
                <button 
                  onClick={() => setIsAnnotating(!isAnnotating)}
                  className={cn(
                    "p-3.5 rounded-xl backdrop-blur-xl border transition-all active:scale-95 shadow-lg",
                    isAnnotating ? "bg-blue-500/20 text-blue-500 border-blue-500/30" : "bg-white/5 hover:bg-white/10 text-white border-white/10"
                  )}
                  title={isAnnotating ? "Disable Annotations" : "Enable Annotations"}
                >
                  <Layers size={20} />
                </button>
                <button 
                  onClick={() => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.accept = 'video/*';
                    input.onchange = (e: any) => handleVideoUpload(e);
                    input.click();
                  }}
                  className="p-3.5 bg-white/5 hover:bg-white/10 text-white rounded-xl backdrop-blur-xl border border-white/10 transition-all active:scale-95 shadow-lg"
                  title="Analyze Video File"
                >
                  <Upload size={20} />
                </button>
              </div>

              <div className="absolute bottom-12 left-1/2 -translate-x-1/2 flex flex-col items-center gap-6 w-full px-12 z-30 pointer-events-none">
                <div className="flex items-center gap-4 pointer-events-auto">
                  <div className="flex items-center gap-2 bg-black/40 backdrop-blur-2xl p-2 rounded-[2rem] border border-white/10 shadow-2xl">
                    <button 
                      onClick={isRecordingVideo ? stopRecording : startRecording}
                      className={cn(
                        "p-4 rounded-full transition-all active:scale-95 group",
                        isRecordingVideo ? "bg-red-500 text-white shadow-[0_0_15px_rgba(239,68,68,0.5)]" : "hover:bg-white/10 text-white"
                      )}
                      title={isRecordingVideo ? "Stop Recording" : "Start Recording"}
                    >
                      {isRecordingVideo ? <Square size={20} /> : <Circle size={20} className="fill-red-500 text-red-500" />}
                    </button>

                    <button 
                      onClick={() => setIsLiveVisionActive(!isLiveVisionActive)}
                      className={cn(
                        "p-4 rounded-full transition-all active:scale-95 group",
                        isLiveVisionActive ? "bg-accent/20 text-accent" : "hover:bg-white/10 text-white"
                      )}
                      title={isLiveVisionActive ? "Stop Live Vision" : "Start Live Vision"}
                    >
                      {isLiveVisionActive ? (
                        <MicOff size={20} className="animate-pulse" />
                      ) : (
                        <Mic size={20} />
                      )}
                    </button>
                  </div>

                  <button 
                    onClick={captureAndAnalyze}
                    disabled={isAnalyzing}
                    className="w-20 h-20 bg-accent text-accent-foreground rounded-full flex items-center justify-center shadow-[0_0_40px_rgba(var(--accent-color-rgb),0.5)] relative group disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-90"
                  >
                    {isAnalyzing ? (
                      <div className="w-8 h-8 border-3 border-accent-foreground/30 border-t-accent-foreground rounded-full animate-spin" />
                    ) : (
                      <Sparkles className="w-10 h-10 group-hover:rotate-12 transition-transform" />
                    )}
                    <motion.div 
                      animate={{ scale: [1, 1.2, 1], opacity: [0.2, 0.4, 0.2] }}
                      transition={{ duration: 2, repeat: Infinity }}
                      className="absolute inset-0 bg-accent rounded-full blur-xl -z-10"
                    />
                  </button>

                  <div className="flex items-center gap-2 bg-black/40 backdrop-blur-2xl p-2 rounded-[2rem] border border-white/10 shadow-2xl">
                    {recordedChunks.length > 0 && !isRecordingVideo && (
                      <button 
                        onClick={saveRecording}
                        className="p-4 hover:bg-green-500/20 text-green-500 rounded-full transition-all active:scale-95"
                        title="Save Recording"
                      >
                        <Download size={20} />
                      </button>
                    )}

                    <button 
                      onClick={() => {
                        setAnalysisResult(null);
                        setVisionHistory([]);
                        setDetectedObjects([]);
                      }}
                      className="p-4 hover:bg-white/10 text-white rounded-full transition-all active:scale-95 group"
                      title="Clear History"
                    >
                      <RefreshCw size={20} className="group-hover:rotate-180 transition-transform duration-500" />
                    </button>
                  </div>
                </div>
                <div className="w-full max-w-xl space-y-3 pointer-events-auto">
                  {isAnalyzingVideoFile && (
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-blue-500/20 border border-blue-500/30 p-3 rounded-xl backdrop-blur-xl flex items-center gap-3"
                    >
                      <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                      <span className="text-blue-400 text-[9px] font-black uppercase tracking-widest">Analyzing: {selectedVideoFile?.name}</span>
                    </motion.div>
                  )}

                  {videoAnalysisResult && (
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="bg-green-500/10 border border-green-500/20 p-5 rounded-2xl backdrop-blur-2xl shadow-2xl max-h-[30vh] overflow-y-auto custom-scrollbar"
                    >
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <Video className="text-green-500" size={16} />
                          <span className="text-green-500 text-[9px] font-black uppercase tracking-widest">Video Analysis</span>
                        </div>
                        <button onClick={() => setVideoAnalysisResult(null)} className="text-white/40 hover:text-white transition-colors">
                          <X size={14} />
                        </button>
                      </div>
                      <div className="text-white/80 text-xs leading-relaxed prose prose-invert max-w-none">
                        <Markdown>{videoAnalysisResult}</Markdown>
                      </div>
                    </motion.div>
                  )}

                  {extractedText && (
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="bg-purple-500/10 border border-purple-500/20 p-5 rounded-2xl backdrop-blur-2xl shadow-2xl max-h-[30vh] overflow-y-auto custom-scrollbar"
                    >
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <Languages className="text-purple-500" size={16} />
                          <span className="text-purple-500 text-[9px] font-black uppercase tracking-widest">Extracted Text</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button 
                            onClick={() => {
                              navigator.clipboard.writeText(extractedText);
                            }}
                            className="p-1.5 hover:bg-white/10 rounded-lg text-white/60 hover:text-white transition-all"
                            title="Copy to Clipboard"
                          >
                            <Copy size={14} />
                          </button>
                          <button onClick={() => setExtractedText(null)} className="text-white/40 hover:text-white transition-colors">
                            <X size={14} />
                          </button>
                        </div>
                      </div>
                      <div className="text-white/80 text-xs leading-relaxed whitespace-pre-wrap font-mono">
                        {extractedText}
                      </div>
                    </motion.div>
                  )}

                  <motion.div 
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    key={analysisResult || 'loading'}
                    className="text-white/90 text-xs font-bold text-center bg-black/50 px-6 py-4 rounded-2xl backdrop-blur-2xl border border-white/10 shadow-2xl min-h-[3.5rem] flex items-center justify-center"
                  >
                    {isAnalyzing ? (
                      <div className="flex items-center gap-3">
                        <div className="flex gap-1">
                          <div className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce [animation-delay:-0.3s]" />
                          <div className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce [animation-delay:-0.15s]" />
                          <div className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce" />
                        </div>
                        <span className="uppercase tracking-[0.2em] text-[9px] opacity-60">Scanning Environment</span>
                      </div>
                    ) : analysisResult ? (
                      <div className="flex items-center gap-3">
                        <Eye className="text-accent shrink-0" size={18} />
                        <span className="leading-relaxed">{analysisResult}</span>
                      </div>
                    ) : (
                      <span className="uppercase tracking-[0.2em] text-[9px] opacity-30">Waiting for input</span>
                    )}
                  </motion.div>
                </div>

                {visionHistory.length > 1 && (
                  <div className="flex gap-3 overflow-x-auto pb-4 no-scrollbar justify-center pointer-events-auto">
                    {visionHistory.slice(1).map((hist, idx) => (
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        key={idx}
                        className="flex-shrink-0 max-w-[180px] bg-white/5 backdrop-blur-md p-4 rounded-2xl border border-white/5 text-[10px] text-white/50 font-medium line-clamp-2 hover:bg-white/10 transition-colors cursor-default"
                      >
                        {hist}
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}

        {isSettingsOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="w-full max-w-lg bg-[var(--bg-secondary)]/90 backdrop-blur-2xl rounded-[2.5rem] shadow-2xl overflow-hidden border border-[var(--border-color)] glass"
            >
              <div className="flex items-center justify-between p-8 border-b border-[var(--border-color)]">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-accent/10 rounded-2xl flex items-center justify-center text-accent shadow-inner">
                    <Settings className="w-7 h-7" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-black tracking-tight">Settings</h2>
                    <p className="text-[10px] font-bold text-[var(--text-secondary)] uppercase tracking-[0.2em]">Personalize your experience</p>
                  </div>
                </div>
                <button 
                  onClick={() => setIsSettingsOpen(false)}
                  className="p-3 hover:bg-[var(--bg-primary)] rounded-2xl transition-all active:scale-95"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              
              <div className="p-8 space-y-10 max-h-[70vh] overflow-y-auto custom-scrollbar">
                <section className="space-y-6">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[10px] font-black text-[var(--text-secondary)] uppercase tracking-[0.2em]">AI Persona</h3>
                    <span className="px-2 py-0.5 bg-accent/10 text-accent rounded-md text-[10px] font-black">4 MODES</span>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    {[
                      { id: 'default', name: 'Standard', icon: Bot, desc: 'Balanced & helpful' },
                      { id: 'professional', name: 'Executive', icon: UserCircle, desc: 'Formal & precise' },
                      { id: 'creative', name: 'Creative', icon: Sparkles, desc: 'Playful & imaginative' },
                      { id: 'educational', name: 'Tutor', icon: Bot, desc: 'Patient & explanatory' },
                    ].map((p) => (
                      <button
                        key={p.id}
                        onClick={() => setPersona(p.id)}
                        className={cn(
                          "flex flex-col gap-3 p-5 rounded-3xl border-2 text-left transition-all relative overflow-hidden group",
                          persona === p.id ? "border-accent bg-accent/5 shadow-lg shadow-accent/5" : "border-[var(--border-color)] hover:border-accent/40 bg-[var(--bg-primary)]/50"
                        )}
                      >
                        <div className={cn(
                          "w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-all",
                          persona === p.id ? "bg-accent text-accent-foreground shadow-lg shadow-accent/20" : "bg-[var(--bg-secondary)] text-[var(--text-secondary)] group-hover:bg-accent/10 group-hover:text-accent"
                        )}>
                          <p.icon size={24} />
                        </div>
                        <div className="overflow-hidden">
                          <p className="text-sm font-black truncate text-[var(--text-primary)]">{p.name}</p>
                          <p className="text-[10px] font-bold opacity-50 truncate leading-relaxed">{p.desc}</p>
                        </div>
                        {persona === p.id && (
                          <motion.div 
                            layoutId="active-persona"
                            className="absolute top-3 right-3 w-2.5 h-2.5 bg-accent rounded-full shadow-[0_0_10px_rgba(var(--accent-color-rgb),0.5)]"
                          />
                        )}
                      </button>
                    ))}
                  </div>
                </section>

                <section className="space-y-6">
                  <h3 className="text-[10px] font-black text-[var(--text-secondary)] uppercase tracking-[0.2em]">Appearance</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <button
                      onClick={() => setTheme('light')}
                      className={cn(
                        "flex flex-col items-center gap-3 p-5 rounded-3xl border-2 transition-all group",
                        theme === 'light' ? "border-accent bg-accent/5 shadow-lg" : "border-[var(--border-color)] hover:border-accent/40 bg-[var(--bg-primary)]/50"
                      )}
                    >
                      <div className="w-full aspect-video bg-white rounded-xl border border-gray-200 shadow-inner overflow-hidden relative">
                        <div className="absolute inset-0 bg-gradient-to-br from-white to-gray-50" />
                        <div className="absolute top-2 left-2 w-1/2 h-2 bg-gray-100 rounded-full" />
                        <div className="absolute bottom-2 right-2 w-8 h-8 bg-accent/20 rounded-full" />
                      </div>
                      <span className="text-sm font-bold text-[var(--text-primary)]">Light Mode</span>
                    </button>
                    <button
                      onClick={() => setTheme('dark')}
                      className={cn(
                        "flex flex-col items-center gap-3 p-5 rounded-3xl border-2 transition-all group",
                        theme === 'dark' ? "border-accent bg-accent/5 shadow-lg" : "border-[var(--border-color)] hover:border-accent/40 bg-[var(--bg-primary)]/50"
                      )}
                    >
                      <div className="w-full aspect-video bg-gray-900 rounded-xl border border-gray-800 shadow-inner overflow-hidden relative">
                        <div className="absolute inset-0 bg-gradient-to-br from-gray-900 to-black" />
                        <div className="absolute top-2 left-2 w-1/2 h-2 bg-gray-800 rounded-full" />
                        <div className="absolute bottom-2 right-2 w-8 h-8 bg-accent/20 rounded-full" />
                      </div>
                      <span className="text-sm font-bold text-[var(--text-primary)]">Dark Mode</span>
                    </button>
                  </div>
                </section>

                <section className="space-y-6">
                  <h3 className="text-[10px] font-black text-[var(--text-secondary)] uppercase tracking-[0.2em]">Accent Color</h3>
                  <div className="flex flex-wrap gap-4">
                    {[
                      { name: 'Blue', color: '#3b82f6' },
                      { name: 'Purple', color: '#8b5cf6' },
                      { name: 'Green', color: '#10b981' },
                      { name: 'Orange', color: '#f59e0b' },
                      { name: 'Pink', color: '#ec4899' },
                      { name: 'Red', color: '#ef4444' },
                      { name: 'Slate', color: '#475569' },
                    ].map((c) => (
                      <button
                        key={c.color}
                        onClick={() => setAccentColor(c.color)}
                        className={cn(
                          "w-12 h-12 rounded-2xl border-4 transition-all hover:scale-110 active:scale-95 shadow-md",
                          accentColor === c.color ? "border-white dark:border-gray-800 shadow-xl ring-4 ring-accent/20" : "border-transparent"
                        )}
                        style={{ backgroundColor: c.color }}
                        title={c.name}
                      />
                    ))}
                  </div>
                </section>
              </div>
              
              <div className="p-6 bg-[var(--bg-primary)]/50 border-t border-[var(--border-color)] flex justify-end">
                <button
                  onClick={() => setIsSettingsOpen(false)}
                  className="px-8 py-3 bg-accent text-accent-foreground rounded-2xl font-black text-sm hover:opacity-90 transition-all shadow-xl shadow-accent/20 active:scale-95"
                >
                  Save Changes
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

