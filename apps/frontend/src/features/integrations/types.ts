export type Subscription = {
  id: string;
  name: string;
  url: string;
  eventTypes: string[];
  enabled: boolean;
  createdAt: string;
};

export type Delivery = {
  delivery: {
    id: string;
    status: string;
    attempts: number;
    responseStatus?: number | null;
    lastError?: string | null;
    deliveredAt?: string | null;
    createdAt: string;
  };
  eventType: string;
  occurredAt: string;
};

export type Connection = {
  id: string;
  provider: "hubspot" | "zendesk";
  name: string;
  config: { subdomain?: string; email?: string };
  enabled: boolean;
  status: string;
  credentialsConfigured: boolean;
  lastTestedAt?: string | null;
  lastError?: string | null;
};

export type SyncRule = {
  id: string;
  connectionId: string;
  eventType: string;
  action: string;
  enabled: boolean;
  createdAt: string;
};

export type SyncExecution = {
  id: string;
  ruleId: string;
  eventKey: string;
  entityId: string;
  status: string;
  externalId?: string | null;
  error?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SyncAudit = {
  id: string;
  action: string;
  actorName: string | null;
  actorUserId: string | null;
  createdAt: string;
  metadata: { externalTicketId?: string } | null;
};

export type SyncMode = "create" | "update";
