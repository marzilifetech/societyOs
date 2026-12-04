/**
 * Admin → Medical → Appointments (three screens) read residentName, flat,
 * doctorName and slot. The endpoint returned raw rows — timeSlot, a doctor
 * object, the resident's whole user record (phone, device tokens) and no flat
 * — so every one of those columns was blank, and more of each resident than
 * any screen shows went to the browser.
 *
 * What would make this fail: a column's key not matching what the screens
 * read, or the query selecting the whole user again.
 */
import { MedicalService } from './medical.service';

it('returns each appointment in the shape the admin screens read, and only that', async () => {
  const prisma = {
    appointment: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'a-1',
          date: new Date('2026-12-05T00:00:00.000Z'),
          timeSlot: '10:30',
          status: 'BOOKED',
          doctorId: 'd-1',
          doctor: { name: 'Dr. Mehta' },
          resident: { user: { name: 'Asha Rao' }, flat: { block: 'A', number: '101' } },
        },
      ]),
    },
  };
  const svc = new MedicalService(prisma as any, {} as any);
  const rows = await svc.getAdminAppointments('society-1');

  expect(rows).toEqual([
    {
      id: 'a-1',
      residentName: 'Asha Rao',
      flat: 'A-101',
      doctorId: 'd-1',
      doctorName: 'Dr. Mehta',
      date: new Date('2026-12-05T00:00:00.000Z'),
      slot: '10:30',
      status: 'BOOKED',
    },
  ]);
  const query = prisma.appointment.findMany.mock.calls[0][0];
  expect(query.select.resident.select.user).toEqual({ select: { name: true } });
  expect(query.where).toEqual({ doctor: { societyId: 'society-1' } });
});

it('names each emergency contact — the care portal and the resident app read `name`', async () => {
  // EmergencyContact stores its name as `label`. Both screens (and every
  // installed resident build) read `name`, so the name line was blank.
  const prisma = {
    emergencyContact: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          { id: 'e-1', societyId: 'society-1', label: 'Ambulance', phone: '108', priority: 0 },
        ]),
    },
  };
  const svc = new MedicalService(prisma as any, {} as any);

  const rows = await svc.getEmergencyContacts('society-1');

  expect(rows).toEqual([
    expect.objectContaining({ id: 'e-1', name: 'Ambulance', label: 'Ambulance', phone: '108' }),
  ]);
  expect(prisma.emergencyContact.findMany).toHaveBeenCalledWith(
    expect.objectContaining({ where: { societyId: 'society-1' } }),
  );
});
