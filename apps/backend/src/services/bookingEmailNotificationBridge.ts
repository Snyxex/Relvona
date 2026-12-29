import { domainEventBus } from "./domainEventBus.js";
import { MailServerService } from "./mailServerService.js";
import { logger } from "../observability/logger.js";

let registered = false;

export function registerBookingEmailNotificationBridge() {
  if (registered) return;
  registered = true;

  domainEventBus.subscribe("booking.created", async (event) => {
    const bookingId = typeof event.payload.bookingId === "string" ? event.payload.bookingId : "";
    if (!bookingId) return;
    try {
      await MailServerService.sendBookingConfirmation(event.organizationId, bookingId);
    } catch (error) {
      await MailServerService.recordBookingEmailFailure(event.organizationId, bookingId).catch(() => undefined);
      logger.error("booking.confirmation_email_failed", {
        organizationId: event.organizationId,
        bookingId,
        error: (error as Error).message,
      });
    }
  });
}
