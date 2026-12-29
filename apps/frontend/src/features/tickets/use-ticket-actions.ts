"use client";

import type { QueryClient } from "@tanstack/react-query";
import { type FormEvent, type MutableRefObject, useRef, useState } from "react";
import type { InboxConversation } from "@/components/dashboard-tabs/conversations-workspace";
import {
  invalidateWorkspaceDomain,
  workspaceKeys,
} from "@/features/workspace/queries";
import { api } from "@/lib/api";
import type { DashboardTab } from "@/lib/dashboard-navigation";

interface UseTicketActionsParams {
  activeOrgIdRef: MutableRefObject<string | undefined>;
  queryClient: QueryClient;
  currentUser: unknown;
  showNotify: (msg: string) => void;
  setActiveTab: (tab: DashboardTab, queryString?: string) => void;
  onSelectConversation: (conv: InboxConversation) => Promise<void>;
}

export function useTicketActions({
  activeOrgIdRef,
  queryClient,
  currentUser,
  showNotify,
  setActiveTab,
  onSelectConversation,
}: UseTicketActionsParams) {
  const [selectedTicket, setSelectedTicket] = useState<any>(null);
  const [ticketCommentsList, setTicketCommentsList] = useState<any[]>([]);
  const [commentInput, setCommentInput] = useState("");
  const ticketDetailRequestId = useRef(0);

  const resetTicketState = () => {
    ticketDetailRequestId.current += 1;
    setSelectedTicket(null);
    setTicketCommentsList([]);
    setCommentInput("");
  };

  const handleSelectTicket = async (ticket: { id: string }) => {
    const organizationId = activeOrgIdRef.current;
    const requestId = ++ticketDetailRequestId.current;
    setSelectedTicket(ticket);
    setTicketCommentsList([]);
    try {
      const res = await api.get(`/tickets/${ticket.id}/comments`);
      if (
        ticketDetailRequestId.current === requestId &&
        activeOrgIdRef.current === organizationId
      ) {
        setTicketCommentsList(res.data);
      }
    } catch (err) {
      if (
        ticketDetailRequestId.current === requestId &&
        activeOrgIdRef.current === organizationId
      ) {
        console.error("Failed to load ticket comments", err);
      }
    }
  };

  const handleTicketStatusChange = async (status: string) => {
    if (!selectedTicket) return;
    const orgId = activeOrgIdRef.current;
    try {
      const res = await api.put(`/tickets/${selectedTicket.id}`, { status });
      setSelectedTicket(res.data);
      queryClient.setQueryData(
        workspaceKeys.tickets(orgId),
        (current: any[] | undefined) =>
          (current ?? []).map((ticket) =>
            ticket.id === res.data.id ? { ...ticket, ...res.data } : ticket,
          ),
      );
      await invalidateWorkspaceDomain(queryClient, orgId, "overview");
      showNotify(`Ticket #${res.data.ticketNumber} updated`);
    } catch (err: any) {
      showNotify(err.response?.data?.error || "Failed to update ticket");
    }
  };

  const handleAddTicketComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !commentInput.trim()) return;
    try {
      const res = await api.post(`/tickets/${selectedTicket.id}/comments`, {
        content: commentInput.trim(),
        isInternal: true,
      });
      setTicketCommentsList((current) => [
        ...current,
        { ...res.data, author: currentUser },
      ]);
      setCommentInput("");
      showNotify("Interne Notiz hinzugefügt");
    } catch (err: any) {
      showNotify(
        err.response?.data?.error ||
          "Kommentar konnte nicht gespeichert werden",
      );
    }
  };

  const handleOpenTicketConversation = async () => {
    if (!selectedTicket?.conversationId) {
      showNotify("Diesem Ticket ist keine Unterhaltung zugeordnet.");
      return;
    }
    const organizationId = activeOrgIdRef.current;
    const conversationId = selectedTicket.conversationId;
    try {
      const { data } = await api.get("/conversations");
      if (activeOrgIdRef.current !== organizationId) return;
      const conversation = data.find(
        (item: { id: string }) => item.id === conversationId,
      );
      if (!conversation) {
        showNotify("Die zugehörige Unterhaltung ist nicht mehr verfügbar.");
        return;
      }
      setActiveTab("conversations", `?conversation=${conversationId}`);
      await onSelectConversation(conversation);
    } catch (err: any) {
      if (activeOrgIdRef.current === organizationId) {
        showNotify(
          err.response?.data?.error ||
            "Unterhaltung konnte nicht geladen werden.",
        );
      }
    }
  };

  return {
    selectedTicket,
    ticketCommentsList,
    commentInput,
    setCommentInput,
    resetTicketState,
    handleSelectTicket,
    handleTicketStatusChange,
    handleAddTicketComment,
    handleOpenTicketConversation,
  };
}
