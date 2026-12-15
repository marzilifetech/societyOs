/**
 * Staff → Doctor portal (BRD §3.2.5), from the doctor's side.
 *
 * The portal read GET /medical/staff — every *available* doctor in the
 * society, as a list — as if it were the doctor's own record, so the
 * availability switch always read "off" and the schedule form always opened
 * empty: one Save wiped the doctor's real schedule. Its appointment list sent
 * each patient's whole user record (phone, email, date of birth, the
 * office's private note) where a name and flat are all the screen shows.
 *
 * What would make these fail: /doctor/me answering with someone else's
 * record, or inventing days the doctor never chose; the appointment query
 * selecting the whole user again; a day or time slot the booking flow cannot
 * read accepted into the schedule.
 */
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { SetDoctorSlotsDto } from './dto/medical.dto';
import { MedicalService } from './medical.service';

function service(schedule: unknown) {
  const prisma = {
    staffMember: {
      findFirst: jest.fn().mockResolvedValue({
        id: 'sm-1',
        userId: 'u-doc',
        societyId: 'society-1',
        user: { name: 'Dr. Meera Iyer' },
      }),
    },
    medicalStaff: {
      findFirst: jest.fn().mockResolvedValue({
        id: 'd-1',
        societyId: 'society-1',
        name: 'Dr. Meera Iyer',
        designation: 'General physician',
        isAvailable: false,
        schedule,
      }),
    },
    appointment: { findMany: jest.fn().mockResolvedValue([]) },
  };
  return { svc: new MedicalService(prisma as any, {} as any), prisma };
}

describe('GET /medical/doctor/me', () => {
  it('is the signed-in doctor’s own record, unavailable included, with their days and slots', async () => {
    const { svc, prisma } = service({
      availableDays: ['Mon', 'Thu'],
      timeSlots: ['09:00', '09:30'],
      bio: 'kept',
    });
    await expect(svc.getMyDoctorProfile('u-doc')).resolves.toEqual({
      id: 'd-1',
      name: 'Dr. Meera Iyer',
      designation: 'General physician',
      isAvailable: false,
      availableDays: ['Mon', 'Thu'],
      timeSlots: ['09:00', '09:30'],
    });
    expect(prisma.medicalStaff.findFirst.mock.calls[0][0].where).toEqual({
      societyId: 'society-1',
      name: 'Dr. Meera Iyer',
    });
  });

  it('a schedule never set reads as no days and no slots, not invented ones', async () => {
    const { svc } = service([]);
    await expect(svc.getMyDoctorProfile('u-doc')).resolves.toEqual(
      expect.objectContaining({ availableDays: [], timeSlots: [] }),
    );
  });
});

it('the doctor’s appointments carry only the patient’s name and flat', async () => {
  const { svc, prisma } = service({});
  await svc.getDoctorAppointments('u-doc');
  const args = prisma.appointment.findMany.mock.calls[0][0];
  expect(args.where.doctorId).toBe('d-1');
  expect(args.include).toEqual({
    resident: {
      select: {
        user: { select: { name: true } },
        flat: { select: { block: true, number: true } },
      },
    },
  });
});

describe('SetDoctorSlotsDto', () => {
  const fields = async (body: object) =>
    (await validate(plainToInstance(SetDoctorSlotsDto, body))).map((e) => e.property);

  it('takes weekday names and HH:MM slots', async () => {
    expect(await fields({ availableDays: ['Mon', 'Sun'], timeSlots: ['09:00', '17:30'] })).toEqual(
      [],
    );
    expect(await fields({ availableDays: [], timeSlots: [] })).toEqual([]);
  });

  it.each([
    [
      'a day the booking flow does not know',
      { availableDays: ['Funday'], timeSlots: [] },
      'availableDays',
    ],
    ['the same day twice', { availableDays: ['Mon', 'Mon'], timeSlots: [] }, 'availableDays'],
    ['a slot not in HH:MM', { availableDays: [], timeSlots: ['9am'] }, 'timeSlots'],
    ['25:00', { availableDays: [], timeSlots: ['25:00'] }, 'timeSlots'],
    ['the same slot twice', { availableDays: [], timeSlots: ['09:00', '09:00'] }, 'timeSlots'],
    ['no days at all', { timeSlots: [] }, 'availableDays'],
  ])('refuses %s', async (_label, body, field) => {
    expect(await fields(body)).toContain(field);
  });
});

describe('the doctor’s appointments', () => {
  afterEach(() => jest.useRealTimers());

  it('start from today in India: at 1 am a doctor does not see yesterday’s list', async () => {
    // Appointment.date is a DATE holding the booked day; "today" was the
    // server's own midnight, which on a UTC server is still yesterday until
    // 5:30 am in India.
    jest.useFakeTimers({ now: new Date('2026-12-15T01:00:00+05:30') });
    const { svc, prisma } = service(null);
    await svc.getDoctorAppointments('u-doc');
    expect(prisma.appointment.findMany.mock.calls[0][0].where.date).toEqual({
      gte: new Date('2026-12-15T00:00:00.000Z'),
    });
  });
});
