import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  FolderKanban,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  Share2,
  Wrench,
  X,
} from 'lucide-react';
import { ChatComposer } from '../components/ChatComposer';
import { GuestAuthModal } from '../components/GuestAuthModal';
import { MessageList } from '../components/MessageParts';
import { ModelSelector } from '../components/ModelSelector';
import { useToast } from '../components/ToastContext';
import { WelcomeScreen } from '../components/WelcomeScreen';
import { useAuth } from '../contexts/AuthContext';
import { useRouter } from '../contexts/RouterContext';
import {
  createConversation,
  deleteConversation,
  listAssistants,
  listConversations,
  listMemories,
  listMessages,
  listProjects,
  saveMessage,
  updateConversation,
  updateMessage,
} from '../firebase/firestoreService';
import { AppLayout } from '../layouts/AppLayout';
import {
  ApiError,
  apiFetch,
  ecosystemApi,
  fetchGuestSession,
  getAuthHeader,
  streamChatCompletion,
  streamGuestChatCompletion,
} from '../services/api';
import type {
  AttachmentItem,
  ChatConversation,
  ChatMessage,
  ChatToolMode,
  CustomAssistant,
  MemoryItem,
  ProjectItem,
  WebSource,
} from '../types';

export function ChatPage() {
  const {
    firebaseUser,
    authReady,
    profile,
    subscription,
    dailyUsage,
    setDailyUsage,
    configStatus,
    refreshUsage,
    migratedConversationId,
    clearMigratedConversationId,
  } = useAuth();
  const { navigate, search } = useRouter();
  const { showToast } = useToast();

  const isGuest = !firebaseUser;

  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingConv, setLoadingConv] = useState(false);

  // Guest mode state (authoritative source is server HttpOnly cookie session)
  const [guestLoading, setGuestLoading] = useState(false);
  const [guestRemaining, setGuestRemaining] = useState<number>(configStatus?.guestMaxPrompts ?? 5);
  const [guestMax, setGuestMax] = useState<number>(configStatus?.guestMaxPrompts ?? 5);
  const [guestStatus, setGuestStatus] = useState<'active' | 'exhausted' | 'migrated' | 'expired'>('active');
  const [guestIpLimited, setGuestIpLimited] = useState(false);
  const [guestMessages, setGuestMessages] = useState<ChatMessage[]>([]);
  const [lastFailedGuestPrompt, setLastFailedGuestPrompt] = useState<string | null>(null);

  // Guest auth modal state
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'register' | 'login'>('register');
  const [authModalTitle, setAuthModalTitle] = useState<string | undefined>(undefined);
  const [authModalBody, setAuthModalBody] = useState<string | undefined>(undefined);

  const models = configStatus?.models || [];
  const [selectedModel, setSelectedModel] = useState<string>('gpt-4.1-mini');
  const [toolMode, setToolMode] = useState<ChatToolMode>('chat');
  const [jsonMode, setJsonMode] = useState(false);
  const [excludeFromMemory, setExcludeFromMemory] = useState(false);
  const [assistants, setAssistants] = useState<CustomAssistant[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [activeAssistantId, setActiveAssistantId] = useState<string | null>(null);
  const [showDetailsPanel, setShowDetailsPanel] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [shareLinkUrl, setShareLinkUrl] = useState<string | null>(null);
  const [creatingShare, setCreatingShare] = useState(false);

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);

  const [isStreaming, setIsStreaming] = useState(false);
  const [toolNotice, setToolNotice] = useState<string | null>(null);
  const [lastError, setLastError] = useState<{ code: string; message: string } | null>(null);

  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);

  const openAuthModal = useCallback(
    (mode: 'register' | 'login', featureLabel?: string) => {
      setAuthModalMode(mode);
      if (featureLabel) {
        setAuthModalTitle(`Sign in to use ${featureLabel}`);
        setAuthModalBody(
          'Create your free CARL GPT account to save your chats and unlock additional features.',
        );
      } else {
        setAuthModalTitle(undefined);
        setAuthModalBody(undefined);
      }
      setAuthModalOpen(true);
    },
    [],
  );

  useEffect(() => {
    if (models.length > 0 && !models.some((m) => m.id === selectedModel)) {
      const def = models.find((m) => m.tier === 'standard') || models[0];
      setSelectedModel(def.id);
    }
  }, [models, selectedModel]);

  const loadConversationList = useCallback(async () => {
    if (!firebaseUser) return;
    try {
      const [list, projList, asstList, memList] = await Promise.all([
        listConversations(firebaseUser.uid, 60),
        listProjects(firebaseUser.uid, 40),
        listAssistants(firebaseUser.uid).catch(() => [] as CustomAssistant[]),
        listMemories(firebaseUser.uid).catch(() => [] as MemoryItem[]),
      ]);
      setConversations(list);
      setProjects(projList);
      setAssistants(asstList);
      setMemories(memList);
      const params = new URLSearchParams(search);
      const urlId = params.get('id');
      if (urlId && list.some((c) => c.conversationId === urlId)) {
        setActiveConvId(urlId);
      }
      const modeParam = params.get('mode');
      if (modeParam === 'web' || modeParam === 'coding' || modeParam === 'analysis') {
        setToolMode(modeParam);
      }
      const asstParam = params.get('assistantId');
      if (asstParam) {
        setActiveAssistantId(asstParam);
      }
    } catch {
      // handled gracefully
    }
  }, [firebaseUser, search]);

  // Load guest session from server cookie when unauthenticated
  useEffect(() => {
    if (!authReady || firebaseUser) return;
    let cancelled = false;
    setGuestLoading(true);
    fetchGuestSession()
      .then((state) => {
        if (cancelled) return;
        setGuestRemaining(state.remaining);
        setGuestMax(state.maxPrompts);
        setGuestStatus(state.status);
        setGuestIpLimited(Boolean(state.ipLimited));
        setGuestMessages(
          (state.messages || []).map((m) => ({
            messageId: m.messageId,
            conversationId: state.sessionId,
            userId: 'guest',
            role: m.role,
            content: m.content,
            model: m.model,
            status: 'complete',
            createdAt: m.createdAt,
          })),
        );
      })
      .catch(() => {
        // leave default guest state
      })
      .finally(() => {
        if (!cancelled) setGuestLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser]);

  // Open newly migrated guest conversation automatically after login/registration
  useEffect(() => {
    if (!firebaseUser || !migratedConversationId) return;
    const convId = migratedConversationId;
    clearMigratedConversationId();
    setGuestMessages([]);
    setActiveConvId(convId);
    void loadConversationList();
    navigate(`/?id=${convId}`, { replace: true });
    showToast('Your guest conversation has been saved to your account.', 'success');
  }, [
    firebaseUser,
    migratedConversationId,
    clearMigratedConversationId,
    loadConversationList,
    navigate,
    showToast,
  ]);

  useEffect(() => {
    void loadConversationList();
  }, [loadConversationList]);

  useEffect(() => {
    if (!firebaseUser || !activeConvId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    setLoadingConv(true);
    listMessages(firebaseUser.uid, activeConvId, 100)
      .then((msgs) => {
        if (!cancelled) {
          setMessages(msgs);
          setLastError(null);
          stickToBottomRef.current = true;
        }
      })
      .catch(() => {
        if (!cancelled) showToast('Failed to load conversation messages.', 'error');
      })
      .finally(() => {
        if (!cancelled) setLoadingConv(false);
      });
    return () => {
      cancelled = true;
    };
  }, [firebaseUser, activeConvId, showToast]);

  const activeMessages = isGuest ? guestMessages : messages;

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (el && stickToBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [activeMessages, isStreaming]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };

  const handleNewChat = () => {
    if (abortRef.current) abortRef.current.abort();
    setLastError(null);
    setToolNotice(null);
    setAttachments([]);
    if (isGuest) {
      // Guest prompt allowance is strictly enforced server-side and never reset by New Chat.
      if (guestRemaining <= 0 || guestStatus === 'exhausted' || guestIpLimited) {
        openAuthModal('register');
        return;
      }
      setGuestMessages([]);
      setLastFailedGuestPrompt(null);
      return;
    }
    setActiveConvId(null);
    setMessages([]);
    navigate('/', { replace: true });
  };

  const handleUploadFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setUploadingFile(true);
    try {
      for (const file of files.slice(0, 4)) {
        const formData = new FormData();
        formData.append('file', file);
        const uploaded = await apiFetch<{
          uploadId: string;
          fileName: string;
          mimeType: string;
          sizeBytes: number;
          downloadUrl: string;
          extractedText?: string;
          extractedTextPreview?: string;
          imageDataUrl?: string;
        }>('/api/files/upload', {
          method: 'POST',
          body: formData,
        });
        setAttachments((prev) => [
          ...prev,
          {
            id: uploaded.uploadId,
            name: uploaded.fileName,
            mimeType: uploaded.mimeType,
            sizeBytes: uploaded.sizeBytes,
            downloadUrl: uploaded.downloadUrl,
            extractedText: uploaded.extractedText,
            extractedTextPreview: uploaded.extractedTextPreview,
            imageDataUrl: uploaded.imageDataUrl,
          },
        ]);
      }
      showToast('Attached file ready for your prompt.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'File upload failed.', 'error');
    } finally {
      setUploadingFile(false);
    }
  };

  const sendGuestMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isStreaming) return;
    if (guestRemaining <= 0 || guestStatus === 'exhausted' || guestIpLimited) {
      openAuthModal('register');
      return;
    }

    setLastError(null);
    setLastFailedGuestPrompt(null);
    stickToBottomRef.current = true;

    const tempUserId = `guest_u_${Date.now()}`;
    const tempAssistantId = `guest_a_${Date.now()}`;
    const userMsg: ChatMessage = {
      messageId: tempUserId,
      conversationId: 'guest',
      userId: 'guest',
      role: 'user',
      content: trimmed,
      status: 'complete',
    };
    const placeholderAssistant: ChatMessage = {
      messageId: tempAssistantId,
      conversationId: 'guest',
      userId: 'guest',
      role: 'assistant',
      content: '',
      status: 'streaming',
    };

    setGuestMessages((prev) => [...prev, userMsg, placeholderAssistant]);
    setInput('');
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;
    let accumulated = '';
    let resolvedModel = '';
    let didComplete = false;

    try {
      await streamGuestChatCompletion({
        message: trimmed,
        signal: controller.signal,
        onMeta: (meta) => {
          if (meta.model) resolvedModel = meta.model;
        },
        onDelta: (chunk) => {
          accumulated += chunk;
          setGuestMessages((prev) =>
            prev.map((m) =>
              m.messageId === tempAssistantId
                ? { ...m, content: accumulated, model: resolvedModel || undefined }
                : m,
            ),
          );
        },
        onDone: (info) => {
          didComplete = true;
          setGuestRemaining(info.remaining);
          setGuestMax(info.maxPrompts);
          setGuestStatus(info.status);
          setGuestMessages((prev) =>
            prev.map((m) =>
              m.messageId === tempAssistantId
                ? { ...m, content: accumulated, model: info.model || resolvedModel || undefined, status: 'complete' }
                : m,
            ),
          );
          if (info.remaining <= 0 || info.status === 'exhausted') {
            openAuthModal('register');
          }
        },
      });

      if (!didComplete) {
        // Incomplete stream without done event: roll back local temp messages so allowance stays truthful
        setGuestMessages((prev) =>
          prev.filter((m) => m.messageId !== tempAssistantId && m.messageId !== tempUserId),
        );
        setLastFailedGuestPrompt(trimmed);
      }
    } catch (err) {
      if (controller.signal.aborted) {
        setGuestMessages((prev) =>
          prev.filter((m) => m.messageId !== tempAssistantId && m.messageId !== tempUserId),
        );
      } else {
        const code = err instanceof ApiError ? err.code : 'GUEST_CHAT_ERROR';
        const message = err instanceof Error ? err.message : 'Unable to reach CARL GPT right now.';
        setGuestMessages((prev) =>
          prev.filter((m) => m.messageId !== tempAssistantId && m.messageId !== tempUserId),
        );
        setLastError({ code, message });
        setLastFailedGuestPrompt(trimmed);
        if (code === 'GUEST_LIMIT_REACHED') {
          setGuestRemaining(0);
          setGuestStatus('exhausted');
          openAuthModal('register');
        } else if (code === 'GUEST_IP_LIMIT_REACHED') {
          setGuestIpLimited(true);
          openAuthModal('register');
        } else {
          showToast(message, 'error');
        }
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const sendMessage = async (
    textToSend: string,
    opts?: { historyOverride?: ChatMessage[]; attachmentsOverride?: AttachmentItem[] },
  ) => {
    if (isGuest) {
      await sendGuestMessage(textToSend);
      return;
    }

    const trimmed = textToSend.trim();
    const activeAttachments = opts?.attachmentsOverride ?? attachments;
    if ((!trimmed && activeAttachments.length === 0) || !firebaseUser || isStreaming) return;

    setLastError(null);
    setToolNotice(null);
    stickToBottomRef.current = true;

    const projectParam = new URLSearchParams(search).get('projectId') || undefined;
    let convId = activeConvId;
    const initialTitle = (trimmed || activeAttachments[0]?.name || 'New Chat').slice(0, 64);

    if (!convId) {
      try {
        const created = await createConversation(
          firebaseUser.uid,
          initialTitle,
          selectedModel,
          undefined,
          projectParam,
        );
        convId = created.conversationId;
        setActiveConvId(convId);
        setConversations((prev) => [created, ...prev]);
        navigate(`/?id=${convId}`, { replace: true });
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not create conversation.', 'error');
        return;
      }
    }

    const baseHistory = opts?.historyOverride ?? messages;
    const userMessageContent = trimmed || 'Please analyze the attached file(s).';

    const userMsgMeta = activeAttachments.map((a) => ({
      name: a.name,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      downloadUrl: a.downloadUrl,
    }));

    const persistedUserMsg = await saveMessage(firebaseUser.uid, convId, {
      role: 'user',
      content: userMessageContent,
      status: 'complete',
      attachments: userMsgMeta.length > 0 ? userMsgMeta : undefined,
    });

    const tempAssistantId = `temp_${Date.now()}`;
    const placeholderAssistant: ChatMessage = {
      messageId: tempAssistantId,
      conversationId: convId,
      userId: firebaseUser.uid,
      role: 'assistant',
      content: '',
      model: selectedModel,
      status: 'streaming',
    };

    setMessages([...baseHistory, persistedUserMsg, placeholderAssistant]);
    if (!opts?.historyOverride) {
      setInput('');
      setAttachments([]);
    }

    setIsStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;

    let accumulated = '';
    let resolvedModel = selectedModel;
    let collectedSources: WebSource[] = [];
    const activeProject = projects.find(
      (p) => p.projectId === (conversations.find((c) => c.conversationId === convId)?.projectId || projectParam),
    );
    const activeAssistant = assistants.find((a) => a.assistantId === activeAssistantId);
    const activeMemories =
      !excludeFromMemory && profile?.memoryEnabled !== false
        ? memories.filter((m) => m.enabled).map((m) => m.content).slice(0, 20)
        : [];
    const projectFilesContext = activeProject?.files?.length
      ? activeProject.files.map((f) => `- ${f.name} (${f.mimeType})`).join('\n')
      : undefined;

    try {
      const apiMessages = [...baseHistory, persistedUserMsg].map((m, idx, arr) => {
        const isLast = idx === arr.length - 1;
        return {
          role: m.role,
          content: m.content,
          attachments:
            isLast && activeAttachments.length > 0
              ? activeAttachments.map((a) => ({
                  name: a.name,
                  mimeType: a.mimeType,
                  extractedText: a.extractedText,
                  imageDataUrl: a.imageDataUrl,
                }))
              : undefined,
        };
      });

      await streamChatCompletion({
        model: selectedModel,
        mode: toolMode,
        responseFormat: jsonMode ? 'json' : 'text',
        projectInstructions: activeProject?.instructions,
        projectFilesContext,
        assistantInstructions: activeAssistant?.instructions,
        customInstructions: [
          profile?.customInstructions,
          profile?.responseStyle ? `Preferred style: ${profile.responseStyle}` : '',
          profile?.formattingPreference ? `Formatting: ${profile.formattingPreference}` : '',
          profile?.interests ? `User interests: ${profile.interests}` : '',
        ]
          .filter(Boolean)
          .join('\n') || undefined,
        memories: activeMemories,
        excludeFromMemory,
        messages: apiMessages,
        signal: controller.signal,
        onMeta: (meta) => {
          if (meta.model) resolvedModel = meta.model;
        },
        onTool: (tool) => {
          setToolNotice(`Used ${tool.name.replace(/_/g, ' ')}`);
        },
        onSources: (sources) => {
          collectedSources = sources;
          setMessages((prev) =>
            prev.map((m) => (m.messageId === tempAssistantId ? { ...m, sources } : m)),
          );
        },
        onDelta: (chunk) => {
          accumulated += chunk;
          setMessages((prev) =>
            prev.map((m) =>
              m.messageId === tempAssistantId
                ? { ...m, content: accumulated, model: resolvedModel, sources: collectedSources.length > 0 ? collectedSources : undefined }
                : m,
            ),
          );
        },
        onDone: (info) => {
          if (info.dailyUsage) {
            setDailyUsage(info.dailyUsage);
          }
          if (info.sources && info.sources.length > 0) {
            collectedSources = info.sources;
          }
        },
      });

      const savedAssistant = await saveMessage(firebaseUser.uid, convId, {
        role: 'assistant',
        content: accumulated || '(Empty response)',
        model: resolvedModel,
        status: 'complete',
        sources: collectedSources.length > 0 ? collectedSources : undefined,
      });

      setMessages((prev) =>
        prev.map((m) => (m.messageId === tempAssistantId ? savedAssistant : m)),
      );

      await updateConversation(firebaseUser.uid, convId, {
        model: resolvedModel,
        messageCount: baseHistory.length + 2,
        lastMessagePreview: accumulated.slice(0, 140),
      });
      await loadConversationList();
      await refreshUsage();
    } catch (err) {
      if (controller.signal.aborted) {
        const savedStopped = await saveMessage(firebaseUser.uid, convId, {
          role: 'assistant',
          content: accumulated || '(Generation stopped)',
          model: resolvedModel,
          status: 'stopped',
        });
        setMessages((prev) =>
          prev.map((m) => (m.messageId === tempAssistantId ? savedStopped : m)),
        );
      } else {
        const code = err instanceof ApiError ? err.code : 'CHAT_ERROR';
        const message = err instanceof Error ? err.message : 'Unable to generate response.';
        setLastError({ code, message });
        setMessages((prev) => prev.filter((m) => m.messageId !== tempAssistantId));
        showToast(message, 'error');
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const handleRegenerate = async () => {
    if (isStreaming) return;
    if (isGuest) {
      if (lastFailedGuestPrompt) await sendGuestMessage(lastFailedGuestPrompt);
      return;
    }
    if (messages.length === 0) return;
    let lastUserIdx = -1;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx === -1) return;
    const prompt = messages[lastUserIdx].content;
    const priorHistory = messages.slice(0, lastUserIdx);
    await sendMessage(prompt, { historyOverride: priorHistory, attachmentsOverride: [] });
  };

  const handleSaveEdit = async (msgId: string) => {
    const idx = messages.findIndex((m) => m.messageId === msgId);
    if (idx === -1 || !editingText.trim()) return;
    const priorHistory = messages.slice(0, idx);
    const updated = editingText.trim();
    setEditingMessageId(null);
    setEditingText('');
    await sendMessage(updated, { historyOverride: priorHistory, attachmentsOverride: [] });
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      showToast('Clipboard copy failed.', 'error');
    }
  };

  const handleFeedback = async (msgId: string, feedback: 'up' | 'down') => {
    if (!firebaseUser || !activeConvId) return;
    setMessages((prev) =>
      prev.map((m) => (m.messageId === msgId ? { ...m, feedback } : m)),
    );
    try {
      await updateMessage(firebaseUser.uid, activeConvId, msgId, { feedback });
    } catch {
      // non-fatal
    }
  };

  const handleSpeak = async (msgId: string, text: string) => {
    if (speakingId === msgId) {
      audioPlayerRef.current?.pause();
      setSpeakingId(null);
      return;
    }
    try {
      setSpeakingId(msgId);
      const authHeaders = await getAuthHeader();
      const res = await fetch('/api/audio/speech', {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: text.slice(0, 4000),
          voice: profile?.voicePreference || 'alloy',
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || 'Text-to-speech unavailable.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      if (audioPlayerRef.current) audioPlayerRef.current.pause();
      const audio = new Audio(url);
      audioPlayerRef.current = audio;
      audio.onended = () => {
        setSpeakingId(null);
        URL.revokeObjectURL(url);
      };
      await audio.play();
    } catch (err) {
      setSpeakingId(null);
      showToast(err instanceof Error ? err.message : 'Unable to speak response.', 'error');
    }
  };

  const toggleRecording = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setTranscribing(true);
        try {
          const formData = new FormData();
          formData.append('audio', blob, 'recording.webm');
          const res = await apiFetch<{ text: string }>('/api/audio/transcribe', {
            method: 'POST',
            body: formData,
          });
          setInput((prev) => (prev ? `${prev} ${res.text}` : res.text));
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Speech transcription failed.', 'error');
        } finally {
          setTranscribing(false);
        }
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecording(true);
    } catch {
      showToast('Microphone permission is required for voice input.', 'error');
    }
  };

  const handleAssignProject = async (projectId: string) => {
    if (!firebaseUser || !activeConvId) return;
    await updateConversation(firebaseUser.uid, activeConvId, { projectId });
    setConversations((prev) =>
      prev.map((c) => (c.conversationId === activeConvId ? { ...c, projectId } : c)),
    );
    showToast('Conversation linked to project.', 'success');
  };

  const handleCopyTranscript = async () => {
    const md = [
      `# ${activeConv?.title || 'CARL GPT Conversation'}`,
      '',
      ...messages.map((m) => `### ${m.role === 'user' ? 'User' : 'CARL GPT'}\n\n${m.content}`),
    ].join('\n\n');
    try {
      await navigator.clipboard.writeText(md);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 1800);
      showToast('Conversation transcript copied to clipboard.', 'success');
    } catch {
      showToast('Could not copy transcript.', 'error');
    }
  };

  const handleCreateShareLink = async () => {
    if (!activeConv || messages.length === 0) return;
    setCreatingShare(true);
    try {
      const res = await ecosystemApi.createShare({
        resourceType: 'conversation',
        resourceId: activeConv.conversationId,
        title: activeConv.title,
        visibility: 'public',
        snapshot: {
          messages: messages.map((m) => ({
            role: m.role,
            content: m.content,
            sources: m.sources,
          })),
        },
      });
      const fullUrl = `${window.location.origin}${res.sharePath}`;
      setShareLinkUrl(fullUrl);
      await navigator.clipboard.writeText(fullUrl).catch(() => {});
      showToast('Shareable link created and copied!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create share link.', 'error');
    } finally {
      setCreatingShare(false);
    }
  };

  const activeConv = conversations.find((c) => c.conversationId === activeConvId);
  const allChatFiles = messages.flatMap((m) => m.attachments || []);

  const rightPanelContent =
    showDetailsPanel && activeConv ? (
      <div className="p-4 space-y-6 overflow-y-auto h-full">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Details</h2>
          <button
            type="button"
            onClick={() => setShowDetailsPanel(false)}
            aria-label="Close panel"
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2 text-xs">
          <div className="text-slate-500 dark:text-slate-400 font-medium">Conversation</div>
          <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
            {activeConv.title}
          </p>
          <p className="text-slate-500 dark:text-slate-400 tabular-nums">
            {messages.length} {messages.length === 1 ? 'message' : 'messages'}
          </p>
        </div>

        <div className="space-y-2 text-xs border-t border-slate-200/70 dark:border-slate-800 pt-4">
          <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-medium">
            <FolderKanban className="w-3.5 h-3.5" />
            Project
          </div>
          {projects.length === 0 ? (
            <button
              type="button"
              onClick={() => navigate('/projects')}
              className="text-xs text-[#2563EB] dark:text-[#22D3EE] hover:underline"
            >
              Create a project to organize chats
            </button>
          ) : (
            <select
              value={activeConv.projectId || ''}
              onChange={(e) => void handleAssignProject(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
            >
              <option value="">No project</option>
              {projects.map((p) => (
                <option key={p.projectId} value={p.projectId}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="space-y-2 text-xs border-t border-slate-200/70 dark:border-slate-800 pt-4">
          <div className="flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Use memory</span>
            <button
              type="button"
              onClick={() => setExcludeFromMemory((v) => !v)}
              className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                excludeFromMemory
                  ? 'border-neutral-300 dark:border-neutral-700 text-neutral-500'
                  : 'border-[#E53935]/40 bg-[#E53935]/10 text-[#E53935]'
              }`}
            >
              {excludeFromMemory ? 'Excluded' : 'Included'}
            </button>
          </div>
          <p className="text-[11px] text-slate-400">
            Toggle off to keep this chat isolated from saved personal memories.
          </p>
        </div>

        <div className="space-y-2 text-xs border-t border-slate-200/70 dark:border-slate-800 pt-4">
          <div className="text-slate-500 dark:text-slate-400 font-medium">Shared Files</div>
          {allChatFiles.length === 0 ? (
            <p className="text-slate-400">No files attached in this thread.</p>
          ) : (
            <div className="space-y-1.5">
              {allChatFiles.map((file, idx) => (
                <div
                  key={`${file.name}-${idx}`}
                  className="flex items-center gap-2 p-2 rounded-lg bg-slate-100/80 dark:bg-slate-800/60"
                >
                  <FileText className="w-3.5 h-3.5 text-[#E53935] shrink-0" />
                  <span className="truncate text-slate-700 dark:text-slate-200">{file.name}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    ) : undefined;

  const guestExhausted = isGuest && (guestRemaining <= 0 || guestStatus === 'exhausted' || guestIpLimited);
  const isDailyExhausted =
    !isGuest &&
    !subscription?.active &&
    ((dailyUsage !== null && dailyUsage.remainingTokens <= 0) || lastError?.code === 'DAILY_LIMIT_EXCEEDED');

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white dark:bg-[#101010]">
        <Loader2 className="w-6 h-6 animate-spin text-[#E53935]" />
      </div>
    );
  }

  return (
    <AppLayout
      isGuest={isGuest}
      guestRemaining={isGuest ? guestRemaining : null}
      guestMax={guestMax}
      onOpenAuthModal={openAuthModal}
      conversations={conversations}
      activeConversationId={activeConvId}
      onSelectConversation={(id) => {
        setActiveConvId(id);
        navigate(`/?id=${id}`, { replace: true });
      }}
      onNewChat={handleNewChat}
      onRenameConversation={async (id, title) => {
        if (!firebaseUser) return;
        await updateConversation(firebaseUser.uid, id, { title });
        await loadConversationList();
      }}
      onDeleteConversation={async (id) => {
        if (!firebaseUser) return;
        await deleteConversation(firebaseUser.uid, id);
        if (activeConvId === id) handleNewChat();
        await loadConversationList();
      }}
      onPinConversation={async (id, pinned) => {
        if (!firebaseUser) return;
        await updateConversation(firebaseUser.uid, id, { pinned });
        await loadConversationList();
      }}
      headerLeft={
        <div className="flex items-center gap-2 min-w-0">
          <ModelSelector
            models={models}
            selectedId={selectedModel}
            onChange={setSelectedModel}
            isPremium={Boolean(subscription?.active)}
            isGuest={isGuest}
          />
          {!isGuest && activeConv && (
            <span className="hidden md:inline text-xs text-[#737373] dark:text-neutral-400 truncate max-w-[240px]">
              · {activeConv.title}
            </span>
          )}
        </div>
      }
      headerRight={
        <div className="flex items-center gap-1.5">
          {isGuest && (
            <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#F7F7F7] dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 text-[#171717] dark:text-neutral-200 tabular-nums whitespace-nowrap">
              Free prompts remaining: {guestRemaining}
            </span>
          )}
          {!isGuest && !subscription?.active && dailyUsage && (
            <span className="hidden md:inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#F7F7F7] dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 text-[#171717] dark:text-neutral-200 tabular-nums whitespace-nowrap">
              {dailyUsage.remainingTokens.toLocaleString()} / {dailyUsage.dailyAllowance.toLocaleString()} tokens remaining today.
            </span>
          )}
          {!isGuest && activeConv && (
            <>
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#171717] dark:text-neutral-200 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800 transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Share</span>
              </button>
              <button
                type="button"
                onClick={() => setShowDetailsPanel((v) => !v)}
                aria-label="Toggle details panel"
                className="hidden xl:flex w-8 h-8 rounded-lg items-center justify-center text-[#737373] dark:text-neutral-300 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800 transition-colors"
              >
                {showDetailsPanel ? (
                  <PanelRightClose className="w-4 h-4" />
                ) : (
                  <PanelRightOpen className="w-4 h-4" />
                )}
              </button>
            </>
          )}
        </div>
      }
      rightPanel={rightPanelContent}
    >
      {(() => {
        const isEmptyHome =
          !loadingConv && !(isGuest && guestLoading) && activeMessages.length === 0 && !lastError;

        const composerProps = {
          value: input,
          onChange: setInput,
          onSend: () => void sendMessage(input),
          onStop: () => abortRef.current?.abort(),
          isStreaming,
          attachments,
          onRemoveAttachment: (id: string) =>
            setAttachments((prev) => prev.filter((a) => a.id !== id)),
          onFilesDroppedOrPasted: (files: File[]) => void handleUploadFiles(files),
          uploadingFile,
          recording,
          transcribing,
          onToggleRecording: () => void toggleRecording(),
          onOpenImages: () =>
            isGuest ? openAuthModal('register', 'Image Studio') : navigate('/images'),
          onNavigate: (to: string) => navigate(to),
          toolMode,
          onSelectToolMode: setToolMode,
          jsonMode,
          onToggleJson: () => setJsonMode((v) => !v),
          isGuest,
          disabled: guestExhausted || isDailyExhausted,
          disabledPlaceholder: guestExhausted
            ? 'Create a free account to keep chatting…'
            : "You've reached today's free AI limit.",
          guestExhausted,
          dailyLimitExceeded: isDailyExhausted,
          onRequestAuth: () => openAuthModal('register'),
          onUpgrade: () => navigate('/pricing'),
        };

        if (isEmptyHome) {
          return (
            <>
              <div className="flex-1 overflow-y-auto flex flex-col items-center justify-center px-4 sm:px-6 py-8">
                <WelcomeScreen
                  isGuest={isGuest}
                  onSelectPrompt={(prompt) => setInput(prompt)}
                  onOpenImages={() =>
                    isGuest ? openAuthModal('register', 'Image Studio') : navigate('/images')
                  }
                  composerSlot={<ChatComposer {...composerProps} centered />}
                />
              </div>
              <p className="shrink-0 text-[11px] text-center text-[#737373] dark:text-neutral-500 pb-4 px-4">
                CARL GPT can make mistakes. Check important information.
              </p>
            </>
          );
        }

        return (
          <>
            <div
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="flex-1 overflow-y-auto px-4 sm:px-6 py-6"
            >
              <div className="max-w-3xl mx-auto">
                {loadingConv || (isGuest && guestLoading) ? (
                  <div className="space-y-4 py-8">
                    {[1, 2, 3].map((i) => (
                      <div
                        key={i}
                        className="h-16 rounded-2xl bg-[#F7F7F7] dark:bg-[#171717] animate-pulse"
                      />
                    ))}
                  </div>
                ) : (
                  <>
                    <MessageList
                      messages={activeMessages}
                      isStreaming={isStreaming}
                      isGuest={isGuest}
                      editingMessageId={editingMessageId}
                      editingText={editingText}
                      copiedId={copiedId}
                      speakingId={speakingId}
                      onEditingTextChange={setEditingText}
                      onStartEdit={(msg) => {
                        setEditingMessageId(msg.messageId);
                        setEditingText(msg.content);
                      }}
                      onCancelEdit={() => setEditingMessageId(null)}
                      onSaveEdit={(id) => void handleSaveEdit(id)}
                      onCopy={(id, text) => void handleCopy(id, text)}
                      onSpeak={(id, text) => void handleSpeak(id, text)}
                      onFeedback={(id, fb) => void handleFeedback(id, fb)}
                      onRegenerate={() => void handleRegenerate()}
                    />

                    {toolNotice && !isGuest && (
                      <div className="flex items-center gap-2 text-xs text-[#737373] dark:text-neutral-400 px-2 pb-3">
                        <Wrench className="w-3.5 h-3.5 text-[#E53935]" />
                        <span>{toolNotice}</span>
                      </div>
                    )}

                    {lastError && lastError.code !== 'DAILY_LIMIT_EXCEEDED' && (
                      <div className="mb-4 rounded-xl p-4 bg-[#E53935]/10 border border-[#E53935]/25 text-sm text-[#B71C1C] dark:text-red-300 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="font-semibold text-xs mb-0.5">{lastError.code}</div>
                          <div>{lastError.message}</div>
                        </div>
                        {lastError.code === 'SUBSCRIPTION_REQUIRED' ? (
                          <button
                            type="button"
                            onClick={() => navigate('/pricing')}
                            className="px-3.5 py-1.5 rounded-lg bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-medium"
                          >
                            Upgrade to Premium
                          </button>
                        ) : lastError.code === 'GUEST_LIMIT_REACHED' ||
                          lastError.code === 'GUEST_IP_LIMIT_REACHED' ? (
                          <button
                            type="button"
                            onClick={() => openAuthModal('register')}
                            className="px-3.5 py-1.5 rounded-lg bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-medium"
                          >
                            Create free account
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleRegenerate()}
                            className="px-3.5 py-1.5 rounded-lg bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-medium"
                          >
                            Retry
                          </button>
                        )}
                      </div>
                    )}

                    {isDailyExhausted && (
                      <div className="mb-4 rounded-2xl p-5 bg-[#F7F7F7] dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="text-sm font-semibold text-[#171717] dark:text-white">
                            You&apos;ve reached today&apos;s free AI limit.
                          </div>
                          <p className="text-xs text-[#737373] dark:text-neutral-400">
                            Your 20,000 daily tokens reset automatically at midnight UTC, or upgrade for higher allowances and advanced features.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate('/pricing')}
                          className="px-4 py-2 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold shrink-0 transition-colors"
                        >
                          Upgrade to Premium
                        </button>
                      </div>
                    )}

                    {guestExhausted && (
                      <div className="mb-4 rounded-2xl p-5 bg-[#F7F7F7] dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="text-sm font-semibold text-[#171717] dark:text-white">
                            Keep the conversation going.
                          </div>
                          <p className="text-xs text-[#737373] dark:text-neutral-400">
                            Create your free CARL GPT account and unlock your daily AI tokens. Your messages above will be saved to your account.
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openAuthModal('login')}
                            className="px-3.5 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-[#171717] dark:text-neutral-200 hover:bg-neutral-200/60 dark:hover:bg-neutral-800"
                          >
                            Sign in
                          </button>
                          <button
                            type="button"
                            onClick={() => openAuthModal('register')}
                            className="px-4 py-2 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold transition-colors"
                          >
                            Create free account
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            <ChatComposer {...composerProps} />
          </>
        );
      })()}

      <GuestAuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        reasonTitle={authModalTitle}
        reasonBody={authModalBody}
        onClose={() => setAuthModalOpen(false)}
        canReviewConversation={guestMessages.length > 0}
      />

      {shareOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          onClick={() => setShareOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#171717] border border-neutral-200 dark:border-neutral-800 rounded-2xl p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#171717] dark:text-white">
                Share Conversation
              </h3>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[#737373] hover:bg-[#F7F7F7] dark:hover:bg-neutral-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#737373] dark:text-neutral-400 leading-relaxed">
              Your conversations are private by default. Create a revocable read-only share link or
              copy the full Markdown transcript. You can revoke active links anytime in Settings.
            </p>
            {shareLinkUrl ? (
              <div className="rounded-xl p-3 bg-[#F7F7F7] dark:bg-[#101010] border border-neutral-200 dark:border-neutral-800 flex items-center gap-2">
                <input
                  readOnly
                  value={shareLinkUrl}
                  className="flex-1 min-w-0 bg-transparent text-xs text-[#171717] dark:text-neutral-200 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(shareLinkUrl);
                    showToast('Share link copied.', 'success');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#E53935] text-white text-[11px] font-semibold shrink-0"
                >
                  Copy
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={creatingShare || messages.length === 0}
                onClick={() => void handleCreateShareLink()}
                className="w-full py-2.5 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {creatingShare ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
                Create Revocable Share Link
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleCopyTranscript()}
              className="w-full py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800 text-[#171717] dark:text-neutral-200 text-xs font-medium inline-flex items-center justify-center gap-2"
            >
              {shareCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {shareCopied ? 'Transcript Copied' : 'Copy Markdown Transcript'}
            </button>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
