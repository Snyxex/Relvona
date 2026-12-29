"use client";

import type { QueryClient } from "@tanstack/react-query";
import { type FormEvent, type MutableRefObject, useRef, useState } from "react";
import type {
  InboxConversation,
  InboxHandoff,
  InboxMessage,
  InboxSuggestion,
  InboxTimelineEvent,
} from "@/components/dashboard-tabs/conversations-workspace";
import { invalidateWorkspaceDomain } from "@/features/workspace/queries";
import { api } from "@/lib/api";

interface UseInboxActionsParams {
  activeOrgIdRef: MutableRefObject<string | undefined>;
  preferredLanguage: string;
  queryClient: QueryClient;
  showNotify: (msg: string) => void;
  setAgentPresence: (status: string) => void;
  setPresenceLoaded: (loaded: boolean) => void;
}

export function useInboxActions({
  activeOrgIdRef,
  preferredLanguage,
  queryClient,
  showNotify,
  setAgentPresence,
  setPresenceLoaded,
}: UseInboxActionsParams) {
  const [selectedConv, setSelectedConv] = useState<InboxConversation | null>(
    null,
  );
  const [convMessages, setConvMessages] = useState<InboxMessage[]>([]);
  const [agentMsgInput, setAgentMsgInput] = useState("");
  const [internalNoteInput, setInternalNoteInput] = useState("");
  const [inboxTimeline, setInboxTimeline] = useState<InboxTimelineEvent[]>([]);
  const [inboxHandoff, setInboxHandoff] = useState<InboxHandoff | null>(null);
  const [suggestion, setSuggestion] = useState<InboxSuggestion | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [translations, setTranslations] = useState<Record<string, string>>({});

  const selectedConversationId = useRef<string | undefined>(undefined);
  const conversationDetailRequestId = useRef(0);
  const suggestionRequestId = useRef(0);
  selectedConversationId.current = selectedConv?.id;

  const resetInboxSelection = () => {
    conversationDetailRequestId.current += 1;
    suggestionRequestId.current += 1;
    selectedConversationId.current = undefined;
    setSelectedConv(null);
    setConvMessages([]);
    setInboxTimeline([]);
    setInboxHandoff(null);
    setSuggestion(null);
    setSuggesting(false);
    setTranslations({});
    setAgentMsgInput("");
    setInternalNoteInput("");
  };

  const handleSelectConversation = async (conv: InboxConversation) => {
    const organizationId = activeOrgIdRef.current;
    if (
      !organizationId ||
      (conv.organizationId && conv.organizationId !== organizationId)
    ) {
      return;
    }
    const requestId = ++conversationDetailRequestId.current;
    const changedConversation = selectedConversationId.current !== conv.id;
    selectedConversationId.current = conv.id;
    setSelectedConv(conv);
    if (changedConversation) {
      suggestionRequestId.current += 1;
      setConvMessages([]);
      setInboxTimeline([]);
      setInboxHandoff(null);
      setSuggestion(null);
      setSuggesting(false);
      setTranslations({});
      setAgentMsgInput("");
      setInternalNoteInput("");
    }
    const valid = () =>
      conversationDetailRequestId.current === requestId &&
      activeOrgIdRef.current === organizationId &&
      selectedConversationId.current === conv.id;
    try {
      const [messages, timeline, handoff] = await Promise.all([
        api.get(`/conversations/${conv.id}/messages`),
        api.get(`/conversations/${conv.id}/timeline`),
        api.get(`/conversations/${conv.id}/handoff`).catch(() => null),
      ]);
      if (!valid()) return;
      setConvMessages((current) => {
        const latest = new Map<string, InboxMessage>();
        for (const message of messages.data) {
          if (message.conversationId === conv.id)
            latest.set(message.id, message);
        }
        if (!changedConversation) {
          for (const message of current) {
            if (message.conversationId === conv.id)
              latest.set(message.id, message);
          }
        }
        return [...latest.values()].sort(
          (a, b) =>
            a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
        );
      });
      setInboxTimeline(timeline.data);
      setInboxHandoff(handoff?.data || null);
    } catch {
      if (valid())
        showNotify("Unterhaltungsdetails konnten nicht geladen werden.");
    }
  };

  const handleSuggestReply = async () => {
    if (!selectedConv || suggesting) return;
    const conversationId = selectedConv.id;
    const organizationId = activeOrgIdRef.current;
    const requestId = ++suggestionRequestId.current;
    setSuggesting(true);
    setSuggestion(null);
    const valid = () =>
      suggestionRequestId.current === requestId &&
      selectedConversationId.current === conversationId &&
      activeOrgIdRef.current === organizationId;
    try {
      const { data } = await api.post(
        `/conversations/${conversationId}/suggested-reply`,
      );
      if (!valid()) return;
      setSuggestion({
        conversationId,
        content: typeof data.content === "string" ? data.content : "",
        sources: Array.isArray(data.sources)
          ? data.sources.filter(
              (v: unknown): v is string => typeof v === "string",
            )
          : [],
      });
    } catch {
      if (valid()) showNotify("Antwortvorschlag konnte nicht erstellt werden.");
    } finally {
      if (valid()) setSuggesting(false);
    }
  };

  const handleInboxAction = async (
    path: string,
    body?: Record<string, unknown>,
  ) => {
    if (!selectedConv) return;
    const selected = selectedConv;
    const organizationId = activeOrgIdRef.current;
    const isCurrent = () =>
      selectedConversationId.current === selected.id &&
      activeOrgIdRef.current === organizationId;
    try {
      const result = await api.put(
        `/conversations/${selected.id}/${path}`,
        body,
      );
      if (!isCurrent()) return;
      const updated = { ...selected, ...(result.data || {}) };
      setSelectedConv(updated);
      await handleSelectConversation(updated);
      if (isCurrent()) {
        await invalidateWorkspaceDomain(
          queryClient,
          organizationId,
          "conversations",
        );
      }
    } catch (err: any) {
      if (isCurrent()) {
        showNotify(
          err.response?.data?.error || "Aktion konnte nicht ausgeführt werden.",
        );
      }
    }
  };

  const handleToggleConversationTag = async (tag: {
    id: string;
    name: string;
  }) => {
    if (!selectedConv) return;
    const selected = selectedConv;
    const organizationId = activeOrgIdRef.current;
    const current = () =>
      activeOrgIdRef.current === organizationId &&
      selectedConversationId.current === selected.id;
    const existing = selected.tags || [];
    const nextTags = existing.some((item: { id: string }) => item.id === tag.id)
      ? existing.filter((item: { id: string }) => item.id !== tag.id)
      : [...existing, tag];
    try {
      await api.put(`/conversations/${selected.id}/tags`, {
        tagIds: nextTags.map((item: { id: string }) => item.id),
      });
      if (!current()) return;
      const updated = { ...selected, tags: nextTags };
      setSelectedConv(updated);
      await handleSelectConversation(updated);
      if (current()) {
        await invalidateWorkspaceDomain(
          queryClient,
          organizationId,
          "conversations",
        );
      }
    } catch (err: any) {
      if (current()) {
        showNotify(
          err.response?.data?.error ||
            "Tags konnten nicht aktualisiert werden.",
        );
      }
    }
  };

  const handlePresenceChange = async (status: string) => {
    if (!["ONLINE", "AWAY", "OFFLINE"].includes(status)) return;
    const organizationId = activeOrgIdRef.current;
    try {
      await api.put("/conversations/meta/presence", { status });
      if (activeOrgIdRef.current !== organizationId) return;
      setAgentPresence(status);
      setPresenceLoaded(true);
      showNotify(`Präsenzstatus: ${status}`);
    } catch (err: any) {
      if (activeOrgIdRef.current === organizationId) {
        showNotify(
          err.response?.data?.error ||
            "Präsenzstatus konnte nicht gespeichert werden.",
        );
      }
    }
  };

  const handleAddInternalNote = async () => {
    if (!selectedConv || !internalNoteInput.trim()) return;
    const conversationId = selectedConv.id;
    const organizationId = activeOrgIdRef.current;
    const content = internalNoteInput.trim();
    const current = () =>
      selectedConversationId.current === conversationId &&
      activeOrgIdRef.current === organizationId;
    try {
      const { data } = await api.post(
        `/conversations/${conversationId}/internal-notes`,
        { content },
      );
      if (!current()) return;
      setConvMessages((messages) =>
        messages.some((m) => m.id === data.id) ? messages : [...messages, data],
      );
      setInternalNoteInput((value) => (value === content ? "" : value));
      showNotify("Interne Notiz gespeichert.");
    } catch (err: any) {
      if (current()) {
        showNotify(
          err.response?.data?.error || "Notiz konnte nicht gespeichert werden.",
        );
      }
    }
  };

  const handleTranslateMessage = async (message: { id: string }) => {
    if (!selectedConv || translations[message.id]) return;
    const conversationId = selectedConv.id;
    const organizationId = activeOrgIdRef.current;
    const targetLanguage = preferredLanguage;
    try {
      const { data } = await api.post(
        `/conversations/${conversationId}/messages/${message.id}/translation`,
        { targetLanguage },
      );
      if (
        selectedConversationId.current !== conversationId ||
        activeOrgIdRef.current !== organizationId
      ) {
        return;
      }
      setTranslations((current) => ({
        ...current,
        [message.id]: data.translatedContent,
      }));
    } catch (err: any) {
      if (
        selectedConversationId.current === conversationId &&
        activeOrgIdRef.current === organizationId
      ) {
        showNotify(err.response?.data?.error || "Übersetzung fehlgeschlagen.");
      }
    }
  };

  const handleSendAgentMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedConv || !agentMsgInput.trim()) return;
    const conversationId = selectedConv.id;
    const organizationId = activeOrgIdRef.current;
    const content = agentMsgInput.trim();
    const current = () =>
      selectedConversationId.current === conversationId &&
      activeOrgIdRef.current === organizationId;
    try {
      const { data } = await api.post(
        `/conversations/${conversationId}/messages`,
        { content },
      );
      if (!current()) return;
      setConvMessages((messages) =>
        messages.some((message) => message.id === data.id)
          ? messages
          : [...messages, data],
      );
      setAgentMsgInput((value) => (value === content ? "" : value));
      showNotify("Antwort an Kunden gesendet.");
    } catch (err: any) {
      if (current()) {
        showNotify(
          err.response?.data?.error || "Antwort konnte nicht gesendet werden.",
        );
      }
    }
  };

  const handleResolveConversation = async (convId: string) => {
    const organizationId = activeOrgIdRef.current;
    try {
      await api.post(`/conversations/${convId}/resolve`);
      if (activeOrgIdRef.current !== organizationId) return;
      showNotify("Unterhaltung gelöst.");
      await invalidateWorkspaceDomain(
        queryClient,
        organizationId,
        "conversations",
      );
    } catch (err: any) {
      if (activeOrgIdRef.current === organizationId) {
        showNotify(
          err.response?.data?.error ||
            "Unterhaltung konnte nicht gelöst werden.",
        );
      }
    }
  };

  return {
    selectedConv,
    convMessages,
    setConvMessages,
    agentMsgInput,
    setAgentMsgInput,
    internalNoteInput,
    setInternalNoteInput,
    inboxTimeline,
    inboxHandoff,
    suggestion,
    setSuggestion,
    suggesting,
    translations,
    selectedConversationId,
    resetInboxSelection,
    handleSelectConversation,
    handleSuggestReply,
    handleInboxAction,
    handleToggleConversationTag,
    handlePresenceChange,
    handleAddInternalNote,
    handleTranslateMessage,
    handleSendAgentMessage,
    handleResolveConversation,
  };
}
