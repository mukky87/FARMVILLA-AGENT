
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { UserRole, Message, YieldData } from './types';
import { ROLE_CONFIGS, INITIAL_COMMUNITY_POSTS } from './constants';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer 
} from 'recharts';

// Audio Helpers
function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

function encode(bytes: Uint8Array) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

// Waveform Component
const AudioVisualizer: React.FC<{ active: boolean }> = ({ active }) => {
  return (
    <div className="flex items-center justify-center space-x-1 h-12 w-32">
      {[...Array(8)].map((_, i) => (
        <div
          key={i}
          className={`w-1.5 bg-emerald-400 rounded-full transition-all duration-300 ${
            active ? 'animate-pulse' : 'h-2 opacity-30'
          }`}
          style={{
            height: active ? `${20 + Math.random() * 80}%` : '8px',
            animationDelay: `${i * 0.1}s`,
          }}
        />
      ))}
    </div>
  );
};

const App: React.FC = () => {
  const [role, setRole] = useState<UserRole>(UserRole.GENERAL);
  const [showOnboarding, setShowOnboarding] = useState(true);
  const [isLive, setIsLive] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [isAnalyzingFile, setIsAnalyzingFile] = useState(false);
  const [filePreview, setFilePreview] = useState<{ name: string; type: string; data: string } | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  
  // Audio State for Visualization
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Refs
  const aiRef = useRef<GoogleGenAI | null>(null);
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const audioSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const currentInputTranscriptionRef = useRef('');
  const currentOutputTranscriptionRef = useRef('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Location
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => console.log('Location denied')
      );
    }
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLive]);

  const stopLiveSession = useCallback(() => {
    if (sessionPromiseRef.current) {
      sessionPromiseRef.current.then(session => session.close());
      sessionPromiseRef.current = null;
    }
    if (inputAudioContextRef.current) {
      inputAudioContextRef.current.close();
      inputAudioContextRef.current = null;
    }
    if (outputAudioContextRef.current) {
      outputAudioContextRef.current.close();
      outputAudioContextRef.current = null;
    }
    setIsLive(false);
    setIsSpeaking(false);
  }, []);

  const startLiveSession = useCallback(async () => {
    stopLiveSession();
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    aiRef.current = ai;

    const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
    const outputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    inputAudioContextRef.current = inputCtx;
    outputAudioContextRef.current = outputCtx;
    nextStartTimeRef.current = 0;

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    const sessionPromise = ai.live.connect({
      model: 'gemini-2.5-flash-native-audio-preview-12-2025',
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        systemInstruction: ROLE_CONFIGS[role].instruction + 
          (role === UserRole.INVESTOR ? " If you analyze data, output a JSON block wrapped in ```json with fields 'name', 'yield', and 'profit' for charting." : "") +
          (location ? ` User is located at Lat: ${location.lat}, Lng: ${location.lng}.` : ""),
      },
      callbacks: {
        onopen: () => {
          setIsLive(true);
          const source = inputCtx.createMediaStreamSource(stream);
          const scriptProcessor = inputCtx.createScriptProcessor(4096, 1, 1);
          scriptProcessor.onaudioprocess = (e) => {
            const inputData = e.inputBuffer.getChannelData(0);
            const l = inputData.length;
            const int16 = new Int16Array(l);
            for (let i = 0; i < l; i++) int16[i] = inputData[i] * 32768;
            const pcmBlob = {
              data: encode(new Uint8Array(int16.buffer)),
              mimeType: 'audio/pcm;rate=16000',
            };
            sessionPromise.then(session => session.sendRealtimeInput({ media: pcmBlob }));
          };
          source.connect(scriptProcessor);
          scriptProcessor.connect(inputCtx.destination);
        },
        onmessage: async (message: LiveServerMessage) => {
          if (message.serverContent?.outputTranscription) {
            currentOutputTranscriptionRef.current += message.serverContent.outputTranscription.text;
          } else if (message.serverContent?.inputTranscription) {
            currentInputTranscriptionRef.current += message.serverContent.inputTranscription.text;
          }

          if (message.serverContent?.turnComplete) {
            const userText = currentInputTranscriptionRef.current;
            const aiText = currentOutputTranscriptionRef.current;
            if (userText || aiText) {
              let chartData: YieldData[] | undefined;
              const jsonMatch = aiText.match(/```json\n([\s\S]*?)\n```/);
              if (jsonMatch) {
                try {
                  const parsed = JSON.parse(jsonMatch[1]);
                  chartData = Array.isArray(parsed) ? parsed : [parsed];
                } catch (e) {}
              }
              setMessages(prev => [
                ...prev,
                { id: Date.now() + '-u', role: 'user', content: userText || '(Audio Input)', timestamp: Date.now() },
                { id: Date.now() + '-a', role: 'model', content: aiText.replace(/```json\n([\s\S]*?)\n```/g, ''), timestamp: Date.now(), yieldProfitData: chartData }
              ]);
            }
            currentInputTranscriptionRef.current = '';
            currentOutputTranscriptionRef.current = '';
            setIsSpeaking(false);
          }

          const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
          if (base64Audio && outputAudioContextRef.current) {
            setIsSpeaking(true);
            const ctx = outputAudioContextRef.current;
            nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
            const audioBuffer = await decodeAudioData(decode(base64Audio), ctx, 24000, 1);
            const source = ctx.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(ctx.destination);
            source.addEventListener('ended', () => {
              audioSourcesRef.current.delete(source);
              if (audioSourcesRef.current.size === 0) setIsSpeaking(false);
            });
            source.start(nextStartTimeRef.current);
            nextStartTimeRef.current += audioBuffer.duration;
            audioSourcesRef.current.add(source);
          }

          if (message.serverContent?.interrupted) {
            audioSourcesRef.current.forEach(s => s.stop());
            audioSourcesRef.current.clear();
            nextStartTimeRef.current = 0;
            setIsSpeaking(false);
          }
        },
        onerror: (e) => console.error('Live API Error:', e),
        onclose: () => {
          setIsLive(false);
          setIsSpeaking(false);
        },
      }
    });
    sessionPromiseRef.current = sessionPromise;
  }, [role, location, stopLiveSession]);

  const startCamera = async () => {
    setIsCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch (err) {
      console.error(err);
      setIsCameraOpen(false);
    }
  };

  const stopCamera = () => {
    if (videoRef.current?.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
    }
    setIsCameraOpen(false);
  };

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d')?.drawImage(video, 0, 0);
      const dataUrl = canvas.toDataURL('image/jpeg');
      setFilePreview({ name: `capture-${Date.now()}.jpg`, type: 'image/jpeg', data: dataUrl });
      stopCamera();
    }
  };

  const analyzeFile = async () => {
    if (!filePreview) return;
    setIsAnalyzingFile(true);
    setMessages(prev => [...prev, { id: Date.now() + '-u', role: 'user', content: `Analyzing: ${filePreview.name}`, timestamp: Date.now() }]);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const prompt = `Analyze as a ${ROLE_CONFIGS[role].label}. ${ROLE_CONFIGS[role].instruction}`;
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: [{ parts: [{ inlineData: { data: filePreview.data.split(',')[1], mimeType: filePreview.type } }, { text: prompt }] }]
      });
      setMessages(prev => [...prev, { id: Date.now() + '-a', role: 'model', content: response.text || "Analyzed.", timestamp: Date.now() }]);
      setFilePreview(null);
    } catch (err) {
      console.error(err);
    } finally {
      setIsAnalyzingFile(false);
    }
  };

  return (
    <div className={`flex flex-col h-screen overflow-hidden transition-colors duration-700 ${isLive ? 'bg-stone-950 text-white' : 'bg-stone-50 text-stone-900'}`}>
      
      {/* Onboarding Overlay */}
      {showOnboarding && (
        <div className="fixed inset-0 z-[100] bg-stone-950/90 backdrop-blur-xl flex items-center justify-center p-6">
          <div className="w-full max-w-xl bg-white rounded-[2.5rem] shadow-2xl p-8 md:p-12 animate-in fade-in zoom-in-95 duration-500 text-center">
            <div className="w-20 h-20 bg-emerald-100 rounded-3xl flex items-center justify-center text-4xl mb-8 mx-auto shadow-inner border-2 border-emerald-50">🌾</div>
            <h2 className="text-3xl font-black text-stone-900 mb-4 tracking-tighter">Farmvilla Intelligence</h2>
            <p className="text-stone-500 mb-10 leading-relaxed font-medium">Select your agricultural perspective to personalize your real-time agent.</p>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {(Object.keys(UserRole) as Array<keyof typeof UserRole>).map((key) => {
                const r = UserRole[key];
                return (
                  <button
                    key={r}
                    onClick={() => { setRole(r); setShowOnboarding(false); }}
                    className="flex flex-col items-center justify-center p-5 rounded-3xl border border-stone-100 hover:border-emerald-500 hover:bg-emerald-50 transition-all group"
                  >
                    <span className="text-3xl mb-2 group-hover:scale-110 transition-transform">{ROLE_CONFIGS[r].icon}</span>
                    <span className="text-[10px] font-black uppercase tracking-widest text-stone-900">{ROLE_CONFIGS[r].label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <header className={`px-6 py-5 flex justify-between items-center z-50 transition-colors ${isLive ? 'bg-stone-950/50 backdrop-blur-md' : 'bg-transparent'}`}>
        <div className="flex items-center space-x-3">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-lg shadow-sm ${isLive ? 'bg-emerald-500 text-white' : 'bg-stone-900 text-white'}`}>FV</div>
          <div>
            <h1 className={`text-sm font-black tracking-tight ${isLive ? 'text-white' : 'text-stone-900'}`}>Farmvilla Agent</h1>
            <p className={`text-[9px] font-bold uppercase tracking-widest ${isLive ? 'text-emerald-400' : 'text-stone-400'}`}>
              {isLive ? 'Live Session Active' : `Mode: ${ROLE_CONFIGS[role].label}`}
            </p>
          </div>
        </div>
        <button 
          onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          className={`p-2 rounded-full transition-colors ${isLive ? 'hover:bg-white/10 text-white' : 'hover:bg-stone-200 text-stone-600'}`}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16m-7 6h7" /></svg>
        </button>
      </header>

      {/* Sidebar Overlay */}
      {isSidebarOpen && (
        <div className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm" onClick={() => setIsSidebarOpen(false)}>
          <div className="absolute right-0 top-0 bottom-0 w-72 bg-white p-8 shadow-2xl animate-in slide-in-from-right duration-300" onClick={e => e.stopPropagation()}>
            <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-stone-400 mb-6">Switch Perspective</h3>
            <div className="space-y-2">
              {(Object.keys(UserRole) as Array<keyof typeof UserRole>).map((key) => {
                const r = UserRole[key];
                return (
                  <button
                    key={r}
                    onClick={() => { setRole(r); setIsSidebarOpen(false); }}
                    className={`w-full flex items-center space-x-4 p-4 rounded-2xl transition-all border ${role === r ? 'border-emerald-500 bg-emerald-50 text-emerald-900' : 'border-transparent text-stone-600 hover:bg-stone-50'}`}
                  >
                    <span className="text-2xl">{ROLE_CONFIGS[r].icon}</span>
                    <span className="font-bold text-sm tracking-tight">{ROLE_CONFIGS[r].label}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-12 p-6 bg-stone-50 rounded-3xl border border-stone-100">
              <p className="text-[9px] font-black text-stone-400 uppercase tracking-widest mb-2">Location Context</p>
              <p className="text-xs font-bold text-stone-700">{location ? `${location.lat.toFixed(2)}, ${location.lng.toFixed(2)}` : 'Scanning for fields...'}</p>
            </div>
          </div>
        </div>
      )}

      {/* Main Experience */}
      <main className="flex-1 flex flex-col relative overflow-hidden">
        
        {/* Live Immersive View */}
        <div className={`absolute inset-0 z-10 flex flex-col items-center justify-center transition-all duration-700 ${isLive ? 'opacity-100 scale-100' : 'opacity-0 scale-95 pointer-events-none'}`}>
          <div className="relative group cursor-pointer" onClick={stopLiveSession}>
            <div className={`absolute inset-0 bg-emerald-500 rounded-full blur-3xl opacity-20 transition-all duration-1000 ${isSpeaking ? 'scale-150' : 'scale-100'}`}></div>
            <div className={`w-48 h-48 rounded-full border-2 border-white/20 flex items-center justify-center relative bg-stone-900 shadow-2xl transition-transform ${isSpeaking ? 'scale-105' : 'scale-100'}`}>
              <AudioVisualizer active={isSpeaking || isLive} />
              <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 text-[10px] font-black uppercase tracking-[0.3em] text-emerald-400 animate-pulse">
                {isSpeaking ? 'Agent Speaking' : 'Listening...'}
              </div>
            </div>
          </div>

          <div className="mt-20 w-full max-w-2xl px-6 h-32 overflow-y-auto custom-scrollbar-hidden flex flex-col items-center text-center">
            {messages.length > 0 && (
              <p className="text-lg md:text-xl font-medium text-stone-300 leading-relaxed italic opacity-80 animate-in fade-in slide-in-from-bottom-2">
                "{messages[messages.length - 1].content.slice(0, 150)}{messages[messages.length - 1].content.length > 150 ? '...' : ''}"
              </p>
            )}
          </div>
        </div>

        {/* Standard View / Message Feed */}
        <div className={`flex-1 overflow-y-auto px-6 py-10 space-y-8 transition-opacity duration-700 ${isLive ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
          {messages.length === 0 && !isCameraOpen && (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-sm mx-auto animate-in fade-in zoom-in-95">
              <div className="w-24 h-24 bg-white rounded-[2.5rem] shadow-2xl shadow-emerald-100 flex items-center justify-center text-5xl mb-10 rotate-3 border-2 border-emerald-50">🚜</div>
              <h3 className="text-2xl font-black text-stone-900 mb-3 tracking-tighter">Ready to optimize?</h3>
              <p className="text-stone-500 text-sm font-medium leading-relaxed">Tap the mic to start a live session or use vision tools to analyze reports and crops.</p>
            </div>
          )}

          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[90%] md:max-w-[70%] rounded-3xl p-6 shadow-sm ${m.role === 'user' ? 'bg-white text-stone-800 border border-stone-100' : 'bg-stone-900 text-white'}`}>
                <div className="flex items-center space-x-2 mb-3 opacity-40">
                  <span className="text-[9px] font-black uppercase tracking-[0.2em]">{m.role === 'user' ? 'You' : 'Agent'}</span>
                </div>
                <div className="text-sm font-semibold leading-relaxed tracking-tight">{m.content}</div>
                
                {m.yieldProfitData && (
                  <div className="mt-6 bg-white/5 backdrop-blur-md p-4 rounded-3xl border border-white/10 text-white">
                    <p className="text-[9px] font-black text-emerald-400 uppercase mb-4">Analytics Preview</p>
                    <div className="h-48 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={m.yieldProfitData}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                          <XAxis dataKey="name" fontSize={9} stroke="#666" axisLine={false} tickLine={false} />
                          <Tooltip contentStyle={{ backgroundColor: '#111', border: 'none', borderRadius: '12px', fontSize: '10px' }} />
                          <Bar dataKey="yield" fill="#10b981" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="profit" fill="#fbbf24" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Vision Overlay (Camera) */}
        {isCameraOpen && (
          <div className="fixed inset-0 z-50 bg-black flex flex-col animate-in zoom-in-95 duration-500">
            <video ref={videoRef} autoPlay playsInline className="flex-1 object-cover" />
            <div className="absolute bottom-10 left-0 right-0 flex justify-center space-x-6">
              <button onClick={stopCamera} className="w-16 h-16 rounded-full bg-white/10 backdrop-blur-xl border border-white/20 flex items-center justify-center text-white text-2xl">✕</button>
              <button onClick={capturePhoto} className="w-20 h-20 rounded-full bg-white flex items-center justify-center text-emerald-900 text-3xl shadow-2xl hover:scale-110 active:scale-95 transition-all">📸</button>
            </div>
          </div>
        )}

        {/* File Analysis UI */}
        {filePreview && (
          <div className="absolute bottom-32 left-1/2 -translate-x-1/2 w-[90%] max-w-md bg-white p-4 rounded-3xl shadow-2xl border border-emerald-100 flex items-center space-x-4 animate-in slide-in-from-bottom-4">
            <div className="w-14 h-14 bg-stone-50 rounded-2xl flex items-center justify-center overflow-hidden border border-stone-100">
              {filePreview.type.startsWith('image/') ? <img src={filePreview.data} className="w-full h-full object-cover" /> : <span className="text-2xl">📄</span>}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-black text-stone-900 truncate tracking-tight">{filePreview.name}</p>
              <p className="text-[9px] font-bold text-emerald-600 uppercase mt-0.5 tracking-widest">Ready to analyze</p>
            </div>
            <div className="flex space-x-2">
              <button onClick={() => setFilePreview(null)} className="p-2 text-stone-400 hover:text-red-500">✕</button>
              <button onClick={analyzeFile} className="bg-emerald-600 text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest shadow-md hover:bg-emerald-700">Go</button>
            </div>
          </div>
        )}

      </main>

      {/* Floating Bottom Navigation */}
      <footer className="p-8 flex justify-center items-center relative z-50">
        <div className={`flex items-center space-x-4 p-3 rounded-[2rem] shadow-2xl transition-all duration-500 ${isLive ? 'bg-white/10 backdrop-blur-2xl border border-white/20' : 'bg-white border border-stone-100'}`}>
          <input type="file" ref={fileInputRef} className="hidden" onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              const reader = new FileReader();
              reader.onload = (ev) => setFilePreview({ name: file.name, type: file.type, data: ev.target?.result as string });
              reader.readAsDataURL(file);
            }
          }} accept="image/*,application/pdf,text/plain" />
          
          <button onClick={() => fileInputRef.current?.click()} className={`p-4 rounded-full transition-colors ${isLive ? 'text-white hover:bg-white/10' : 'text-stone-500 hover:bg-stone-100'}`}>📎</button>
          
          <button 
            onClick={isLive ? stopLiveSession : startLiveSession}
            className={`flex items-center space-x-2 px-8 py-4 rounded-full font-black text-xs uppercase tracking-[0.2em] transition-all shadow-xl ${
              isLive ? 'bg-red-500 text-white hover:bg-red-600 shadow-red-200' : 'bg-stone-900 text-white hover:bg-black shadow-stone-200'
            }`}
          >
            <span>{isLive ? 'End Chat' : 'Live Session'}</span>
            {!isLive && <span className="text-lg">🎙️</span>}
          </button>
          
          <button onClick={startCamera} className={`p-4 rounded-full transition-colors ${isLive ? 'text-white hover:bg-white/10' : 'text-stone-500 hover:bg-stone-100'}`}>📸</button>
        </div>
      </footer>

      {/* Hidden Canvas */}
      <canvas ref={canvasRef} className="hidden" />
      
      <style>{`
        .custom-scrollbar-hidden::-webkit-scrollbar { display: none; }
        .custom-scrollbar-hidden { -ms-overflow-style: none; scrollbar-width: none; }
        @keyframes pulse-wave { 0%, 100% { transform: scaleY(1); } 50% { transform: scaleY(1.5); } }
      `}</style>
    </div>
  );
};

export default App;
