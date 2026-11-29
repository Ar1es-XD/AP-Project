import { EventEmitter } from 'node:events';

/**
 * Domain Event Bus singleton for in-process decoupled events.
 * Used for triggering asynchronous side-effects (e.g. audit logging, telemetry, notifications).
 */
class DomainEventBus extends EventEmitter {
  constructor() {
    super();
    this.setMaxListeners(50);
  }
}

export const eventBus = new DomainEventBus();

export const DOMAIN_EVENTS = Object.freeze({
  AUTH_LOGIN_SUCCESS: 'auth:login_success',
  AUTH_LOGIN_FAILED: 'auth:login_failed',
  AUTH_LOCKOUT: 'auth:lockout',
  AUTH_LOGOUT: 'auth:logout',
  PATIENT_REGISTERED: 'patient:registered',
  PATIENT_SEARCHED: 'patient:searched',
  REFERRAL_DISPATCHED: 'referral:dispatched',
  REFERRAL_STATUS_CHANGED: 'referral:status_changed',
});

/**
 * Helper to emit a typed domain event with timestamp and payload.
 */
export function emitDomainEvent(eventName, payload = {}) {
  const eventData = {
    event: eventName,
    timestamp: new Date().toISOString(),
    ...payload,
  };
  eventBus.emit(eventName, eventData);
  return eventData;
}
