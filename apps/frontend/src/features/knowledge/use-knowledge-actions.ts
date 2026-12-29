"use client";

import type { QueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { invalidateWorkspaceDomain } from "@/features/workspace/queries";
import { api } from "@/lib/api";

interface UseKnowledgeActionsParams {
  organizationId: string | undefined;
  queryClient: QueryClient;
  showNotify: (msg: string) => void;
}

export function useKnowledgeActions({
  organizationId,
  queryClient,
  showNotify,
}: UseKnowledgeActionsParams) {
  const [newKbName, setNewKbName] = useState("");
  const [selectedKbId, setSelectedKbId] = useState("");
  const [docTitle, setDocTitle] = useState("");
  const [docContent, setDocContent] = useState("");
  const [docType, setDocType] = useState<"document" | "faq">("document");
  const [docCategory, setDocCategory] = useState("");
  const [docLanguage, setDocLanguage] = useState("de");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [crawlUrl, setCrawlUrl] = useState("");
  const [loading, setLoading] = useState(false);

  const resetKnowledgeInputs = () => {
    setSelectedKbId("");
    setPdfFile(null);
    setDocTitle("");
    setDocContent("");
    setCrawlUrl("");
  };

  const handleCreateKnowledgeBase = async (e: FormEvent) => {
    e.preventDefault();
    if (!newKbName) return;
    try {
      const res = await api.post("/knowledge/bases", { name: newKbName });
      setSelectedKbId(res.data.id);
      setNewKbName("");
      await invalidateWorkspaceDomain(queryClient, organizationId, "knowledge");
      showNotify("Knowledge Base created!");
    } catch (err: any) {
      showNotify(
        err.response?.data?.error || "Failed to create knowledge base",
      );
    }
  };

  const handleCreateCrawlerKnowledgeBase = async () => {
    setLoading(true);
    try {
      const res = await api.post("/knowledge/bases", {
        name: "Website-Wissensdatenbank",
        description: "Automatisch für Website-Crawls angelegt.",
      });
      setSelectedKbId(res.data.id);
      await invalidateWorkspaceDomain(queryClient, organizationId, "knowledge");
      showNotify("Wissensdatenbank erstellt und für den Crawl ausgewählt.");
    } catch (err: any) {
      showNotify(
        err.response?.data?.error ||
          "Wissensdatenbank konnte nicht erstellt werden",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleAddTextDocument = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedKbId || !docTitle || !docContent) return;
    setLoading(true);
    try {
      await api.post("/knowledge/text", {
        knowledgeBaseId: selectedKbId,
        title: docTitle,
        type: docType,
        category: docCategory,
        language: docLanguage,
        content: docContent,
      });
      setDocTitle("");
      setDocContent("");
      showNotify("Dokument gespeichert. Verarbeitung wurde vorgemerkt.");
      await invalidateWorkspaceDomain(queryClient, organizationId, "knowledge");
    } catch (err: any) {
      showNotify(err.response?.data?.error || "Ingestion failed");
    } finally {
      setLoading(false);
    }
  };

  const handleUploadPdf = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedKbId || !pdfFile) return;
    setLoading(true);
    const formData = new FormData();
    formData.append("file", pdfFile);
    formData.append("knowledgeBaseId", selectedKbId);
    formData.append("title", docTitle || pdfFile.name);

    try {
      await api.post("/knowledge/pdf", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setPdfFile(null);
      setDocTitle("");
      showNotify("PDF gespeichert. Verarbeitung wurde vorgemerkt.");
      await invalidateWorkspaceDomain(queryClient, organizationId, "knowledge");
    } catch (err: any) {
      showNotify(err.response?.data?.error || "PDF Upload failed");
    } finally {
      setLoading(false);
    }
  };

  const handleCrawlWebsite = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedKbId) {
      showNotify("Erstelle oder wähle zuerst eine Wissensdatenbank aus.");
      return;
    }
    if (!crawlUrl) return;
    setLoading(true);
    try {
      await api.post("/knowledge/crawl", {
        knowledgeBaseId: selectedKbId,
        targetUrl: crawlUrl,
      });
      setCrawlUrl("");
      showNotify("Website-Crawl wurde vorgemerkt.");
      await invalidateWorkspaceDomain(queryClient, organizationId, "knowledge");
    } catch (err: any) {
      showNotify(err.response?.data?.error || "Crawl request failed");
    } finally {
      setLoading(false);
    }
  };

  return {
    newKbName,
    setNewKbName,
    selectedKbId,
    setSelectedKbId,
    docTitle,
    setDocTitle,
    docContent,
    setDocContent,
    docType,
    setDocType,
    docCategory,
    setDocCategory,
    docLanguage,
    setDocLanguage,
    pdfFile,
    setPdfFile,
    crawlUrl,
    setCrawlUrl,
    loading,
    resetKnowledgeInputs,
    handleCreateKnowledgeBase,
    handleCreateCrawlerKnowledgeBase,
    handleAddTextDocument,
    handleUploadPdf,
    handleCrawlWebsite,
  };
}
