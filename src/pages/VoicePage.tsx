import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Loader2,
  Mic,
  MicOff,
  Pause,
  PhoneOff,
  Play,
  Square,
  Volume2,
} from 'lucide-react';
import { SubscriptionGateCard } from '../components/SubscriptionGateCard';
import { useToast } from '../components/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { AppLayout } from '../layouts/AppLayout';
import { apiFetch, getAuthHeader, streamChatCompletion } from '../services/api';
import type { VoiceName } from '../types';

type VoiceTab = 'realtime' | 'turn' | 'tts';

const VOICES: VoiceName[] = ['alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse'];
const BAR_COUNT = 28;

function VoiceWaveform({
  stream,
  active,
  muted,
}: {
  stream: MediaStream | null;
  active: boolean;
  muted: boolean;
}) {
  const [levels, setLevels] = useState<number[]>(() => Array(BAR_COUNT).fill(0.14));

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (!active || muted || !stream || prefersReduced) {
      setLevels(Array(BAR_COUNT).fill(muted ? 0.08 : active ? 0.24 : 0.14));
      return;
    }

    let rafId = 0;
    let audioCtx: AudioContext | null = null;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtx = new Ctx();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.78;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        const next: number[] = [];
        for (let i = 0; i < BAR_COUNT; i++) {
          const bin = Math.min(data.length - 1, Math.floor((i / BAR_COUNT) * data.length));
          const raw = data[bin] / 255;
          const centerWeight = 1 - Math.abs(i - (BAR_COUNT - 1) / 2) / ((BAR_COUNT - 1) / 2);
          next.push(Math.max(0.12, Math.min(1, raw * (0.65 + 0.55 * centerWeight))));
        }
        setLevels(next);
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    } catch {
      setLevels(Array(BAR_COUNT).fill(0.24));
    }

    return () => {
      cancelAnimationFrame(rafId);
      if (audioCtx && audioCtx.state !== 'closed') {
        void audioCtx.close().catch(() => {});
      }
    };
  }, [stream, active, muted]);

  return (
    <div
      className="h-24 w-full max-w-md mx-auto flex items-center justify-center gap-1.5 px-4"
      aria-label={muted ? 'Microphone muted' : active ? 'Live voice waveform' : 'Voice visualizer idle'}
    >
      {levels.map((level, idx) => (
        <span
          key={idx}
          className={`w-1.5 rounded-full transition-[height,opacity] duration-75 ${
            muted
              ? 'bg-slate-400/50 dark:bg-slate-600/60'
              : active
                ? 'bg-gradient-to-t from-[#2563EB] via-[#22D3EE] to-[#8B5CF6]'
                : 'bg-slate-300 dark:bg-slate-700'
          }`}
          style={{
            height: `${Math.round(level * 84)}px`,
            opacity: muted ? 0.55 : active ? 0.92 : 0.65,
          }}
        />
      ))}
    </div>
  );
}

export function VoicePage() {
  const { profile, subscription, refreshUsage } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<VoiceTab>('realtime');
  const [voice, setVoice] = useState<VoiceName>(profile?.voicePreference || 'alloy');

  // Realtime WebRTC state
  const [rtActive, setRtActive] = useState(false);
  const [rtConnecting, setRtConnecting] = useState(false);
  const [rtMuted, setRtMuted] = useState(false);
  const [rtStream, setRtStream] = useState<MediaStream | null>(null);
  const [rtStatus, setRtStatus] = useState('Ready to connect');
  const [rtLog, setRtLog] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const rtStreamRef = useRef<MediaStream | null>(null);
  const rtAudioElRef = useRef<HTMLAudioElement | null>(null);

  // Turn-based STT -> AI -> TTS state
  const [recording, setRecording] = useState(false);
  const [turnStream, setTurnStream] = useState<MediaStream | null>(null);
  const [processingTurn, setProcessingTurn] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [assistantReply, setAssistantReply] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // Shared audio playback state
  const [playing, setPlaying] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const playerRef = useRef<HTMLAudioElement | null>(null);

  // Standalone TTS state
  const [ttsInput, setTtsInput] = useState(
    'Hello, I am CARL GPT. Select a voice below to preview natural speech synthesis.',
  );
  const [ttsLoading, setTtsLoading] = useState(false);

  useEffect(() => {
    return () => {
      stopRealtimeSession();
      if (playerRef.current) playerRef.current.pause();
    };
  }, []);

  const stopRealtimeSession = () => {
    try {
      dcRef.current?.close();
      pcRef.current?.close();
      rtStreamRef.current?.getTracks().forEach((t) => t.stop());
    } catch {
      // ignore teardown errors
    }
    dcRef.current = null;
    pcRef.current = null;
    rtStreamRef.current = null;
    setRtStream(null);
    setRtMuted(false);
    setRtActive(false);
    setRtConnecting(false);
    setRtStatus('Session ended');
  };

  const toggleMute = () => {
    const stream = rtStreamRef.current;
    if (!stream) return;
    const nextMuted = !rtMuted;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setRtMuted(nextMuted);
    setRtStatus(nextMuted ? 'Microphone muted' : 'Live · Listening');
  };

  const startRealtimeSession = async () => {
    setRtConnecting(true);
    setRtStatus('Requesting secure session token…');
    try {
      const session = await apiFetch<{
        clientSecret: string;
        model: string;
      }>('/api/voice/session', {
        method: 'POST',
        body: JSON.stringify({ voice }),
      });

      if (!session.clientSecret) {
        throw new Error('Server did not return an ephemeral WebRTC client secret.');
      }

      const pc = new RTCPeerConnection();
      pcRef.current = pc;

      const remoteAudio = document.createElement('audio');
      remoteAudio.autoplay = true;
      rtAudioElRef.current = remoteAudio;
      pc.ontrack = (e) => {
        remoteAudio.srcObject = e.streams[0];
      };

      const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      rtStreamRef.current = micStream;
      setRtStream(micStream);
      micStream.getTracks().forEach((track) => pc.addTrack(track, micStream));

      const dc = pc.createDataChannel('oai-events');
      dcRef.current = dc;
      dc.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            type?: string;
            transcript?: string;
          };
          if (msg.type === 'response.audio_transcript.done' && msg.transcript) {
            setRtLog((prev) => [...prev.slice(-30), { role: 'assistant', text: msg.transcript! }]);
          }
          if (msg.type === 'conversation.item.input_audio_transcription.completed' && msg.transcript) {
            setRtLog((prev) => [...prev.slice(-30), { role: 'user', text: msg.transcript! }]);
          }
        } catch {
          // ignore non-JSON events
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const sdpRes = await fetch(
        `https://api.openai.com/v1/realtime?model=${encodeURIComponent(session.model)}`,
        {
          method: 'POST',
          body: offer.sdp,
          headers: {
            Authorization: `Bearer ${session.clientSecret}`,
            'Content-Type': 'application/sdp',
          },
        },
      );

      if (!sdpRes.ok) {
        throw new Error('Failed to negotiate real-time WebRTC audio with OpenAI.');
      }

      const answerSdp = await sdpRes.text();
      await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
      setRtActive(true);
      setRtMuted(false);
      setRtStatus('Live · Listening');
      await refreshUsage();
    } catch (err) {
      stopRealtimeSession();
      const msg = err instanceof Error ? err.message : 'Unable to start real-time voice session.';
      setRtStatus(msg);
      showToast(msg, 'error');
    } finally {
      setRtConnecting(false);
    }
  };

  const interruptRealtime = () => {
    if (dcRef.current && dcRef.current.readyState === 'open') {
      dcRef.current.send(JSON.stringify({ type: 'response.cancel' }));
      setRtStatus(rtMuted ? 'Interrupted · Microphone muted' : 'Interrupted · Listening');
    }
  };

  const synthesizeAndPlay = async (text: string) => {
    if (!text.trim()) return;
    setTtsLoading(true);
    try {
      const authHeaders = await getAuthHeader();
      const res = await fetch('/api/audio/speech', {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.slice(0, 4000), voice }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Text-to-speech failed.');
      }
      const blob = await res.blob();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      const nextUrl = URL.createObjectURL(blob);
      setAudioUrl(nextUrl);

      if (playerRef.current) playerRef.current.pause();
      const audio = new Audio(nextUrl);
      playerRef.current = audio;
      audio.onplay = () => setPlaying(true);
      audio.onpause = () => setPlaying(false);
      audio.onended = () => setPlaying(false);
      await audio.play();
      await refreshUsage();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Speech synthesis failed.', 'error');
    } finally {
      setTtsLoading(false);
    }
  };

  const togglePlayPause = () => {
    const p = playerRef.current;
    if (!p) return;
    if (p.paused) void p.play();
    else p.pause();
  };

  const stopPlayback = () => {
    const p = playerRef.current;
    if (!p) return;
    p.pause();
    p.currentTime = 0;
    setPlaying(false);
  };

  const toggleTurnRecord = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setTurnStream(stream);
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setTurnStream(null);
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setProcessingTurn(true);
        try {
          const fd = new FormData();
          fd.append('audio', blob, 'speech.webm');
          const stt = await apiFetch<{ text: string }>('/api/audio/transcribe', {
            method: 'POST',
            body: fd,
          });
          setTranscript(stt.text);
          let reply = '';
          setAssistantReply('');
          await streamChatCompletion({
            messages: [{ role: 'user', content: stt.text }],
            onDelta: (chunk) => {
              reply += chunk;
              setAssistantReply(reply);
            },
          });
          if (reply.trim()) {
            await synthesizeAndPlay(reply);
          }
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Voice turn failed.', 'error');
        } finally {
          setProcessingTurn(false);
        }
      };
      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
    } catch {
      showToast('Microphone permission is required.', 'error');
    }
  };

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      showToast('Could not copy text.', 'error');
    }
  };

  return (
    <AppLayout pageTitle="Voice">
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white font-display">
              Voice Conversations
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Speak naturally in real time, record voice turns, or synthesize lifelike audio.
            </p>
          </div>

          {!subscription?.active ? (
            <SubscriptionGateCard featureName="Voice AI" />
          ) : (
            <>
              <div className="glass-surface rounded-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/90 overflow-x-auto">
                  {([
                    { id: 'realtime', label: 'Real-Time Voice' },
                    { id: 'turn', label: 'Record & Reply' },
                    { id: 'tts', label: 'Text to Speech' },
                  ] as Array<{ id: VoiceTab; label: string }>).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTab(t.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        tab === t.id
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-xs text-slate-500 dark:text-slate-400">Voice</label>
                  <select
                    value={voice}
                    onChange={(e) => setVoice(e.target.value as VoiceName)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 px-2.5 py-1.5 text-xs font-medium capitalize text-slate-900 dark:text-white"
                  >
                    {VOICES.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {tab === 'realtime' && (
                <div className="glass-surface-strong rounded-2xl p-6 sm:p-10 text-center space-y-6">
                  <VoiceWaveform stream={rtStream} active={rtActive} muted={rtMuted} />

                  <div className="space-y-1.5">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white font-display">
                      {rtActive
                        ? rtMuted
                          ? 'Microphone muted'
                          : 'Listening to you'
                        : 'Real-time voice session'}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{rtStatus}</p>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3">
                    {!rtActive ? (
                      <button
                        type="button"
                        disabled={rtConnecting}
                        onClick={() => void startRealtimeSession()}
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-50 transition-colors"
                      >
                        {rtConnecting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Mic className="w-4 h-4" />
                        )}
                        {rtConnecting ? 'Connecting…' : 'Start Conversation'}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={toggleMute}
                          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border text-sm font-medium transition-colors ${
                            rtMuted
                              ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                              : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {rtMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                          {rtMuted ? 'Unmute Mic' : 'Mute Mic'}
                        </button>
                        <button
                          type="button"
                          onClick={interruptRealtime}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Square className="w-4 h-4" />
                          Interrupt
                        </button>
                        <button
                          type="button"
                          onClick={stopRealtimeSession}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold"
                        >
                          <PhoneOff className="w-4 h-4" />
                          End Session
                        </button>
                      </>
                    )}
                  </div>

                  {rtLog.length > 0 && (
                    <div className="mt-6 text-left space-y-3 border-t border-slate-200 dark:border-slate-800 pt-5 max-h-72 overflow-y-auto">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Live Transcription
                      </p>
                      {rtLog.map((entry, idx) => (
                        <div
                          key={idx}
                          className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                            entry.role === 'user'
                              ? 'bg-slate-100/90 dark:bg-slate-800/70 text-slate-900 dark:text-white'
                              : 'bg-[#2563EB]/5 dark:bg-[#22D3EE]/5 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <span className="font-semibold text-slate-900 dark:text-white mr-2">
                            {entry.role === 'user' ? 'You' : 'CARL GPT'}:
                          </span>
                          <span>{entry.text}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === 'turn' && (
                <div className="glass-surface-strong rounded-2xl p-6 sm:p-8 space-y-6">
                  <VoiceWaveform stream={turnStream} active={recording} muted={false} />

                  <div className="flex flex-col items-center text-center space-y-4">
                    <button
                      type="button"
                      disabled={processingTurn}
                      onClick={() => void toggleTurnRecord()}
                      aria-label={recording ? 'Stop recording' : 'Start recording'}
                      className={`w-20 h-20 rounded-full flex items-center justify-center transition-colors shadow-lg ${
                        recording
                          ? 'bg-rose-500 hover:bg-rose-600 text-white'
                          : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                      } disabled:opacity-50`}
                    >
                      {processingTurn ? (
                        <Loader2 className="w-7 h-7 animate-spin" />
                      ) : recording ? (
                        <Square className="w-6 h-6" />
                      ) : (
                        <Mic className="w-7 h-7" />
                      )}
                    </button>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      {processingTurn
                        ? 'Transcribing and generating spoken reply…'
                        : recording
                          ? 'Microphone active · tap to stop and send.'
                          : 'Tap the microphone to record a question.'}
                    </p>
                  </div>

                  {(transcript || assistantReply) && (
                    <div className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-5">
                      {transcript && (
                        <div className="rounded-xl bg-slate-100/80 dark:bg-slate-800/60 p-4 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                              You said
                            </span>
                            <button
                              type="button"
                              onClick={() => void copyText('stt', transcript)}
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                              aria-label="Copy transcript"
                            >
                              {copiedId === 'stt' ? (
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                          <p className="text-sm text-slate-900 dark:text-white">{transcript}</p>
                        </div>
                      )}
                      {assistantReply && (
                        <div className="rounded-xl bg-[#2563EB]/5 dark:bg-[#22D3EE]/5 p-4 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                              CARL GPT replied
                            </span>
                            <button
                              type="button"
                              onClick={() => void copyText('reply', assistantReply)}
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                              aria-label="Copy reply"
                            >
                              {copiedId === 'reply' ? (
                                <Check className="w-3.5 h-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                            {assistantReply}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {tab === 'tts' && (
                <div className="glass-surface-strong rounded-2xl p-6 space-y-4">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Text to speak aloud
                  </label>
                  <textarea
                    rows={5}
                    value={ttsInput}
                    onChange={(e) => setTtsInput(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 p-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={ttsLoading || !ttsInput.trim()}
                      onClick={() => void synthesizeAndPlay(ttsInput)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-50"
                    >
                      {ttsLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                      Speak with {voice}
                    </button>

                    {audioUrl && (
                      <>
                        <button
                          type="button"
                          onClick={togglePlayPause}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
                        >
                          {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                          {playing ? 'Pause' : 'Play'}
                        </button>
                        <button
                          type="button"
                          onClick={stopPlayback}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
                        >
                          <Square className="w-4 h-4" />
                          Stop
                        </button>
                        <a
                          href={audioUrl}
                          download={`carl-gpt-${voice}.mp3`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
                        >
                          <Download className="w-4 h-4" />
                          MP3
                        </a>
                      </>
                    )}
                  </div>
                </div>
              )}

              {audioUrl && tab !== 'tts' && (
                <div className="glass-surface rounded-xl px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    Spoken reply ready ({voice})
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={togglePlayPause}
                      className="p-2 rounded-lg bg-[#2563EB]/10 text-[#2563EB] dark:text-[#22D3EE]"
                      aria-label={playing ? 'Pause audio' : 'Play audio'}
                    >
                      {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={stopPlayback}
                      className="p-2 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                      aria-label="Stop audio"
                    >
                      <Square className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
