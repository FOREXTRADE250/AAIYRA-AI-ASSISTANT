import { Brain, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { MemoryEntry } from '../../types/aaiyra';

interface MemoryViewProps {
  memories: MemoryEntry[];
  memoryEnabled: boolean;
  onToggleMemoryEnabled: (enabled: boolean) => Promise<void>;
  onAddMemory: (category: MemoryEntry['category'], content: string) => Promise<void>;
  onUpdateMemory: (id: string, content: string, approved: boolean) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
}

const CATEGORIES: MemoryEntry['category'][] = [
  'Preference',
  'Project',
  'Reminder',
  'App',
  'Personal',
  'Conversation',
];

export function MemoryView({
  memories,
  memoryEnabled,
  onToggleMemoryEnabled,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onClearAll,
}: MemoryViewProps) {
  const [category, setCategory] = useState<MemoryEntry['category']>('Preference');
  const [content, setContent] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    await onAddMemory(category, content.trim());
    setContent('');
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0D121E] border border-white/10 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">Smart Memory & Personalization</h2>
          <p className="text-sm text-slate-400 mt-1">
            Prince has full control over everything Aaiyra remembers across conversations.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onToggleMemoryEnabled(!memoryEnabled)}
            className={`px-4 py-2 rounded-lg text-xs font-medium border cursor-pointer ${
              memoryEnabled
                ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200'
                : 'bg-[#07090F] border-white/15 text-slate-400'
            }`}
          >
            Memory: {memoryEnabled ? 'Enabled' : 'Paused'}
          </button>
          {memories.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="px-4 py-2 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs text-rose-200 cursor-pointer"
            >
              Clear All
            </button>
          )}
        </div>
      </div>

      <form
        onSubmit={handleAdd}
        className="bg-[#0D121E] border border-white/10 rounded-2xl p-5 flex flex-col sm:flex-row gap-3"
      >
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as MemoryEntry['category'])}
          className="bg-[#07090F] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-200"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Add an approved preference, reminder, or ongoing project..."
          className="flex-1 bg-[#07090F] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-cyan-400 text-[#07090F] text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Save Memory
        </button>
      </form>

      <div className="bg-[#0D121E] border border-white/10 rounded-2xl divide-y divide-white/8">
        {memories.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            <Brain className="w-8 h-8 text-slate-500 mx-auto mb-2" />
            No saved memories yet.
          </div>
        ) : (
          memories.map((m) => (
            <div key={m.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex-1 min-w-[240px]">
                <div className="text-xs text-slate-400">
                  <span className="text-cyan-300 font-medium">{m.category}</span>
                  <span className="mx-1.5">·</span>
                  <span className="tabular-nums">{new Date(m.updatedAt).toLocaleDateString()}</span>
                  <span className="mx-1.5">·</span>
                  <span>{m.approved ? 'Active' : 'Muted'}</span>
                </div>
                {editingId === m.id ? (
                  <div className="mt-2 flex gap-2">
                    <input
                      type="text"
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="flex-1 bg-[#07090F] border border-white/15 rounded-lg px-3 py-1.5 text-sm text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await onUpdateMemory(m.id, editDraft, m.approved);
                        setEditingId(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-cyan-400 text-[#07090F] text-xs font-semibold cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <p className="text-sm text-slate-200 mt-1">{m.content}</p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateMemory(m.id, m.content, !m.approved)}
                  className="px-3 py-1.5 rounded-lg bg-[#07090F] border border-white/10 text-xs text-slate-300 cursor-pointer"
                >
                  {m.approved ? 'Mute' : 'Enable'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(m.id);
                    setEditDraft(m.content);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#07090F] border border-white/10 text-xs text-slate-300 cursor-pointer"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteMemory(m.id)}
                  aria-label="Delete memory"
                  className="p-2 text-slate-500 hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
