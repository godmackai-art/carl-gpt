import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  Loader2,
  Pause,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useToast } from '../components/ToastContext';
import { AppLayout } from '../layouts/AppLayout';
import { ecosystemApi } from '../services/api';
import type { ScheduledTask } from '../types';

const SCHEDULES: Array<{ id: ScheduledTask['schedule']; label: string }> = [
  { id: 'once', label: 'Once' },
  { id: 'hourly', label: 'Hourly' },
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
];

export function TasksPage() {
  const { showToast } = useToast();
  const [tasks, setTasks] = useState<ScheduledTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [schedule, setSchedule] = useState<ScheduledTask['schedule']>('daily');
  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  );

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await ecosystemApi.listTasks();
      setTasks(res.tasks || []);
    } catch {
      showToast('Could not load scheduled tasks.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !prompt.trim()) return;
    setSaving(true);
    try {
      const res = await ecosystemApi.createTask({
        title: title.trim(),
        prompt: prompt.trim(),
        schedule,
        timezone: timezone.trim() || 'UTC',
      });
      setTasks((prev) => [res.task, ...prev]);
      setTitle('');
      setPrompt('');
      setSchedule('daily');
      setModalOpen(false);
      showToast('Scheduled task created.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create task.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (task: ScheduledTask) => {
    setBusyId(task.taskId);
    const nextStatus = task.status === 'active' ? 'paused' : 'active';
    try {
      const res = await ecosystemApi.updateTask(task.taskId, { status: nextStatus });
      setTasks((prev) =>
        prev.map((t) => (t.taskId === task.taskId ? res.task : t)),
      );
      showToast(
        nextStatus === 'paused' ? 'Task paused.' : 'Task resumed.',
        'info',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (taskId: string) => {
    setBusyId(taskId);
    try {
      await ecosystemApi.deleteTask(taskId);
      setTasks((prev) => prev.filter((t) => t.taskId !== taskId));
      showToast('Task deleted.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppLayout pageTitle="Scheduled Tasks">
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#171717] dark:text-white font-display">
                Scheduled Tasks
              </h1>
              <p className="text-sm text-[#737373] dark:text-neutral-400">
                Automate recurring prompts, summaries, and briefings executed by the background runner.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              New Task
            </button>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="h-28 rounded-2xl bg-neutral-200/60 dark:bg-neutral-800/50 animate-pulse"
                />
              ))}
            </div>
          ) : tasks.length === 0 ? (
            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-[#F7F7F7] dark:bg-[#171717] p-12 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#E53935]/10 text-[#E53935] flex items-center justify-center">
                <CalendarClock className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-[#171717] dark:text-white">
                  No scheduled tasks yet
                </h2>
                <p className="text-xs text-[#737373] dark:text-neutral-400 max-w-sm mx-auto">
                  Schedule recurring digests, weekly status checklists, or daily briefings.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                Create Task
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {tasks.map((task) => {
                const isBusy = busyId === task.taskId;
                return (
                  <div
                    key={task.taskId}
                    className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141414] p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-[#171717] dark:text-white">
                            {task.title}
                          </h3>
                          <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-md bg-[#F7F7F7] dark:bg-neutral-800 text-[#171717] dark:text-neutral-300">
                            {task.schedule}
                          </span>
                          <span
                            className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-md ${
                              task.status === 'active'
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                : 'bg-neutral-200 dark:bg-neutral-800 text-[#737373]'
                            }`}
                          >
                            {task.status}
                          </span>
                        </div>
                        <p className="text-xs text-[#737373] dark:text-neutral-400 leading-relaxed">
                          {task.prompt}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {task.status !== 'completed' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleStatus(task)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-medium text-[#171717] dark:text-neutral-200 hover:bg-[#F7F7F7] dark:hover:bg-neutral-800"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : task.status === 'active' ? (
                              <Pause className="w-3.5 h-3.5" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                            {task.status === 'active' ? 'Pause' : 'Resume'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(task.taskId)}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-[#E53935] hover:bg-[#E53935]/10"
                          aria-label="Delete task"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#737373] dark:text-neutral-400 pt-2 border-t border-neutral-200/70 dark:border-neutral-800 tabular-nums">
                      <span>Runs: {task.runCount}</span>
                      <span>Next run: {new Date(task.nextRunAt).toLocaleString()}</span>
                      <span>Timezone: {task.timezone}</span>
                    </div>

                    {task.lastResult && (
                      <div className="rounded-xl bg-[#F7F7F7] dark:bg-[#1A1A1A] border border-neutral-200/70 dark:border-neutral-800 px-3.5 py-2.5 text-xs text-[#171717] dark:text-neutral-300 space-y-1">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-[#737373]">
                          Last run output
                        </div>
                        <p className="whitespace-pre-wrap line-clamp-4">{task.lastResult}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#141414] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#171717] dark:text-white">
                New Scheduled Task
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-[#171717] dark:hover:text-white"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#171717] dark:text-neutral-200 mb-1.5">
                Title
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Morning News Briefing"
                className="w-full rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#101010] px-3.5 py-2.5 text-sm text-[#171717] dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#171717] dark:text-neutral-200 mb-1.5">
                Prompt
              </label>
              <textarea
                rows={4}
                required
                maxLength={2000}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="What should CARL GPT do on each run?"
                className="w-full rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#101010] px-3.5 py-2.5 text-sm text-[#171717] dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#171717] dark:text-neutral-200 mb-1.5">
                  Cadence
                </label>
                <select
                  value={schedule}
                  onChange={(e) => setSchedule(e.target.value as ScheduledTask['schedule'])}
                  className="w-full rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#101010] px-3 py-2.5 text-sm text-[#171717] dark:text-white"
                >
                  {SCHEDULES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#171717] dark:text-neutral-200 mb-1.5">
                  Timezone
                </label>
                <input
                  type="text"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#101010] px-3 py-2.5 text-sm text-[#171717] dark:text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-[#171717] dark:text-neutral-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !title.trim() || !prompt.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E53935] hover:bg-[#D32F2F] text-white text-xs font-semibold disabled:opacity-50"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Create Task
              </button>
            </div>
          </form>
        </div>
      )}
    </AppLayout>
  );
}
