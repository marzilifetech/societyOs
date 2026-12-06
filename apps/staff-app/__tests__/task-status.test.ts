/**
 * A task's status as the staff app shows it. GET /service-requests/assigned
 * returns every status: a resident's cancellation (CANCELLED) keeps the
 * guard assigned, and the office's "Resolve dispute" closes a job (CLOSED).
 * The screens knew neither — both sat in Active Tasks as "Pending" for good.
 *
 * What would make these fail: a cancelled or closed job counted as work to
 * do; either shown as "Pending"; a closed job not counted as done.
 */
import {
  isActiveTask,
  isDoneTask,
  taskStatusKey,
  taskStatusTone,
  taskTone,
} from '../src/lib/task-status';

describe('isActiveTask', () => {
  it('work still to do', () => {
    for (const s of ['PENDING', 'ASSIGNED', 'IN_PROGRESS']) expect(isActiveTask(s)).toBe(true);
  });

  it('cancelled, closed, completed and rejected jobs are not', () => {
    for (const s of ['CANCELLED', 'CLOSED', 'COMPLETED', 'REJECTED', 'DISPUTED']) {
      expect(isActiveTask(s)).toBe(false);
    }
  });
});

describe('isDoneTask', () => {
  it('a closed job is done, like a completed one', () => {
    expect(isDoneTask('COMPLETED')).toBe(true);
    expect(isDoneTask('CLOSED')).toBe(true);
    expect(isDoneTask('CANCELLED')).toBe(false);
  });
});

describe('taskStatusKey', () => {
  it('keeps CLOSED and CANCELLED, never turning them into PENDING', () => {
    expect(taskStatusKey('CLOSED')).toBe('CLOSED');
    expect(taskStatusKey('CANCELLED')).toBe('CANCELLED');
    expect(taskStatusKey('IN_PROGRESS')).toBe('IN_PROGRESS');
  });

  it('an unknown status is still shown as pending work', () => {
    expect(taskStatusKey('SOMETHING_NEW')).toBe('PENDING');
    expect(taskStatusKey(undefined)).toBe('PENDING');
  });
});

describe('taskTone', () => {
  it('has a chip for closed and cancelled jobs, never the Pending one', () => {
    expect(taskTone('CLOSED').label).toBe('Closed');
    expect(taskTone('CANCELLED').label).toBe('Cancelled');
    expect(taskTone('IN_PROGRESS').label).toBe('In Progress');
  });
});

describe('taskStatusTone', () => {
  it('uses the shared task tones from the design system', () => {
    expect(taskStatusTone('PENDING')).toBe('info');
    expect(taskStatusTone('ASSIGNED')).toBe('info');
    expect(taskStatusTone('IN_PROGRESS')).toBe('progress');
    expect(taskStatusTone('COMPLETED')).toBe('success');
    expect(taskStatusTone('REJECTED')).toBe('danger');
  });

  it('a closed job reads as done and a cancelled one as over, neither as pending', () => {
    expect(taskStatusTone('CLOSED')).toBe('success');
    expect(taskStatusTone('CANCELLED')).toBe('neutral');
  });

  it('an unknown status looks like pending work, as its label does', () => {
    expect(taskStatusTone('SOMETHING_NEW')).toBe('info');
    expect(taskStatusTone(undefined)).toBe('info');
  });
});
