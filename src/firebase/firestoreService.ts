import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from './config';
import { handleFirestoreError, OperationType } from './errors';
import type {
  ChatConversation,
  ChatMessage,
  CustomAssistant,
  GeneratedImageRecord,
  MemoryItem,
  ProjectFileItem,
  ProjectItem,
  ThemePreference,
  UserProfile,
  VoiceName,
  WebSource,
} from '../types';

export function makeSafeId(prefix: string): string {
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  return `${prefix}_${rand}`;
}

export async function ensureUserProfile(params: {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string | null;
  emailVerified: boolean;
}): Promise<UserProfile> {
  const ref = doc(db, 'users', params.uid);
  const path = `users/${params.uid}`;
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      if (existing.emailVerified !== params.emailVerified) {
        await updateDoc(ref, {
          emailVerified: params.emailVerified,
          updatedAt: serverTimestamp(),
        });
      }
      return { ...existing, emailVerified: params.emailVerified };
    }

    const displayName = (params.displayName || params.email.split('@')[0] || 'User').slice(0, 100);
    const payload: Record<string, unknown> = {
      userId: params.uid,
      displayName,
      email: params.email.slice(0, 254),
      role: 'user',
      themePreference: 'system' as ThemePreference,
      languagePreference: 'en',
      voicePreference: 'alloy' as VoiceName,
      emailVerified: params.emailVerified,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.photoURL && params.photoURL.length <= 500) {
      payload.photoURL = params.photoURL;
    }

    await setDoc(ref, payload);
    return {
      userId: params.uid,
      displayName,
      email: params.email,
      photoURL: params.photoURL || undefined,
      role: 'user',
      themePreference: 'system',
      languagePreference: 'en',
      voicePreference: 'alloy',
      emailVerified: params.emailVerified,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateUserProfileFields(
  uid: string,
  updates: Partial<{
    displayName: string;
    photoURL: string;
    themePreference: ThemePreference;
    languagePreference: string;
    voicePreference: VoiceName;
    emailVerified: boolean;
    customInstructions: string;
    memoryEnabled: boolean;
    responseStyle: string;
    formattingPreference: string;
    interests: string;
  }>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const cleaned: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.displayName !== undefined) cleaned.displayName = updates.displayName.trim().slice(0, 100);
    if (updates.photoURL !== undefined) cleaned.photoURL = updates.photoURL.slice(0, 500);
    if (updates.themePreference !== undefined) cleaned.themePreference = updates.themePreference;
    if (updates.languagePreference !== undefined) cleaned.languagePreference = updates.languagePreference.slice(0, 20);
    if (updates.voicePreference !== undefined) cleaned.voicePreference = updates.voicePreference;
    if (updates.emailVerified !== undefined) cleaned.emailVerified = updates.emailVerified;
    if (updates.customInstructions !== undefined) cleaned.customInstructions = updates.customInstructions.slice(0, 4000);
    if (updates.memoryEnabled !== undefined) cleaned.memoryEnabled = updates.memoryEnabled;
    if (updates.responseStyle !== undefined) cleaned.responseStyle = updates.responseStyle.slice(0, 60);
    if (updates.formattingPreference !== undefined) cleaned.formattingPreference = updates.formattingPreference.slice(0, 60);
    if (updates.interests !== undefined) cleaned.interests = updates.interests.slice(0, 500);
    await updateDoc(doc(db, 'users', uid), cleaned);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function syncDailyUsageSnapshot(
  uid: string,
  daily: {
    dateKey: string;
    totalTokens: number;
    dailyAllowance: number;
    remainingTokens: number;
    resetAt: string;
    plan: 'free' | 'monthly' | 'annual';
  },
): Promise<void> {
  const usageId = daily.dateKey.replace(/[^a-zA-Z0-9_\-]/g, '');
  if (!usageId) return;
  try {
    await setDoc(
      doc(db, 'users', uid, 'usage', usageId),
      {
        usageId,
        userId: uid,
        periodKey: daily.dateKey,
        textTokens: daily.totalTokens,
        aiRequests: 0,
        generatedImages: 0,
        audioSeconds: 0,
        filesProcessed: 0,
        estimatedCostUsd: 0,
        dailyAllowance: daily.dailyAllowance,
        tokensConsumed: daily.totalTokens,
        tokensRemaining: daily.remainingTokens,
        resetDate: daily.resetAt,
        accountPlan: daily.plan,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch {
    // Non-fatal UI mirror; authoritative enforcement stays on the server
  }
}

// -----------------------------------------------------------------------------
// Conversations
// -----------------------------------------------------------------------------
export async function listConversations(uid: string, maxCount = 60): Promise<ChatConversation[]> {
  const path = `users/${uid}/conversations`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations'),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(maxCount),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ChatConversation);
  } catch (err) {
    // Fallback without orderBy if composite index is still building
    try {
      const qFallback = query(
        collection(db, 'users', uid, 'conversations'),
        where('userId', '==', uid),
        limit(maxCount),
      );
      const snap = await getDocs(qFallback);
      const items = snap.docs.map((d) => d.data() as ChatConversation);
      return items.sort((a, b) => {
        const at = (a.updatedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        const bt = (b.updatedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        return bt - at;
      });
    } catch {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }
}

export async function createConversation(
  uid: string,
  title: string,
  model: string,
  folder?: string,
  projectId?: string,
): Promise<ChatConversation> {
  const conversationId = makeSafeId('conv');
  const path = `users/${uid}/conversations/${conversationId}`;
  try {
    const data: Record<string, unknown> = {
      conversationId,
      userId: uid,
      title: (title.trim() || 'New Chat').slice(0, 160),
      model: model.slice(0, 80),
      messageCount: 0,
      lastMessagePreview: '',
      pinned: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (folder) {
      data.folder = folder.slice(0, 60);
    }
    if (projectId) {
      data.projectId = projectId.slice(0, 128);
    }
    await setDoc(doc(db, 'users', uid, 'conversations', conversationId), data);
    return {
      conversationId,
      userId: uid,
      title: data.title as string,
      model: data.model as string,
      folder: folder || undefined,
      projectId: projectId || undefined,
      pinned: false,
      messageCount: 0,
      lastMessagePreview: '',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateConversation(
  uid: string,
  conversationId: string,
  updates: Partial<{
    title: string;
    model: string;
    folder: string;
    pinned: boolean;
    projectId: string;
    messageCount: number;
    lastMessagePreview: string;
  }>,
): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.title !== undefined) payload.title = updates.title.trim().slice(0, 160);
    if (updates.model !== undefined) payload.model = updates.model.slice(0, 80);
    if (updates.folder !== undefined) payload.folder = updates.folder.slice(0, 60);
    if (updates.pinned !== undefined) payload.pinned = updates.pinned;
    if (updates.projectId !== undefined) payload.projectId = updates.projectId.slice(0, 128);
    if (updates.messageCount !== undefined) payload.messageCount = updates.messageCount;
    if (updates.lastMessagePreview !== undefined) {
      payload.lastMessagePreview = updates.lastMessagePreview.slice(0, 280);
    }
    await updateDoc(doc(db, 'users', uid, 'conversations', conversationId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteConversation(uid: string, conversationId: string): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}`;
  try {
    // Delete recent messages subcollection documents safely in batch
    const msgQuery = query(
      collection(db, 'users', uid, 'conversations', conversationId, 'messages'),
      where('userId', '==', uid),
      where('conversationId', '==', conversationId),
      limit(200),
    );
    const msgs = await getDocs(msgQuery);
    const batch = writeBatch(db);
    msgs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'users', uid, 'conversations', conversationId));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// Messages
// -----------------------------------------------------------------------------
export async function listMessages(
  uid: string,
  conversationId: string,
  maxCount = 100,
): Promise<ChatMessage[]> {
  const path = `users/${uid}/conversations/${conversationId}/messages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations', conversationId, 'messages'),
      where('userId', '==', uid),
      where('conversationId', '==', conversationId),
      orderBy('createdAt', 'asc'),
      limit(maxCount),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ChatMessage);
  } catch (err) {
    try {
      const qFallback = query(
        collection(db, 'users', uid, 'conversations', conversationId, 'messages'),
        where('userId', '==', uid),
        where('conversationId', '==', conversationId),
        limit(maxCount),
      );
      const snap = await getDocs(qFallback);
      const items = snap.docs.map((d) => d.data() as ChatMessage);
      return items.sort((a, b) => {
        const at = (a.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        const bt = (b.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        return at - bt;
      });
    } catch {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }
}

export async function saveMessage(
  uid: string,
  conversationId: string,
  msg: {
    messageId?: string;
    role: 'user' | 'assistant' | 'system';
    content: string;
    model?: string;
    status: 'complete' | 'streaming' | 'error' | 'stopped';
    feedback?: 'up' | 'down' | 'none';
    sources?: WebSource[];
    attachments?: Array<{ name: string; mimeType: string; sizeBytes?: number; downloadUrl?: string }>;
  },
): Promise<ChatMessage> {
  const messageId = msg.messageId || makeSafeId('msg');
  const path = `users/${uid}/conversations/${conversationId}/messages/${messageId}`;
  try {
    const payload: Record<string, unknown> = {
      messageId,
      conversationId,
      userId: uid,
      role: msg.role,
      content: msg.content.slice(0, 100000),
      status: msg.status,
      feedback: msg.feedback || 'none',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (msg.model) payload.model = msg.model.slice(0, 80);
    if (msg.sources && msg.sources.length > 0) {
      payload.sources = msg.sources.slice(0, 20).map((s) => ({
        title: s.title.slice(0, 200),
        url: s.url.slice(0, 2000),
        ...(s.siteName ? { siteName: s.siteName.slice(0, 120) } : {}),
        ...(s.date ? { date: s.date.slice(0, 60) } : {}),
      }));
    }
    if (msg.attachments && msg.attachments.length > 0) {
      payload.attachments = msg.attachments.slice(0, 10).map((a) => ({
        name: a.name.slice(0, 200),
        mimeType: a.mimeType.slice(0, 100),
        ...(typeof a.sizeBytes === 'number' ? { sizeBytes: a.sizeBytes } : {}),
        ...(a.downloadUrl ? { downloadUrl: a.downloadUrl.slice(0, 1500) } : {}),
      }));
    }
    await setDoc(doc(db, 'users', uid, 'conversations', conversationId, 'messages', messageId), payload);
    return {
      messageId,
      conversationId,
      userId: uid,
      role: msg.role,
      content: msg.content,
      model: msg.model,
      status: msg.status,
      feedback: msg.feedback || 'none',
      sources: msg.sources,
      attachments: msg.attachments,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateMessage(
  uid: string,
  conversationId: string,
  messageId: string,
  updates: Partial<{
    content: string;
    status: 'complete' | 'streaming' | 'error' | 'stopped';
    feedback: 'up' | 'down' | 'none';
    sources: WebSource[];
  }>,
): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}/messages/${messageId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.content !== undefined) payload.content = updates.content.slice(0, 100000);
    if (updates.status !== undefined) payload.status = updates.status;
    if (updates.feedback !== undefined) payload.feedback = updates.feedback;
    if (updates.sources !== undefined && updates.sources.length > 0) {
      payload.sources = updates.sources.slice(0, 20).map((s) => ({
        title: s.title.slice(0, 200),
        url: s.url.slice(0, 2000),
        ...(s.siteName ? { siteName: s.siteName.slice(0, 120) } : {}),
        ...(s.date ? { date: s.date.slice(0, 60) } : {}),
      }));
    }
    await updateDoc(
      doc(db, 'users', uid, 'conversations', conversationId, 'messages', messageId),
      payload,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// -----------------------------------------------------------------------------
// Generated Images
// -----------------------------------------------------------------------------
export async function listGeneratedImages(uid: string, maxCount = 50): Promise<GeneratedImageRecord[]> {
  const path = `users/${uid}/generatedImages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'generatedImages'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(maxCount),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as GeneratedImageRecord);
  } catch (err) {
    try {
      const qFallback = query(
        collection(db, 'users', uid, 'generatedImages'),
        where('userId', '==', uid),
        limit(maxCount),
      );
      const snap = await getDocs(qFallback);
      const items = snap.docs.map((d) => d.data() as GeneratedImageRecord);
      return items.sort((a, b) => {
        const at = (a.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        const bt = (b.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        return bt - at;
      });
    } catch {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }
}

export async function saveGeneratedImageMetadata(
  uid: string,
  record: {
    imageId: string;
    prompt: string;
    revisedPrompt?: string;
    model: string;
    size: string;
    quality: string;
    mode: 'generate' | 'edit';
    imageUrl: string;
    storagePath?: string;
  },
): Promise<void> {
  const path = `users/${uid}/generatedImages/${record.imageId}`;
  try {
    const payload: Record<string, unknown> = {
      imageId: record.imageId,
      userId: uid,
      prompt: record.prompt.slice(0, 4000),
      model: record.model.slice(0, 80),
      size: record.size.slice(0, 30),
      quality: record.quality.slice(0, 30),
      mode: record.mode,
      imageUrl: record.imageUrl.slice(0, 2000),
      createdAt: serverTimestamp(),
    };
    if (record.revisedPrompt) payload.revisedPrompt = record.revisedPrompt.slice(0, 4000);
    if (record.storagePath) payload.storagePath = record.storagePath.slice(0, 500);
    await setDoc(doc(db, 'users', uid, 'generatedImages', record.imageId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteGeneratedImageMetadata(uid: string, imageId: string): Promise<void> {
  const path = `users/${uid}/generatedImages/${imageId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'generatedImages', imageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// Projects
// -----------------------------------------------------------------------------
export async function listProjects(uid: string, maxCount = 50): Promise<ProjectItem[]> {
  const path = `users/${uid}/projects`;
  try {
    const q = query(
      collection(db, 'users', uid, 'projects'),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(maxCount),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ProjectItem);
  } catch (err) {
    try {
      const qFallback = query(
        collection(db, 'users', uid, 'projects'),
        where('userId', '==', uid),
        limit(maxCount),
      );
      const snap = await getDocs(qFallback);
      const items = snap.docs.map((d) => d.data() as ProjectItem);
      return items.sort((a, b) => {
        const at = (a.updatedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        const bt = (b.updatedAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        return bt - at;
      });
    } catch {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }
}

export async function createProject(
  uid: string,
  input: { name: string; description?: string; instructions?: string; icon?: string },
): Promise<ProjectItem> {
  const projectId = makeSafeId('proj');
  const path = `users/${uid}/projects/${projectId}`;
  try {
    const name = (input.name.trim() || 'Untitled Project').slice(0, 100);
    const icon = (input.icon || 'folder').slice(0, 32);
    const payload: Record<string, unknown> = {
      projectId,
      userId: uid,
      name,
      icon,
      files: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.description?.trim()) {
      payload.description = input.description.trim().slice(0, 500);
    }
    if (input.instructions?.trim()) {
      payload.instructions = input.instructions.trim().slice(0, 6000);
    }
    await setDoc(doc(db, 'users', uid, 'projects', projectId), payload);
    return {
      projectId,
      userId: uid,
      name,
      description: input.description?.trim() || undefined,
      instructions: input.instructions?.trim() || undefined,
      icon,
      files: [],
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateProject(
  uid: string,
  projectId: string,
  updates: Partial<{
    name: string;
    description: string;
    instructions: string;
    icon: string;
    files: ProjectFileItem[];
  }>,
): Promise<void> {
  const path = `users/${uid}/projects/${projectId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.name !== undefined) payload.name = updates.name.trim().slice(0, 100);
    if (updates.description !== undefined) payload.description = updates.description.trim().slice(0, 500);
    if (updates.instructions !== undefined) payload.instructions = updates.instructions.trim().slice(0, 6000);
    if (updates.icon !== undefined) payload.icon = updates.icon.slice(0, 32);
    if (updates.files !== undefined) {
      payload.files = updates.files.slice(0, 25).map((f) => ({
        uploadId: f.uploadId.slice(0, 128),
        name: f.name.slice(0, 200),
        mimeType: f.mimeType.slice(0, 120),
        sizeBytes: f.sizeBytes,
        ...(f.downloadUrl ? { downloadUrl: f.downloadUrl.slice(0, 1500) } : {}),
      }));
    }
    await updateDoc(doc(db, 'users', uid, 'projects', projectId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteProject(uid: string, projectId: string): Promise<void> {
  const path = `users/${uid}/projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', projectId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// -----------------------------------------------------------------------------
// Deep Conversation Search (titles + previews + recent messages)
// -----------------------------------------------------------------------------
export interface SearchResultMatch {
  conversation: ChatConversation;
  matchSource: 'title' | 'preview' | 'message';
  snippet: string;
}

export async function searchConversationsAndMessages(
  uid: string,
  conversations: ChatConversation[],
  rawQuery: string,
): Promise<SearchResultMatch[]> {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];

  const matchedIds = new Set<string>();
  const results: SearchResultMatch[] = [];

  for (const conv of conversations) {
    if (conv.title.toLowerCase().includes(q)) {
      matchedIds.add(conv.conversationId);
      results.push({
        conversation: conv,
        matchSource: 'title',
        snippet: conv.lastMessagePreview || 'Conversation title match',
      });
    } else if ((conv.lastMessagePreview || '').toLowerCase().includes(q)) {
      matchedIds.add(conv.conversationId);
      results.push({
        conversation: conv,
        matchSource: 'preview',
        snippet: conv.lastMessagePreview || '',
      });
    }
  }

  // Deep scan recent messages for up to 15 remaining conversations
  const remaining = conversations.filter((c) => !matchedIds.has(c.conversationId)).slice(0, 15);
  await Promise.all(
    remaining.map(async (conv) => {
      try {
        const msgs = await listMessages(uid, conv.conversationId, 30);
        const hit = msgs.find((m) => m.content.toLowerCase().includes(q));
        if (hit) {
          const idx = hit.content.toLowerCase().indexOf(q);
          const start = Math.max(0, idx - 32);
          const end = Math.min(hit.content.length, idx + q.length + 72);
          const snippet = `${start > 0 ? '…' : ''}${hit.content.slice(start, end).replace(/\s+/g, ' ')}${end < hit.content.length ? '…' : ''}`;
          results.push({ conversation: conv, matchSource: 'message', snippet });
        }
      } catch {
        // ignore individual conversation read failures during search
      }
    }),
  );

  return results;
}

// -----------------------------------------------------------------------------
// Data Export & Account Cleanup
// -----------------------------------------------------------------------------
export async function deleteAllUserConversations(uid: string): Promise<number> {
  const conversations = await listConversations(uid, 100);
  for (const conv of conversations) {
    await deleteConversation(uid, conv.conversationId);
  }
  return conversations.length;
}

export async function exportUserFirestoreData(uid: string) {
  const [profileSnap, conversations, images, projects] = await Promise.all([
    getDoc(doc(db, 'users', uid)),
    listConversations(uid, 100),
    listGeneratedImages(uid, 100),
    listProjects(uid, 100),
  ]);

  const transcripts: Array<{ conversation: ChatConversation; messages: ChatMessage[] }> = [];
  for (const conv of conversations.slice(0, 50)) {
    const messages = await listMessages(uid, conv.conversationId, 200);
    transcripts.push({ conversation: conv, messages });
  }

  return {
    exportedAt: new Date().toISOString(),
    profile: profileSnap.exists() ? profileSnap.data() : null,
    projects,
    conversations: transcripts,
    generatedImages: images,
  };
}

export async function deleteAllUserFirestoreData(uid: string): Promise<void> {
  const conversations = await listConversations(uid, 100);
  for (const conv of conversations) {
    await deleteConversation(uid, conv.conversationId);
  }
  const images = await listGeneratedImages(uid, 100);
  for (const img of images) {
    await deleteGeneratedImageMetadata(uid, img.imageId);
  }
  const projects = await listProjects(uid, 100);
  for (const proj of projects) {
    await deleteProject(uid, proj.projectId);
  }
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}

// -----------------------------------------------------------------------------
// User-Controlled Memories CRUD
// -----------------------------------------------------------------------------
export async function listMemories(uid: string): Promise<MemoryItem[]> {
  const path = `users/${uid}/memories`;
  try {
    const q = query(
      collection(db, 'users', uid, 'memories'),
      where('userId', '==', uid),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MemoryItem);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createMemory(
  uid: string,
  input: { content: string; category?: MemoryItem['category'] },
): Promise<MemoryItem> {
  const memoryId = makeSafeId('mem');
  const path = `users/${uid}/memories/${memoryId}`;
  try {
    const content = input.content.trim().slice(0, 500);
    const category = input.category || 'preference';
    await setDoc(doc(db, 'users', uid, 'memories', memoryId), {
      memoryId,
      userId: uid,
      content,
      category,
      enabled: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { memoryId, userId: uid, content, category, enabled: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateMemory(
  uid: string,
  memoryId: string,
  updates: Partial<{ content: string; category: MemoryItem['category']; enabled: boolean }>,
): Promise<void> {
  const path = `users/${uid}/memories/${memoryId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.content !== undefined) payload.content = updates.content.trim().slice(0, 500);
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.enabled !== undefined) payload.enabled = updates.enabled;
    await updateDoc(doc(db, 'users', uid, 'memories', memoryId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMemory(uid: string, memoryId: string): Promise<void> {
  const path = `users/${uid}/memories/${memoryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'memories', memoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function clearAllMemories(uid: string): Promise<void> {
  const items = await listMemories(uid);
  const batch = writeBatch(db);
  for (const m of items) {
    batch.delete(doc(db, 'users', uid, 'memories', m.memoryId));
  }
  await batch.commit();
}

// -----------------------------------------------------------------------------
// Custom AI Assistants ("My AI Assistants") CRUD
// -----------------------------------------------------------------------------
export async function listAssistants(uid: string): Promise<CustomAssistant[]> {
  const path = `users/${uid}/assistants`;
  try {
    const q = query(
      collection(db, 'users', uid, 'assistants'),
      where('userId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CustomAssistant);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createAssistant(
  uid: string,
  input: {
    name: string;
    description: string;
    instructions: string;
    icon?: string;
    capabilities?: string[];
  },
): Promise<CustomAssistant> {
  const assistantId = makeSafeId('asst');
  const path = `users/${uid}/assistants/${assistantId}`;
  try {
    const payload = {
      assistantId,
      userId: uid,
      name: input.name.trim().slice(0, 80),
      description: input.description.trim().slice(0, 300),
      instructions: input.instructions.trim().slice(0, 6000),
      icon: (input.icon || 'bot').slice(0, 32),
      capabilities: (input.capabilities || ['chat']).slice(0, 12),
      files: [] as ProjectFileItem[],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'assistants', assistantId), payload);
    return { ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateAssistant(
  uid: string,
  assistantId: string,
  updates: Partial<{
    name: string;
    description: string;
    instructions: string;
    icon: string;
    capabilities: string[];
    files: ProjectFileItem[];
  }>,
): Promise<void> {
  const path = `users/${uid}/assistants/${assistantId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.name !== undefined) payload.name = updates.name.trim().slice(0, 80);
    if (updates.description !== undefined) payload.description = updates.description.trim().slice(0, 300);
    if (updates.instructions !== undefined) payload.instructions = updates.instructions.trim().slice(0, 6000);
    if (updates.icon !== undefined) payload.icon = updates.icon.slice(0, 32);
    if (updates.capabilities !== undefined) payload.capabilities = updates.capabilities.slice(0, 12);
    if (updates.files !== undefined) {
      payload.files = updates.files.slice(0, 20).map((f) => ({
        uploadId: f.uploadId.slice(0, 128),
        name: f.name.slice(0, 200),
        mimeType: f.mimeType.slice(0, 120),
        sizeBytes: f.sizeBytes,
        ...(f.downloadUrl ? { downloadUrl: f.downloadUrl.slice(0, 1500) } : {}),
      }));
    }
    await updateDoc(doc(db, 'users', uid, 'assistants', assistantId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteAssistant(uid: string, assistantId: string): Promise<void> {
  const path = `users/${uid}/assistants/${assistantId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'assistants', assistantId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
