import React, { useState, useEffect, useCallback } from 'react';
import { useQueueEvents } from '../hooks/useQueueEvents.js';
import { apiClient } from '../lib/apiClient.js';

/**
 * Public/Waiting Room Display Screen
 * Features:
 * - Live Current Call Banner with room assignment
 * - Real-Time Server-Sent Events (SSE) updates (zero aggressive polling)
 * - Triage-ordered queue list with visual priority badges (🔴 Emergency, 🟡 Urgent, 🟢 Routine)
 * - Erlang-C dynamic wait-time forecast banner
 */
export function WaitingRoomDisplay({ queueId, departmentId, departmentName = 'Cardiology OPD' }) {
  const [queueData, setQueueData] = useState(null);
  const [currentCall, setCurrentCall] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // 1. Fetch full snapshot of queue
  const fetchQueueSnapshot = useCallback(async () => {
    if (!queueId) return;
    try {
      const data = await apiClient(`/v1/queues/${queueId}`);
      setQueueData(data);
      setError(null);
    } catch (err) {
      console.error('Failed to load queue snapshot:', err);
      setError('Unable to load queue status. Retrying...');
    } finally {
      setLoading(false);
    }
  }, [queueId]);

  useEffect(() => {
    fetchQueueSnapshot();
  }, [fetchQueueSnapshot]);

  // 2. Subscribe to real-time events via SSE hook
  const { isConnected } = useQueueEvents(departmentId, {
    onQueueJoined: () => {
      fetchQueueSnapshot();
    },
    onPatientCalled: (event) => {
      setCurrentCall(event);
      fetchQueueSnapshot();
    },
    onStatusTransitioned: () => {
      fetchQueueSnapshot();
    },
  });

  const getPriorityBadge = (priority) => {
    switch (priority) {
      case 'EMERGENCY':
        return { label: 'EMERGENCY', color: '#dc2626', bg: '#fee2e2' };
      case 'URGENT':
        return { label: 'URGENT', color: '#d97706', bg: '#fef3c7' };
      default:
        return { label: 'ROUTINE', color: '#16a34a', bg: '#dcfce7' };
    }
  };

  if (loading) {
    return (
      <div style={styles.container}>
        <div style={styles.header}>
          <h1>{departmentName} — Patient Display Board</h1>
        </div>
        <p style={{ textAlign: 'center', marginTop: 40, fontSize: 20 }}>Loading queue status...</p>
      </div>
    );
  }

  return (
    <div style={styles.container}>
      {/* Top Header */}
      <header style={styles.header}>
        <div>
          <h1 style={{ margin: 0, fontSize: 32 }}>{departmentName}</h1>
          <p style={{ margin: '4px 0 0 0', color: '#64748b' }}>
            Queue Status: <strong>{queueData?.queue?.status || 'OPEN'}</strong> | Active Doctors: <strong>{queueData?.active_doctors ?? 1}</strong>
          </p>
        </div>
        <div style={styles.statusPill(isConnected)}>
          <span style={styles.dot(isConnected)} />
          {isConnected ? 'LIVE (Real-Time)' : 'CONNECTING...'}
        </div>
      </header>

      {error && <div style={styles.errorAlert}>{error}</div>}

      {/* Main Board Grid: Left = Current Call, Right = Upcoming Waiting */}
      <div style={styles.grid}>
        {/* Current Call Hero Card */}
        <div style={styles.nowServingCard}>
          <h2 style={{ fontSize: 22, color: '#475569', marginTop: 0 }}>NOW CALLING</h2>
          {currentCall ? (
            <div style={{ animation: 'fadeIn 0.5s ease-in' }}>
              <div style={styles.tokenHero}>{currentCall.token_display}</div>
              <div style={styles.roomHero}>Proceed to {currentCall.room_number || 'Room 1'}</div>
              <p style={{ color: '#64748b', marginTop: 12 }}>
                Called at: {new Date(currentCall.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          ) : (
            <div style={{ padding: '60px 0', color: '#94a3b8' }}>
              <p style={{ fontSize: 24, margin: 0 }}>Awaiting next consultation call</p>
              <p style={{ fontSize: 16 }}>Please observe the screen for your token</p>
            </div>
          )}

          {/* Dynamic Erlang-C Forecast Banner */}
          {queueData?.estimated_wait && (
            <div style={styles.forecastCard}>
              <h4 style={{ margin: '0 0 6px 0', color: '#0369a1' }}>Estimated Wait Forecast</h4>
              <p style={{ margin: 0, fontSize: 20, fontWeight: 'bold', color: '#0c4a6e' }}>
                ~{queueData.estimated_wait.min_minutes} – {queueData.estimated_wait.max_minutes} minutes
              </p>
              <span style={{ fontSize: 12, color: '#0284c7' }}>
                Updated using Erlang-C dynamic queue modeling
              </span>
            </div>
          )}
        </div>

        {/* Waiting List Column */}
        <div style={styles.waitingColumn}>
          <div style={styles.waitingHeader}>
            <h2 style={{ margin: 0, fontSize: 22 }}>Upcoming Patients ({queueData?.waiting_count || 0})</h2>
          </div>

          <div style={styles.waitingList}>
            {queueData?.waiting_patients?.length === 0 ? (
              <p style={{ textAlign: 'center', color: '#94a3b8', padding: 40 }}>No patients currently waiting.</p>
            ) : (
              queueData?.waiting_patients?.map((patient, index) => {
                const badge = getPriorityBadge(patient.priority);
                return (
                  <div key={patient.entry_id} style={styles.patientRow(index === 0)}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                      <span style={styles.positionBadge}>#{index + 1}</span>
                      <strong style={{ fontSize: 22, fontFamily: 'monospace' }}>{patient.token_display}</strong>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span
                        style={{
                          backgroundColor: badge.bg,
                          color: badge.color,
                          padding: '4px 10px',
                          borderRadius: 9999,
                          fontSize: 12,
                          fontWeight: 'bold',
                        }}
                      >
                        {badge.label}
                      </span>
                      <span style={{ fontSize: 14, color: '#64748b' }}>
                        {new Date(patient.joined_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const styles = {
  container: {
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    backgroundColor: '#f8fafc',
    minHeight: '100vh',
    padding: '24px 32px',
    boxSizing: 'border-box',
    color: '#0f172a',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 20,
    borderBottom: '2px solid #e2e8f0',
  },
  statusPill: (active) => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: 8,
    backgroundColor: active ? '#ecfdf5' : '#fef2f2',
    color: active ? '#047857' : '#b91c1c',
    padding: '6px 14px',
    borderRadius: 9999,
    fontSize: 14,
    fontWeight: 'bold',
  }),
  dot: (active) => ({
    width: 10,
    height: 10,
    borderRadius: '50%',
    backgroundColor: active ? '#10b981' : '#ef4444',
  }),
  errorAlert: {
    backgroundColor: '#fee2e2',
    color: '#991b1b',
    padding: 12,
    borderRadius: 8,
    marginTop: 16,
    textAlign: 'center',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: '1.2fr 1.8fr',
    gap: 32,
    marginTop: 24,
  },
  nowServingCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 32,
    textAlign: 'center',
    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
    border: '2px solid #e2e8f0',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  tokenHero: {
    fontSize: 72,
    fontWeight: '900',
    color: '#1e3a8a',
    letterSpacing: 2,
    margin: '16px 0',
  },
  roomHero: {
    fontSize: 32,
    fontWeight: '700',
    color: '#0284c7',
  },
  forecastCard: {
    backgroundColor: '#f0f9ff',
    border: '1px solid #bae6fd',
    borderRadius: 12,
    padding: 16,
    marginTop: 24,
  },
  waitingColumn: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 24,
    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
    border: '1px solid #e2e8f0',
  },
  waitingHeader: {
    paddingBottom: 16,
    borderBottom: '1px solid #e2e8f0',
  },
  waitingList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    marginTop: 16,
  },
  patientRow: (isNext) => ({
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '14px 18px',
    backgroundColor: isNext ? '#f0fdf4' : '#f8fafc',
    borderRadius: 10,
    border: isNext ? '2px solid #86efac' : '1px solid #e2e8f0',
  }),
  positionBadge: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#64748b',
    width: 28,
  },
};
