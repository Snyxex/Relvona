import { z } from "zod";
import {
  ORGANIZATION_PERMISSIONS,
  PLATFORM_PERMISSIONS,
  PLATFORM_ROLES,
} from "./rbac.js";

export const ConversationStatusSchema = z.enum([
  "open",
  "waiting",
  "resolved",
  "closed",
]);
export type ConversationStatus = z.infer<typeof ConversationStatusSchema>;

export const TicketStatusSchema = z.enum([
  "open",
  "in_progress",
  "waiting",
  "resolved",
  "closed",
]);
export type TicketStatus = z.infer<typeof TicketStatusSchema>;

export const TicketPrioritySchema = z.enum(["low", "medium", "high", "urgent"]);
export type TicketPriority = z.infer<typeof TicketPrioritySchema>;

export const ConversationPatchSchema = z.object({
  status: ConversationStatusSchema.optional(),
  priority: TicketPrioritySchema.optional(),
  assignedUserId: z.string().uuid().nullable().optional(),
  aiEnabled: z.boolean().optional(),
  teamId: z.string().uuid().nullable().optional(),
});
export type ConversationPatchInput = z.infer<typeof ConversationPatchSchema>;

export const TicketStatusUpdateSchema = z.object({
  status: TicketStatusSchema,
  priority: TicketPrioritySchema.optional(),
  assignedUserId: z.string().uuid().nullable().optional(),
  teamId: z.string().uuid().nullable().optional(),
});
export type TicketStatusUpdateInput = z.infer<typeof TicketStatusUpdateSchema>;

export const WorkspaceMembershipSummarySchema = z.object({
  organizationId: z.string().uuid(),
  organizationName: z.string(),
  role: z.string(),
  permissions: z.array(z.enum(ORGANIZATION_PERMISSIONS)).optional(),
});
export type WorkspaceMembershipSummary = z.infer<
  typeof WorkspaceMembershipSummarySchema
>;

export const WorkspaceUserSummarySchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string().nullable().optional(),
  role: z.string().optional(),
  organizationId: z.string().uuid().nullable().optional(),
  platformRole: z.enum(PLATFORM_ROLES).nullable().optional(),
  platformPermissions: z.array(z.enum(PLATFORM_PERMISSIONS)).optional(),
  permissions: z.array(z.enum(ORGANIZATION_PERMISSIONS)).optional(),
});
export type WorkspaceUserSummary = z.infer<typeof WorkspaceUserSummarySchema>;

export const OverviewTimelinePointSchema = z.object({
  date: z.string(),
  conversations: z.number(),
  resolved: z.number().optional(),
  tickets: z.number().optional(),
});
export type OverviewTimelinePoint = z.infer<typeof OverviewTimelinePointSchema>;
