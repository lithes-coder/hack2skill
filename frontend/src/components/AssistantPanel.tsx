import { useState, type FormEvent } from "react";
import { Bot, Send, Sparkles, X } from "lucide-react";
import { apiClient } from "../api/client";
import type {
  AssistantResponse,
  AssistantSuggestedAction,
  NavTab,
  UserRole,
} from "../types";

interface AssistantPanelProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: NavTab;
  selectedFacilityId: string | null;
  selectedMedicineId: string | null;
  actorRole: UserRole;
  onAction: (action: AssistantSuggestedAction) => void;
}

interface ChatItem {
  id: string;
  role: "user" | "assistant";
  text: string;
  response?: AssistantResponse;
}

const QUICK_PROMPTS = [
  "Why is Facility A running out of Medicine X in 4 days?",
  "What if demand spikes 50% at Facility A for Medicine X?",
  "Which batches will expire unused under FEFO?",
  "Explain the top redistribution plan and constraints.",
  "What urgent procurement orders are needed?",
];

export function AssistantPanel({
  isOpen,
  onClose,
  activeTab,
  selectedFacilityId,
  selectedMedicineId,
  actorRole,
  onAction,
}: AssistantPanelProps) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatItem[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "I am the MedSupply AI Decision Assistant. Ask me about stockout risks, FEFO expiry wastage, why a specific donor facility was matched, or run a live what-if demand simulation.",
    },
  ]);

  if (!isOpen) return null;

  const submitQuery = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (trimmed.length < 2 || loading) return;

    const userMsg: ChatItem = {
      id: `u-${Date.now()}`,
      role: "user",
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setError(null);
    setLoading(true);

    try {
      const res = await apiClient.queryAssistant(trimmed, {
        active_tab: activeTab,
        selected_facility_id: selectedFacilityId,
        selected_medicine_id: selectedMedicineId,
        actor_role: actorRole,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: res.answer,
          response: res,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to query assistant.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitQuery(input);
  };

  return (
    <aside
      aria-label="AI Decision Assistant"
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-navy-700 bg-navy-900 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-navy-700 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/20 text-sky-300">
            <Bot className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-100">AI Decision Intelligence</h2>
            <p className="text-xs text-slate-400">
              Context: {activeTab}
              {selectedFacilityId ? ` · ${selectedFacilityId.toUpperCase()}` : ""}
              {selectedMedicineId ? ` · ${selectedMedicineId.toUpperCase()}` : ""}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close AI Decision Assistant"
          className="rounded-lg p-1.5 text-slate-300 hover:bg-navy-800 hover:text-white"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Quick Context Prompts */}
      <div className="border-b border-navy-800 bg-navy-950/60 px-4 py-2.5">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Quick Decision Queries
        </p>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void submitQuery(prompt)}
              className="rounded-full border border-navy-700 bg-navy-800/80 px-2.5 py-1 text-left text-[11px] text-sky-200 transition hover:border-sky-500/60 hover:bg-navy-800"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Chat Transcript */}
      <div
        className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
        aria-live="polite"
        aria-atomic="false"
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`rounded-xl p-3 text-sm ${
              msg.role === "user"
                ? "ml-8 border border-sky-500/40 bg-sky-950/60 text-slate-100"
                : "mr-4 border border-navy-700 bg-navy-800/80 text-slate-200"
            }`}
          >
            <p className="leading-relaxed">{msg.text}</p>

            {msg.response && msg.response.reasoning_bullets.length > 0 && (
              <ul className="mt-2.5 space-y-1 border-t border-navy-700 pt-2 text-xs text-slate-300">
                {msg.response.reasoning_bullets.map((bullet, idx) => (
                  <li key={idx} className="flex gap-1.5">
                    <span className="text-sky-400" aria-hidden="true">
                      •
                    </span>
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            )}

            {msg.response?.impact_summary && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {Object.entries(msg.response.impact_summary).map(([key, val]) => (
                  <span
                    key={key}
                    className="rounded-md border border-navy-700 bg-navy-950/70 px-2 py-0.5 text-[11px] text-emerald-200"
                  >
                    {key.replace(/_/g, " ")}: <strong>{String(val)}</strong>
                  </span>
                ))}
              </div>
            )}

            {msg.response && msg.response.suggested_actions.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {msg.response.suggested_actions.map((act, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onAction(act)}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-500"
                  >
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    <span>{act.label}</span>
                  </button>
                ))}
              </div>
            )}

            {msg.response && (
              <p className="mt-2 text-[10px] text-slate-400">
                Source: {msg.response.powered_by}
              </p>
            )}
          </div>
        ))}

        {loading && (
          <p className="text-xs text-sky-300">Analyzing live supply-chain state...</p>
        )}
        {error && (
          <p role="alert" className="rounded-lg border border-rose-500/50 bg-rose-950/70 p-2 text-xs text-rose-200">
            {error}
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="border-t border-navy-700 p-3">
        <label htmlFor="assistant-query-input" className="sr-only">
          Ask MedSupply AI a question
        </label>
        <div className="flex gap-2">
          <input
            id="assistant-query-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask why, or simulate +40% spike..."
            className="flex-1 rounded-lg border border-navy-700 bg-navy-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-400 focus:border-sky-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || input.trim().length < 2}
            aria-label="Send assistant query"
            className="inline-flex items-center justify-center rounded-lg bg-sky-600 px-3 py-2 text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </form>
    </aside>
  );
}
