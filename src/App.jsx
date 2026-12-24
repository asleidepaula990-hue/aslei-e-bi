import React, { useEffect, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { Heart, MessageCircle, Phone, Video, LogOut, Send, Paperclip, Mic, PhoneOff } from 'lucide-react';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = url && key ? createClient(url, key) : null;

export default function App() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState('login');
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [status, setStatus] = useState('');
  const [calling, setCalling] = useState(false);
  const [callType, setCallType] = useState('audio');
  const [incoming, setIncoming] = useState(null);
  const [muted, setMuted] = useState(false);
  const bottom = useRef(null);
  const pc = useRef(null);
  const localStream = useRef(null);
  const remoteAudio = useRef(null);
  const channel = useRef(null);
  const myId = session?.user?.id;

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) return;
    loadMessages();
    const msgSub = supabase.channel('couple-messages')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, payload => {
        setMessages(old => old.some(m => m.id === payload.new.id) ? old : [...old, payload.new]);
      }).subscribe();
    const callSub = supabase.channel('couple-calls')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'call_signals' }, payload => handleSignal(payload.new))
      .subscribe();
    channel.current = callSub;
    return () => { supabase.removeChannel(msgSub); supabase.removeChannel(callSub); };
  }, [session]);

  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  async function loadMessages() {
    const { data, error } = await supabase.from('messages').select('*').order('created_at');
    if (error) setStatus(error.message); else setMessages(data || []);
  }

  async function authenticate(e) {
    e.preventDefault(); setStatus('');
    const action = mode === 'login' ? supabase.auth.signInWithPassword : supabase.auth.signUp;
    const { error } = await action({ email, password });
    setStatus(error ? error.message : (mode === 'signup' ? 'Confira seu e-mail para confirmar a conta, se solicitado.' : ''));
  }

  async function sendMessage(e) {
    e.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    const { error } = await supabase.from('messages').insert({ sender_id: myId, body });
    if (error) { setDraft(body); setStatus(error.message); }
  }

  async function createPeer() {
    const peer = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    pc.current = peer;
    peer.ontrack = e => { if (remoteAudio.current) remoteAudio.current.srcObject = e.streams[0]; };
    peer.onicecandidate = async e => {
      if (e.candidate) await sendSignal({ kind: 'candidate', payload: e.candidate });
    };
    peer.onconnectionstatechange = () => {
      if (['failed', 'disconnected', 'closed'].includes(peer.connectionState)) endCall(false);
    };
    return peer;
  }

  async function sendSignal(signal) {
    const { error } = await supabase.from('call_signals').insert({ sender_id: myId, kind: signal.kind, payload: signal.payload || {} });
    if (error) setStatus('Sinalização da chamada: ' + error.message);
  }

  async function startCall(type) {
    try {
      setCallType(type); setCalling(true); setStatus('');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: type === 'video' });
      localStream.current = stream;
      const peer = await createPeer();
      stream.getTracks().forEach(track => peer.addTrack(track, stream));
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      await sendSignal({ kind: 'offer', payload: { type, sdp: offer } });
    } catch (e) { setStatus('Não foi possível iniciar a chamada: ' + e.message); setCalling(false); }
  }

  async function handleSignal(signal) {
    if (!signal || signal.sender_id === myId) return;
    try {
      if (signal.kind === 'offer') {
        setIncoming(signal);
        return;
      }
      if (signal.kind === 'answer' && pc.current) await pc.current.setRemoteDescription(signal.payload.sdp);
      if (signal.kind === 'candidate' && pc.current && signal.payload) await pc.current.addIceCandidate(signal.payload);
      if (signal.kind === 'hangup') endCall(false);
    } catch (e) { setStatus('Erro na chamada: ' + e.message); }
  }

  async function answerCall() {
    try {
      const type = incoming.payload.type || 'audio';
      setCallType(type); setCalling(true);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: type === 'video' });
      localStream.current = stream;
      const peer = await createPeer();
      stream.getTracks().forEach(track => peer.addTrack(track, stream));
      await peer.setRemoteDescription(incoming.payload.sdp);
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      await sendSignal({ kind: 'answer', payload: { sdp: answer } });
      setIncoming(null);
    } catch (e) { setStatus('Não foi possível atender: ' + e.message); }
  }

  function endCall(notify = true) {
    if (notify && myId) sendSignal({ kind: 'hangup', payload: {} });
    localStream.current?.getTracks().forEach(t => t.stop());
    pc.current?.close(); pc.current = null; localStream.current = null;
    setCalling(false); setIncoming(null); setMuted(false);
  }

  function toggleMute() {
    const next = !muted; setMuted(next);
    localStream.current?.getAudioTracks().forEach(t => t.enabled = !next);
  }

  if (!supabase) return <SetupScreen />;
  if (!session) return <main className="auth-wrap"><form className="auth-card" onSubmit={authenticate}>
    <div className="brand-mark"><Heart fill="currentColor"/></div><h1>Nós Dois</h1><p>Nosso cantinho particular ❤️</p>
    <label>E-mail<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required /></label>
    <label>Senha<input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength="6" required /></label>
    <button className="primary">{mode === 'login' ? 'Entrar' : 'Criar conta'}</button>
    <button type="button" className="link" onClick={()=>setMode(mode === 'login' ? 'signup' : 'login')}>{mode === 'login' ? 'Criar uma conta' : 'Já tenho uma conta'}</button>
    {status && <p className="status">{status}</p>}
  </form></main>;

  return <div className="app-shell">
    <aside className="sidebar">
      <header className="side-head"><div className="brand-mark small"><Heart fill="currentColor"/></div><div><b>Nós Dois</b><small>nosso cantinho ❤️</small></div><button className="icon-btn" title="Sair" onClick={()=>supabase.auth.signOut()}><LogOut size={18}/></button></header>
      <div className="search-label">CONVERSAS</div>
      <div className="person active"><div className="avatar">❤️</div><div><b>Meu amor</b><small>Conversa privada</small></div><span className="online-dot"/></div>
      <div className="privacy-note">🔒 Espaço privado para duas pessoas.</div>
      <div className="side-bottom">Feito com ❤️ para vocês</div>
    </aside>
    <main className="chat">
      <header className="chat-head"><div className="avatar">❤️</div><div className="person-info"><b>Meu amor</b><small>Nosso espaço particular</small></div>
        <button className="call-btn" onClick={()=>startCall('audio')} title="Ligar por áudio"><Phone size={19}/></button>
        <button className="call-btn" onClick={()=>startCall('video')} title="Ligar por vídeo"><Video size={20}/></button>
      </header>
      <section className="messages">
        <div className="day-pill">Hoje</div>
        {messages.map(m=><div key={m.id} className={'bubble '+(m.sender_id===myId?'mine':'theirs')}><span>{m.body}</span><time>{new Date(m.created_at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</time></div>)}
        <div ref={bottom}/>
      </section>
      {incoming && <div className="incoming"><div><b>Chamada recebida</b><small>{incoming.payload.type === 'video' ? 'Vídeo' : 'Áudio'}</small></div><button className="primary" onClick={answerCall}>Atender</button><button className="danger" onClick={()=>{sendSignal({kind:'hangup'});setIncoming(null)}}>Recusar</button></div>}
      {calling && <div className="call-panel"><div><b>{callType==='video'?'Videochamada':'Chamada de áudio'}</b><small>Conectando…</small></div><button onClick={toggleMute} className="call-btn"><Mic size={18}/>{muted?'Ativar':'Mudo'}</button><button className="hangup" onClick={()=>endCall()}><PhoneOff size={18}/></button><audio ref={remoteAudio} autoPlay playsInline/></div>}
      <form className="composer" onSubmit={sendMessage}><button type="button" className="icon-btn" title="Anexos (em breve)"><Paperclip size={20}/></button><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Digite uma mensagem..." /><button className="send-btn" aria-label="Enviar"><Send size={19}/></button></form>
      {status && <div className="toast">{status}</div>}
    </main>
  </div>;
}

function SetupScreen() {
  return <main className="auth-wrap"><div className="auth-card"><div className="brand-mark"><Heart fill="currentColor"/></div><h1>Nós Dois</h1><p>Quase lá! Configure a conexão com o Supabase.</p><ol className="setup-list"><li>Crie um projeto no Supabase.</li><li>Copie a URL e a chave pública (anon/publishable).</li><li>Crie o arquivo <code>.env</code> usando <code>.env.example</code>.</li><li>Execute o arquivo <code>supabase/schema.sql</code> no SQL Editor.</li></ol><p className="status">As chaves ainda não foram configuradas.</p></div></main>;
}
