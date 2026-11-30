import { useEffect, useRef, useState } from 'react';

const API_BASE_URL = import.meta.env?.VITE_API_URL || 'http://localhost:4000/api/v1';

/**
 * Custom React Hook to subscribe to real-time OPD Queue Server-Sent Events (SSE).
 *
 * @param {string} departmentId - UUID of the department
 * @param {Object} callbacks - Event callback handlers
 * @param {Function} [callbacks.onQueueJoined] - Triggered when a new patient joins
 * @param {Function} [callbacks.onPatientCalled] - Triggered when a doctor calls a patient
 * @param {Function} [callbacks.onStatusTransitioned] - Triggered on clinical status change
 * @returns {{ isConnected: boolean, lastEvent: Object|null }}
 */
export function useQueueEvents(departmentId, { onQueueJoined, onPatientCalled, onStatusTransitioned } = {}) {
  const [isConnected, setIsConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState(null);
  const eventSourceRef = useRef(null);

  useEffect(() => {
    if (!departmentId) return;

    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    const url = `${API_BASE_URL}/queues/events?department_id=${encodeURIComponent(departmentId)}${
      token ? `&token=${encodeURIComponent(token)}` : ''
    }`;

    const es = new EventSource(url);
    eventSourceRef.current = es;

    es.addEventListener('CONNECTED', (e) => {
      setIsConnected(true);
      const data = JSON.parse(e.data || '{}');
      setLastEvent({ type: 'CONNECTED', data });
    });

    es.addEventListener('QUEUE_JOINED', (e) => {
      const data = JSON.parse(e.data || '{}');
      setLastEvent({ type: 'QUEUE_JOINED', data });
      if (onQueueJoined) onQueueJoined(data);
    });

    es.addEventListener('PATIENT_CALLED', (e) => {
      const data = JSON.parse(e.data || '{}');
      setLastEvent({ type: 'PATIENT_CALLED', data });
      if (onPatientCalled) onPatientCalled(data);
    });

    es.addEventListener('STATUS_TRANSITIONED', (e) => {
      const data = JSON.parse(e.data || '{}');
      setLastEvent({ type: 'STATUS_TRANSITIONED', data });
      if (onStatusTransitioned) onStatusTransitioned(data);
    });

    es.onerror = () => {
      setIsConnected(false);
    };

    return () => {
      es.close();
      setIsConnected(false);
    };
  }, [departmentId, onQueueJoined, onPatientCalled, onStatusTransitioned]);

  return { isConnected, lastEvent };
}