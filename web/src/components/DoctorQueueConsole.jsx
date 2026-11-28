import React, { useState, useEffect, useCallback } from 'react';
import { useQueueEvents } from '../hooks/useQueueEvents.js';
import { apiClient } from '../lib/apiClient.js';

/**
 * Doctor Consultation Queue Console (Day 5)
 * Clinical Features:
 * - "Call Next Patient" button (invokes Priority Aging + CAS backend)
 * - Clinical State Transition Guards (START_CONSULTATION, COMPLETE, NO_SHOW, HOLD)
 * - Real-time SSE updates matching department room
 * - Clinical audit timestamp tracking
 */
export function DoctorQueueConsole({ departmentId, roomNumber = 'Room 101' }) {
  const [activeQueue, setActiveQueue] = useState(null);
  const [currentPatient, setCurrentPatient] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);

  // 1. Fetch live queue status
  const refreshQueue = useCallback(async () => {
    try {
      const queues = await apiClient(`/v1/queues?department_id=${departmentId}`);
      if (queues && queues.length > 0) {
        const fullQueue = await apiClient(`/v1/queues/${queues[0].queue_id}`);
        setActiveQueue(fullQueue);
      }
    } catch (err) {
      console.error('Failed to load doctor queue view:', err);
    }
  }, [departmentId]);

  useEffect(() => {
    refreshQueue();
  }, [refreshQueue]);

  // 2. Real-time updates via SSE
  useQueueEvents(departmentId, {
    onQueueJoined: () => refreshQueue(),
    onPatientCalled: (event) => {
      setStatusMessage(`Token ${event.token_display} called to ${event.room_number}`);
      refreshQueue();
    },
    onStatusTransitioned: () => refreshQueue(),
  });

  // 3. Call Next Patient (Priority Aging + CAS)
  const handleCallNext = async () => {
    setActionLoading(true);
    setStatusMessage(null);
    try {
      const response = await apiClient('/v1/queues/call-next', {
        method: 'POST',
        body: {
          department_id: departmentId,
          room_number: roomNumber,
        },
      });

      if (response?.called_patient) {
        setCurrentPatient(response.called_patient);
        setStatusMessage(`Called patient ${response.called_patient.token_display}`);
      } else {
        setStatusMessage('No patients currently waiting in queue.');
      }
      refreshQueue();
    } catch (err) {
      console.error('Failed to call next patient:', err);
      setStatusMessage(`Error: ${err.message || 'Could not call patient'}`);
    } finally {
      setActionLoading(false);
    }
  };

  // 4. Clinical State Transitions
  const handleTransition = async (action) => {
    if (!currentPatient?.entry_id) return;
    setActionLoading(true);
    try {
      const response = await apiClient(`/v1/queues/entries/${currentPatient.entry_id}/transition`, {
        method: 'POST',
        body: { action },
      });

      setStatusMessage(`Ticket ${currentPatient.token_display}: ${action} successful`);
      if (action === 'COMPLETE' || action === 'NO_SHOW') {
        setCurrentPatient(null);
      } else if (response?.entry) {
        setCurrentPatient(response.entry);
      }
      refreshQueue();
    } catch (err) {
      console.error(`Transition ${action} failed:`, err);
      setStatusMessage(`Error: ${err.message || 'Transition rejected'}`);
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div style={consoleStyles.container}>
      <header style={consoleStyles.header}>
        <div>
          <h2 style={{ margin: 0 }}>Doctor Clinical Console</h2>
          <span style={{ color: '#64748b', fontSize: 14 }}>
            Assigned: <strong>{roomNumber}</strong> | Waiting in Queue: <strong>{activeQueue?.waiting_count || 0}</strong>
          </span>
        </div>
        <button
          onClick={handleCallNext}
          disabled={actionLoading || (activeQueue?.waiting_count || 0) === 0}
          style={consoleStyles.callNextBtn(actionLoading || (activeQueue?.waiting_count || 0) === 0)}
        >
          {actionLoading ? 'Processing...' : '📢 Call Next Patient'}
        </button>
      </header>

      {statusMessage && <div style={consoleStyles.notification}>{statusMessage}</div>}

      {/* Active Consultation Panel */}
      <section style={consoleStyles.activePanel}>
        <h3 style={{ margin: '0 0 16px 0', color: '#1e293b' }}>Current Consultation</h3>
        {currentPatient ? (
          <div>
            <div style={consoleStyles.patientInfoCard}>
              <div>
                <span style={{ fontSize: 12, color: '#64748b' }}>TOKEN NUMBER</span>
                <div style={{ fontSize: 36, fontWeight: '900', color: '#0f172a' }}>
                  {currentPatient.token_display}
                </div>
              </div>
              <div>
                <span style={{ fontSize: 12, color: '#64748b' }}>TRIAGE PRIORITY</span>
                <div style={{ fontSize: 18, fontWeight: 'bold', color: '#0369a1' }}>
                  {currentPatient.priority}
                </div>
              </div>
              <div>
                <span style={{ fontSize: 12, color: '#64748b' }}>STATUS</span>
                <div style={{ fontSize: 18, fontWeight: 'bold', color: '#15803d' }}>
                  {currentPatient.status}
                </div>
              </div>
            </div>

            {/* State Transition Actions */}
            <div style={consoleStyles.actionButtonGroup}>
              {currentPatient.status === 'CALLED' && (
                <button
                  onClick={() => handleTransition('START_CONSULTATION')}
                  style={consoleStyles.actionBtn('#2563eb')}
                >
                  ▶️ Start Consultation
                </button>
              )}

              {currentPatient.status === 'IN_CONSULTATION' && (
                <>
                  <button
                    onClick={() => handleTransition('COMPLETE')}
                    style={consoleStyles.actionBtn('#16a34a')}
                  >
                    ✅ Complete Consultation
                  </button>
                  <button
                    onClick={() => handleTransition('HOLD')}
                    style={consoleStyles.actionBtn('#d97706')}
                  >
                    🧪 Send to Lab / Diagnostic Hold
                  </button>
                </>
              )}

              {currentPatient.status === 'CALLED' && (
                <button
                  onClick={() => handleTransition('NO_SHOW')}
                  style={consoleStyles.actionBtn('#dc2626')}
                >
                  ❌ Mark as No-Show
                </button>
              )}

              {currentPatient.status === 'HOLD' && (
                <button
                  onClick={() => handleTransition('START_CONSULTATION')}
                  style={consoleStyles.actionBtn('#2563eb')}
                >
                  🔄 Resume Consultation
                </button>
              )}
            </div>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '32px 0', color: '#94a3b8' }}>
            <p style={{ margin: 0, fontSize: 18 }}>No patient currently in consultation room</p>
            <p style={{ fontSize: 14 }}>Click "Call Next Patient" when ready.</p>
          </div>
        )}
      </section>
    </div>
  );
}

const consoleStyles = {
  container: {
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    padding: 24,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    border: '1px solid #e2e8f0',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 16,
    borderBottom: '1px solid #e2e8f0',
  },
  callNextBtn: (disabled) => ({
    backgroundColor: disabled ? '#94a3b8' : '#2563eb',
    color: '#ffffff',
    border: 'none',
    padding: '10px 20px',
    borderRadius: 8,
    fontWeight: 'bold',
    fontSize: 15,
    cursor: disabled ? 'not-allowed' : 'pointer',
  }),
  notification: {
    backgroundColor: '#eff6ff',
    color: '#1d4ed8',
    padding: '10px 16px',
    borderRadius: 8,
    margin: '16px 0',
    fontSize: 14,
  },
  activePanel: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 20,
    marginTop: 16,
    border: '1px solid #e2e8f0',
  },
  patientInfoCard: {
    display: 'flex',
    justifyContent: 'space-between',
    backgroundColor: '#f1f5f9',
    padding: 16,
    borderRadius: 8,
    marginBottom: 20,
  },
  actionButtonGroup: {
    display: 'flex',
    gap: 12,
    flexWrap: 'wrap',
  },
  actionBtn: (bgColor) => ({
    backgroundColor: bgColor,
    color: '#ffffff',
    border: 'none',
    padding: '10px 18px',
    borderRadius: 8,
    fontWeight: '600',
    cursor: 'pointer',
    fontSize: 14,
  }),
};
