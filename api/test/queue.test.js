import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { joinQueueSchema } from '../src/middleware/queueValidation.js';
import { getWaitTimeEstimation } from '../src/services/analytics.service.js';
import { addSubscriber, broadcastQueueEvent } from '../src/lib/queueEvents.js';

describe('OPD Queue Unit Tests (Person B - Day 3)', () => {

  // Test 1: Zod Schema Validation
  describe('Queue Input Validation', () => {
    // Valid RFC 4122 UUIDs (version 4)
    const validDeptId = 'c7a8b9e0-3d21-4f56-8a90-123456789abc';
    const validPatientId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';

    it('should validate a correct queue join payload', () => {
      const validPayload = {
        department_id: validDeptId,
        patient_id: validPatientId,
        priority: 'URGENT',
      };

      const result = joinQueueSchema.safeParse(validPayload);
      assert.equal(result.success, true);
      assert.equal(result.data.priority, 'URGENT');
    });

    it('should default priority to ROUTINE when omitted', () => {
      const payloadWithoutPriority = {
        department_id: validDeptId,
        patient_id: validPatientId,
      };

      const result = joinQueueSchema.safeParse(payloadWithoutPriority);
      assert.equal(result.success, true);
      assert.equal(result.data.priority, 'ROUTINE');
    });

    it('should reject non-UUID department_id or patient_id', () => {
      const invalidPayload = {
        department_id: 'not-a-valid-uuid',
        patient_id: '12345',
        priority: 'ROUTINE',
      };

      const result = joinQueueSchema.safeParse(invalidPayload);
      assert.equal(result.success, false);
      const issues = result.error.issues || result.error.errors;
      assert.equal(issues.length >= 2, true);
    });

    it('should reject invalid priority values', () => {
      const invalidPriorityPayload = {
        department_id: validDeptId,
        patient_id: validPatientId,
        priority: 'SUPER_HIGH', // Invalid priority enum
      };

      const result = joinQueueSchema.safeParse(invalidPriorityPayload);
      assert.equal(result.success, false);
    });
  });

  // Test 2: Priority Aging Logic Verification
  describe('Priority Aging Formula Calculation', () => {
    function computePriorityScore(priority, waitMinutes, bumpCount = 0) {
      let baseWeight;
      switch (priority) {
        case 'EMERGENCY': baseWeight = 0; break;
        case 'URGENT': baseWeight = 60; break;
        case 'ROUTINE': baseWeight = 120; break;
        default: baseWeight = 120;
      }
      return baseWeight - (waitMinutes * 1.0) - (bumpCount * 30.0);
    }

    it('should prioritize newly arrived EMERGENCY over newly arrived ROUTINE', () => {
      const emergencyScore = computePriorityScore('EMERGENCY', 0); // 0
      const routineScore = computePriorityScore('ROUTINE', 0);     // 120

      // Lower score = higher priority
      assert.equal(emergencyScore < routineScore, true);
    });

    it('should prioritize an aged ROUTINE patient over a newly arrived URGENT patient', () => {
      // Routine patient waiting 80 minutes: 120 - 80 = 40
      const agedRoutineScore = computePriorityScore('ROUTINE', 80);

      // Urgent patient just walked in: 60 - 0 = 60
      const newUrgentScore = computePriorityScore('URGENT', 0);

      // The routine patient's score (40) is lower than new urgent (60), preventing starvation!
      assert.equal(agedRoutineScore < newUrgentScore, true);
    });

    it('should accelerate priority when Symptoms Worse escalation is clicked', () => {
      // Routine patient waiting 20 minutes without bump: 120 - 20 = 100
      const normalScore = computePriorityScore('ROUTINE', 20, 0);

      // Routine patient waiting 20 minutes WITH 2 symptom bumps: 120 - 20 - (2 * 30) = 40
      const escalatedScore = computePriorityScore('ROUTINE', 20, 2);

      assert.equal(escalatedScore < normalScore, true);
      assert.equal(escalatedScore, 40);
    });
  });

  // Test 3: Clinical State Machine Allowed Transitions
  describe('Clinical State Transition Guards', () => {
    const validTransitions = {
      WAITING: ['CALLED'],
      CALLED: ['IN_CONSULTATION', 'NO_SHOW', 'HOLD'],
      IN_CONSULTATION: ['COMPLETED', 'HOLD'],
      HOLD: ['IN_CONSULTATION'],
      COMPLETED: [],
      NO_SHOW: [],
    };

    function isValidTransition(fromStatus, toStatus) {
      return validTransitions[fromStatus]?.includes(toStatus) ?? false;
    }

    it('should allow WAITING -> CALLED', () => {
      assert.equal(isValidTransition('WAITING', 'CALLED'), true);
    });

    it('should allow CALLED -> IN_CONSULTATION and CALLED -> NO_SHOW', () => {
      assert.equal(isValidTransition('CALLED', 'IN_CONSULTATION'), true);
      assert.equal(isValidTransition('CALLED', 'NO_SHOW'), true);
    });

    it('should REJECT illegal transition WAITING -> COMPLETED directly', () => {
      assert.equal(isValidTransition('WAITING', 'COMPLETED'), false);
    });

    it('should REJECT transition from terminal state COMPLETED', () => {
      assert.equal(isValidTransition('COMPLETED', 'WAITING'), false);
    });
  });

  // Test 4: Wait-Time Analytics Graceful Fallback (Day 4)
  describe('Wait-Time Analytics Service (FastAPI / Fallback)', () => {
    const validDeptId = 'c7a8b9e0-3d21-4f56-8a90-123456789abc';

    it('should calculate local fallback estimates when analytics service is offline', async () => {
      const estimate = await getWaitTimeEstimation({
        departmentId: validDeptId,
        activeDoctors: 2,
        queueDepth: 4,
      });

      assert.equal(estimate.department_id, validDeptId);
      assert.equal(estimate.expected_wait_minutes_min >= 0, true);
      assert.equal(estimate.expected_wait_minutes_max >= estimate.expected_wait_minutes_min, true);
      assert.equal(typeof estimate.system_utilization, 'number');
    });

    it('should return 0 minutes minimum when queue is empty', async () => {
      const estimate = await getWaitTimeEstimation({
        departmentId: validDeptId,
        activeDoctors: 1,
        queueDepth: 0,
      });

      assert.equal(estimate.expected_wait_minutes_min, 0);
      assert.equal(estimate.probability_of_wait, 0.0);
    });
  });

  // Test 5: Server-Sent Events (SSE) Event Broadcasting (Day 4)
  describe('Real-Time Queue Event Broadcasting (SSE)', () => {
    const deptA = 'c7a8b9e0-3d21-4f56-8a90-123456789abc';
    const deptB = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';

    // Mock Express Response object conforming to SSE write stream
    class MockSseResponse extends EventEmitter {
      constructor() {
        super();
        this.chunks = [];
      }
      write(chunk) {
        this.chunks.push(chunk);
      }
    }

    it('should broadcast events strictly to subscribers of the matching department', () => {
      const clientDeptA = new MockSseResponse();
      const clientDeptB = new MockSseResponse();

      addSubscriber(deptA, clientDeptA);
      addSubscriber(deptB, clientDeptB);

      // Broadcast an event only to department A
      broadcastQueueEvent(deptA, 'PATIENT_CALLED', {
        token_display: 'CARD-001',
        room_number: 'Room 3',
      });

      // Client A should receive the formatted SSE packet
      assert.equal(clientDeptA.chunks.length, 1);
      assert.match(clientDeptA.chunks[0], /event: PATIENT_CALLED/);
      assert.match(clientDeptA.chunks[0], /CARD-001/);

      // Client B (listening to department B) must receive ZERO events
      assert.equal(clientDeptB.chunks.length, 0);

      // Clean up mock connections
      clientDeptA.emit('close');
      clientDeptB.emit('close');
    });

    it('should clean up disconnected subscribers when connection closes', () => {
      const client = new MockSseResponse();
      addSubscriber(deptA, client);

      // Close the connection
      client.emit('close');

      // Subsequent broadcast should not fail or send to the closed client
      broadcastQueueEvent(deptA, 'QUEUE_JOINED', { token_display: 'CARD-002' });
      assert.equal(client.chunks.length, 0);
    });
  });

});
