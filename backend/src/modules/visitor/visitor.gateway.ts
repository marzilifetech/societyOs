import { Injectable } from '@nestjs/common';

import { RealtimeGateway } from '../../common/realtime/realtime.gateway';

@Injectable()
export class VisitorGateway {
  constructor(private realtime: RealtimeGateway) {}

  emitVisitorArrived(
    residentId: string,
    payload: {
      visitorName: string;
      photo: string | null;
      vehicleNumber: string | null;
      time: string;
    },
  ) {
    this.realtime.emit(`resident:${residentId}`, 'visitor:arrived', payload);
  }

  /**
   * To every member of a flat, in the room each resident's connection joins
   * (`society:<societyId>:resident:<userId>`, see EventsGateway.roomsFor).
   * Open apps refetch on it; pushes stay the alarm.
   */
  emitToHousehold(societyId: string, userIds: string[], event: string, payload: unknown) {
    if (userIds.length === 0) return;
    this.realtime.emitMany(
      userIds.map((userId) => `society:${societyId}:resident:${userId}`),
      event,
      payload,
    );
  }

  /**
   * To one staff member's open app, in the room their connection joins
   * (`society:<societyId>:staff:<userId>`) — the guard who logged an entry
   * is told of its decision there.
   */
  emitToStaff(societyId: string, staffUserId: string, event: string, payload: unknown) {
    this.realtime.emit(`society:${societyId}:staff:${staffUserId}`, event, payload);
  }
}
