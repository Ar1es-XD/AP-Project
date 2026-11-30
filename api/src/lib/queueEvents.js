/**
 * Real-time event broadcasting manager for OPD Queue updates using Server-Sent Events (SSE).
 * Scopes connections per department so waiting room monitors receive relevant updates.
 */

// Map of departmentId -> Set of active Express res objects
const subscribers = new Map();

/**
 * Register a client to receive SSE updates for a specific department.
 *
 * @param {string} departmentId
 * @param {import('express').Response} res
 */
export function addSubscriber(departmentId, res) {
  if (!subscribers.has(departmentId)) {
    subscribers.set(departmentId, new Set());
  }
  subscribers.get(departmentId).add(res);

  // Remove subscriber when connection closes
  res.on('close', () => {
    const clients = subscribers.get(departmentId);
    if (clients) {
      clients.delete(res);
      if (clients.size === 0) {
        subscribers.delete(departmentId);
      }
    }
  });
}

/**
 * Broadcast an event to all clients listening to a specific department.
 *
 * @param {string} departmentId
 * @param {string} eventType e.g., 'QUEUE_UPDATED', 'PATIENT_CALLED', 'CONSULTATION_STARTED'
 * @param {Object} data Payload to send
 */
export function broadcastQueueEvent(departmentId, eventType, data) {
  const clients = subscribers.get(departmentId);
  if (!clients || clients.size === 0) return;

  const payload = `event: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`;

  for (const client of clients) {
    client.write(payload);
  }
}

/**
 * Periodic keep-alive ping to prevent proxy/browser timeout (every 30 seconds).
 */
setInterval(() => {
  for (const clients of subscribers.values()) {
    for (const client of clients) {
      client.write(': keepalive\n\n');
    }
  }
}, 30000).unref();