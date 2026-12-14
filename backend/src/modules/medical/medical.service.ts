import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { AppointmentStatus } from '@prisma/client';

import type { SetDoctorSlotsDto } from './dto/medical.dto';
import { PushService } from '../../common/notification/push.service';
import { requireResidentByUserId } from '../../common/utils/resident-context';
import { PrismaService } from '../../prisma/prisma.service';
import { istDateOf } from '../staff/attendance-time';

@Injectable()
export class MedicalService {
  private readonly logger = new Logger(MedicalService.name);
  constructor(
    private prisma: PrismaService,
    private push: PushService,
  ) {}

  async getDoctors(societyId: string) {
    const doctors = await this.prisma.medicalStaff.findMany({
      where: { societyId, isAvailable: true },
    });

    return doctors.map((doctor) => ({
      ...doctor,
      specialization: doctor.designation,
      qualifications:
        typeof doctor.schedule === 'object' &&
        doctor.schedule &&
        !Array.isArray(doctor.schedule) &&
        'qualifications' in doctor.schedule
          ? (doctor.schedule as Record<string, unknown>).qualifications
          : 'Visiting doctor',
      availableDays:
        typeof doctor.schedule === 'object' &&
        doctor.schedule &&
        !Array.isArray(doctor.schedule) &&
        Array.isArray((doctor.schedule as Record<string, unknown>).availableDays)
          ? (doctor.schedule as Record<string, string[]>).availableDays
          : ['Mon', 'Wed', 'Fri'],
    }));
  }

  async getSlots(doctorId: string, date: string) {
    const doctor = await this.prisma.medicalStaff.findUnique({ where: { id: doctorId } });
    if (!doctor) throw new NotFoundException('Doctor not found');

    const booked = await this.prisma.appointment.findMany({
      where: { doctorId, date: new Date(date) },
      select: { timeSlot: true },
    });
    const bookedSlots = booked.map((a) => a.timeSlot);

    const allSlots = [
      '09:00',
      '09:30',
      '10:00',
      '10:30',
      '11:00',
      '11:30',
      '14:00',
      '14:30',
      '15:00',
      '15:30',
    ];
    const today = new Date();
    const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const nowMinutes = today.getHours() * 60 + today.getMinutes();
    const slots =
      date === todayIso
        ? allSlots.filter((slot) => {
            const [h, m] = slot.split(':').map(Number);
            return h * 60 + m > nowMinutes;
          })
        : allSlots;
    return slots.map((slot) => ({ timeSlot: slot, available: !bookedSlots.includes(slot) }));
  }

  async bookAppointment(userId: string, doctorId: string, date: string, timeSlot: string) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    const existing = await this.prisma.appointment.findUnique({
      where: { doctorId_date_timeSlot: { doctorId, date: new Date(date), timeSlot } },
    });
    if (existing) throw new ConflictException('Slot already booked');

    const appointment = await this.prisma.appointment.create({
      data: { residentId: resident.id, doctorId, date: new Date(date), timeSlot },
      include: { doctor: { select: { name: true } } },
    });

    void this.push
      .send(
        userId,
        {
          title: 'Appointment confirmed',
          body: `Your appointment with ${appointment.doctor?.name ?? 'the doctor'} on ${appointment.date.toLocaleDateString('en-IN')} at ${timeSlot} is confirmed.`,
          category: 'community',
          collapseKey: `appointment:${appointment.id}`,
        },
        { type: 'APPOINTMENT_CONFIRMED', entityId: appointment.id, appointmentId: appointment.id },
      )
      .catch((e) =>
        this.logger.warn(
          `appointment confirm push failed id=${appointment.id}: ${(e as Error).message}`,
        ),
      );

    return appointment;
  }

  async cancelAppointment(id: string, userId: string) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    const appointment = await this.prisma.appointment.findUnique({ where: { id } });

    if (!appointment || appointment.residentId !== resident.id) {
      throw new NotFoundException('Appointment not found');
    }

    const cancelled = await this.prisma.appointment.update({
      where: { id },
      data: { status: 'CANCELLED', cancelReason: 'Cancelled by resident' },
    });

    void this.push
      .send(
        userId,
        {
          title: 'Appointment cancelled',
          body: `Your appointment on ${cancelled.date.toLocaleDateString('en-IN')} at ${cancelled.timeSlot} has been cancelled.`,
          category: 'community',
          collapseKey: `appointment:${cancelled.id}`,
        },
        { type: 'APPOINTMENT_CANCELLED', entityId: cancelled.id, appointmentId: cancelled.id },
      )
      .catch((e) =>
        this.logger.warn(
          `appointment cancel push failed id=${cancelled.id}: ${(e as Error).message}`,
        ),
      );

    return cancelled;
  }

  async rescheduleAppointment(id: string, userId: string, date: string, timeSlot: string) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    const appointment = await this.prisma.appointment.findUnique({ where: { id } });
    if (!appointment || appointment.residentId !== resident.id) {
      throw new NotFoundException('Appointment not found');
    }
    const clash = await this.prisma.appointment.findUnique({
      where: {
        doctorId_date_timeSlot: { doctorId: appointment.doctorId, date: new Date(date), timeSlot },
      },
    });
    if (clash && clash.id !== id) throw new ConflictException('Slot already booked');
    const rescheduled = await this.prisma.appointment.update({
      where: { id },
      data: { date: new Date(date), timeSlot, status: 'BOOKED' },
    });

    void this.push
      .send(
        userId,
        {
          title: 'Appointment rescheduled',
          body: `Your appointment is now on ${rescheduled.date.toLocaleDateString('en-IN')} at ${rescheduled.timeSlot}.`,
          category: 'community',
          collapseKey: `appointment:${rescheduled.id}`,
        },
        {
          type: 'APPOINTMENT_RESCHEDULED',
          entityId: rescheduled.id,
          appointmentId: rescheduled.id,
        },
      )
      .catch((e) =>
        this.logger.warn(
          `appointment reschedule push failed id=${rescheduled.id}: ${(e as Error).message}`,
        ),
      );

    return rescheduled;
  }

  async rateAppointment(id: string, userId: string, rating: number, comment?: string) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    const appointment = await this.prisma.appointment.findUnique({ where: { id } });
    if (!appointment || appointment.residentId !== resident.id) {
      throw new NotFoundException('Appointment not found');
    }
    return this.prisma.appointment.update({
      where: { id },
      data: { rating, ratingText: comment ?? null },
    });
  }

  async getMyAppointments(userId: string) {
    const resident = await requireResidentByUserId(this.prisma, userId);

    const appointments = await this.prisma.appointment.findMany({
      where: { residentId: resident.id },
      include: { doctor: true },
      orderBy: { date: 'desc' },
    });

    return appointments.map((appointment) => ({
      ...appointment,
      doctor: {
        ...appointment.doctor,
        specialization: appointment.doctor.designation,
      },
    }));
  }

  async getDoctorById(doctorId: string, societyId: string) {
    const doctor = await this.prisma.medicalStaff.findFirst({
      where: { id: doctorId, societyId },
    });
    if (!doctor) throw new NotFoundException('Doctor not found');

    const schedule =
      typeof doctor.schedule === 'object' && doctor.schedule && !Array.isArray(doctor.schedule)
        ? (doctor.schedule as Record<string, unknown>)
        : {};

    return {
      ...doctor,
      specialization: doctor.designation,
      qualifications: schedule.qualifications ?? 'Visiting doctor',
      availableDays: Array.isArray(schedule.availableDays)
        ? schedule.availableDays
        : ['Mon', 'Wed', 'Fri'],
      timeSlots: Array.isArray(schedule.timeSlots) ? schedule.timeSlots : [],
      bio: schedule.bio ?? null,
    };
  }

  async getAppointmentById(id: string, userId: string) {
    const resident = await requireResidentByUserId(this.prisma, userId);
    const appointment = await this.prisma.appointment.findUnique({
      where: { id },
      include: { doctor: true },
    });
    if (!appointment || appointment.residentId !== resident.id) {
      throw new NotFoundException('Appointment not found');
    }
    return {
      ...appointment,
      doctor: { ...appointment.doctor, specialization: appointment.doctor.designation },
    };
  }

  async getEmergencyContacts(societyId: string) {
    const contacts = await this.prisma.emergencyContact.findMany({
      where: { societyId },
      orderBy: { priority: 'asc' },
    });
    // The name is stored as `label`; the care portal and the resident app —
    // installed builds included — read `name`, so send both.
    return contacts.map((c) => ({ ...c, name: c.label }));
  }

  // ── Doctor methods ───────────────────────────────────────────────────────────

  private async findMedicalStaffByUserId(userId: string) {
    const staffMember = await this.prisma.staffMember.findFirst({
      where: { userId },
      include: { user: { select: { name: true } } },
    });
    if (!staffMember) throw new NotFoundException('Staff member not found');
    const userName = staffMember.user?.name;
    const found = userName
      ? await this.prisma.medicalStaff.findFirst({
          where: { societyId: staffMember.societyId, name: userName },
        })
      : null;
    if (!found) throw new NotFoundException('Doctor profile not found for this account');
    return found;
  }

  /**
   * The signed-in doctor's own record, for the staff app's portal: whether
   * they take bookings, and the days and slots they chose — none invented
   * (getDoctors' Mon/Wed/Fri default is for residents browsing, not for a
   * form the doctor saves back).
   */
  async getMyDoctorProfile(userId: string) {
    const staff = await this.findMedicalStaffByUserId(userId);
    const schedule =
      typeof staff.schedule === 'object' && staff.schedule && !Array.isArray(staff.schedule)
        ? (staff.schedule as Record<string, unknown>)
        : {};
    const strings = (v: unknown) =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
    return {
      id: staff.id,
      name: staff.name,
      designation: staff.designation,
      isAvailable: staff.isAvailable,
      availableDays: strings(schedule.availableDays),
      timeSlots: strings(schedule.timeSlots),
    };
  }

  async getDoctorAppointments(userId: string) {
    const staff = await this.findMedicalStaffByUserId(userId);
    // Today in India, as the DATE the booking flow stores: the server's own
    // midnight left yesterday's list up until 5:30 am IST on a UTC server.
    const today = istDateOf(new Date());
    return this.prisma.appointment.findMany({
      where: {
        doctorId: staff.id,
        date: { gte: today },
        status: { not: 'CANCELLED' },
      },
      // The patient's name and flat — not their whole user record.
      include: {
        resident: {
          select: {
            user: { select: { name: true } },
            flat: { select: { block: true, number: true } },
          },
        },
      },
      orderBy: [{ date: 'asc' }, { timeSlot: 'asc' }],
    });
  }

  async toggleDoctorAvailability(userId: string) {
    const staff = await this.findMedicalStaffByUserId(userId);
    return this.prisma.medicalStaff.update({
      where: { id: staff.id },
      data: { isAvailable: !staff.isAvailable },
    });
  }

  async setDoctorSlots(userId: string, dto: SetDoctorSlotsDto) {
    const staff = await this.findMedicalStaffByUserId(userId);
    const existing =
      typeof staff.schedule === 'object' && staff.schedule && !Array.isArray(staff.schedule)
        ? (staff.schedule as Record<string, unknown>)
        : {};
    return this.prisma.medicalStaff.update({
      where: { id: staff.id },
      data: {
        schedule: { ...existing, availableDays: dto.availableDays, timeSlots: dto.timeSlots },
      },
    });
  }

  async completeAppointment(id: string, userId: string) {
    const staff = await this.findMedicalStaffByUserId(userId);
    const appointment = await this.prisma.appointment.findUnique({ where: { id } });
    if (!appointment || appointment.doctorId !== staff.id)
      throw new NotFoundException('Appointment not found');
    return this.prisma.appointment.update({ where: { id }, data: { status: 'COMPLETED' } });
  }

  async addAppointmentNotes(id: string, userId: string, notes: string) {
    const staff = await this.findMedicalStaffByUserId(userId);
    const appointment = await this.prisma.appointment.findUnique({ where: { id } });
    if (!appointment || appointment.doctorId !== staff.id)
      throw new NotFoundException('Appointment not found');
    return this.prisma.appointment.update({ where: { id }, data: { notes } });
  }

  // ── Admin methods ────────────────────────────────────────────────────────────

  /**
   * `availableDays` / `timeSlots` / `qualifications` / `specialty` are not
   * columns on MedicalStaff — they belong inside the `schedule` JSON. This used
   * to spread the rest of the request body straight into `prisma.create`, so
   * the Doctors screen (which sends `specialty` and `qualifications`) failed
   * with `Unknown argument 'specialty'`. Map explicitly and ignore the rest.
   */
  async createMedicalStaff(
    societyId: string,
    dto: {
      name: string;
      designation?: string;
      specialty?: string;
      specialization?: string;
      qualifications?: string;
      availableDays?: string[];
      timeSlots?: string[];
      phone?: string;
    },
  ) {
    const name = dto.name?.trim();
    if (!name) {
      throw new BadRequestException({
        code: 'NAME_REQUIRED',
        message: "Doctor's name is required",
      });
    }
    const designation = (dto.designation ?? dto.specialty ?? dto.specialization ?? '').trim();
    return this.prisma.medicalStaff.create({
      data: {
        societyId,
        name,
        designation,
        ...(dto.phone ? { phone: dto.phone } : {}),
        schedule: {
          availableDays: dto.availableDays ?? [],
          timeSlots: dto.timeSlots ?? [],
          ...(dto.qualifications ? { qualifications: dto.qualifications } : {}),
        },
      },
    });
  }

  /**
   * `availableDays` / `timeSlots` / `qualifications` are NOT columns on
   * MedicalStaff — they live inside the `schedule` JSON blob (see
   * `createMedicalStaff`, which maps them correctly). This method used to pass
   * the request body straight into `prisma.update`, so the admin's Edit Doctor
   * form — which always sends `availableDays` — failed with
   * `Unknown argument 'availableDays'`. Merge them into `schedule` instead, and
   * preserve the keys the caller did not send.
   */
  async updateMedicalStaff(id: string, societyId: string, dto: Record<string, any>) {
    const existing = await this.prisma.medicalStaff.findFirst({ where: { id, societyId } });
    if (!existing) throw new NotFoundException('Medical staff not found');

    const { availableDays, timeSlots, qualifications, specialization, specialty, ...rest } =
      dto ?? {};

    // Never let a caller write straight into unknown columns.
    const data: Record<string, any> = {};
    if (rest.name !== undefined) data.name = String(rest.name).trim();
    if (rest.designation !== undefined) data.designation = String(rest.designation).trim();
    else if (specialization !== undefined) data.designation = String(specialization).trim();
    else if (specialty !== undefined) data.designation = String(specialty).trim();
    if (rest.phone !== undefined) data.phone = rest.phone;
    if (rest.isAvailable !== undefined) data.isAvailable = Boolean(rest.isAvailable);

    const currentSchedule =
      typeof existing.schedule === 'object' &&
      existing.schedule &&
      !Array.isArray(existing.schedule)
        ? (existing.schedule as Record<string, unknown>)
        : {};
    const nextSchedule = { ...currentSchedule };
    if (availableDays !== undefined) nextSchedule.availableDays = availableDays;
    if (timeSlots !== undefined) nextSchedule.timeSlots = timeSlots;
    if (qualifications !== undefined) nextSchedule.qualifications = qualifications;
    if (Object.keys(nextSchedule).length) data.schedule = nextSchedule as any;

    return this.prisma.medicalStaff.update({ where: { id }, data });
  }

  async deleteMedicalStaff(id: string, societyId: string) {
    const existing = await this.prisma.medicalStaff.findFirst({ where: { id, societyId } });
    if (!existing) throw new NotFoundException('Medical staff not found');
    return this.prisma.medicalStaff.update({ where: { id }, data: { isAvailable: false } });
  }

  /** Restore a deactivated doctor. Deactivation had no inverse before. */
  async reactivateMedicalStaff(id: string, societyId: string) {
    const existing = await this.prisma.medicalStaff.findFirst({ where: { id, societyId } });
    if (!existing) throw new NotFoundException('Medical staff not found');
    return this.prisma.medicalStaff.update({ where: { id }, data: { isAvailable: true } });
  }

  /**
   * The admin appointment tables (Medical, Medical → Appointments, a doctor's
   * page) read residentName, flat, doctorName and slot. Raw rows had none of
   * them — every column was blank — and carried each resident's whole user
   * record (phone, device tokens) to the browser. Only what is shown, now.
   */
  async getAdminAppointments(societyId: string, date?: string, doctorId?: string) {
    const rows = await this.prisma.appointment.findMany({
      where: {
        doctor: { societyId },
        ...(date ? { date: new Date(date) } : {}),
        ...(doctorId ? { doctorId } : {}),
      },
      select: {
        id: true,
        date: true,
        timeSlot: true,
        status: true,
        doctorId: true,
        doctor: { select: { name: true } },
        resident: {
          select: {
            user: { select: { name: true } },
            flat: { select: { block: true, number: true } },
          },
        },
      },
      orderBy: { date: 'desc' },
    });
    return rows.map((a) => ({
      id: a.id,
      residentName: a.resident.user?.name ?? 'Resident',
      flat: a.resident.flat ? `${a.resident.flat.block}-${a.resident.flat.number}` : '—',
      doctorId: a.doctorId,
      doctorName: a.doctor.name,
      date: a.date,
      slot: a.timeSlot,
      status: a.status,
    }));
  }

  async getAdminMedicalStaffById(id: string, societyId: string) {
    const doctor = await this.prisma.medicalStaff.findFirst({
      where: { id, societyId },
    });
    if (!doctor) throw new NotFoundException('Medical staff not found');

    const schedule =
      typeof doctor.schedule === 'object' && doctor.schedule && !Array.isArray(doctor.schedule)
        ? (doctor.schedule as Record<string, unknown>)
        : {};

    return {
      ...doctor,
      specialization: doctor.designation,
      qualifications: schedule.qualifications ?? 'Visiting doctor',
      availableDays: Array.isArray(schedule.availableDays)
        ? (schedule.availableDays as string[])
        : ['Mon', 'Wed', 'Fri'],
      timeSlots: Array.isArray(schedule.timeSlots) ? (schedule.timeSlots as string[]) : [],
      bio: schedule.bio ?? null,
    };
  }

  async getAdminMedicalStaffRatings(id: string, societyId: string) {
    const doctor = await this.prisma.medicalStaff.findFirst({ where: { id, societyId } });
    if (!doctor) throw new NotFoundException('Medical staff not found');

    const rated = await this.prisma.appointment.findMany({
      where: { doctorId: id, rating: { not: null } },
      include: { resident: { include: { user: true } } },
      orderBy: { updatedAt: 'desc' },
    });

    const distribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let sum = 0;
    for (const a of rated) {
      const r = Math.round(Number(a.rating)) as 1 | 2 | 3 | 4 | 5;
      if (r >= 1 && r <= 5) distribution[r]++;
      sum += Number(a.rating);
    }
    const count = rated.length;
    const avg = count === 0 ? 0 : sum / count;

    return {
      avg,
      count,
      distribution,
      recent: rated.slice(0, 10).map((a) => ({
        rating: Number(a.rating),
        comment: a.ratingText ?? null,
        residentName: a.resident?.user?.name ?? 'Resident',
        createdAt: a.updatedAt,
      })),
    };
  }

  async adminUpdateAppointment(
    id: string,
    societyId: string,
    dto: { status: AppointmentStatus; notes?: string },
  ) {
    const allowed: AppointmentStatus[] = [
      'BOOKED',
      'CONFIRMED',
      'COMPLETED',
      'CANCELLED',
      'NO_SHOW',
    ];
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException('Invalid status');
    }

    const appointment = await this.prisma.appointment.findFirst({
      where: { id, doctor: { societyId } },
    });
    if (!appointment) throw new NotFoundException('Appointment not found');

    return this.prisma.appointment.update({
      where: { id },
      data: {
        status: dto.status,
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
      },
    });
  }

  async getSosLog(societyId: string) {
    // SosAlert.resident is the User (relation alias). Look up flat via the
    // Resident profile by userId, batched with a single query.
    const alerts = await this.prisma.sosAlert.findMany({
      where: { societyId },
      include: { resident: true },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 200,
    });
    const userIds = alerts.map((a) => a.residentId);
    const ackIds = alerts.map((a) => a.acknowledgedBy).filter((v): v is string => !!v);
    const [profiles, ackUsers] = await Promise.all([
      userIds.length
        ? this.prisma.resident.findMany({
            where: { userId: { in: userIds } },
            include: { flat: { select: { number: true, block: true } } },
          })
        : Promise.resolve([]),
      ackIds.length
        ? this.prisma.user.findMany({
            where: { id: { in: ackIds } },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
    ]);
    const flatByUserId = new Map(profiles.map((p) => [p.userId, p.flat]));
    const ackNameById = new Map(ackUsers.map((u) => [u.id, u.name]));
    return alerts.map((a) => {
      const flat = flatByUserId.get(a.residentId);
      return {
        id: a.id,
        residentName: a.resident?.name ?? 'Unknown resident',
        flat: flat ? `${flat.block ? `${flat.block}-` : ''}${flat.number}` : '\u2014',
        alertTime: a.createdAt,
        acknowledgedBy: a.acknowledgedBy ? (ackNameById.get(a.acknowledgedBy) ?? null) : null,
        acknowledgedAt: a.acknowledgedAt,
        resolvedAt: a.resolvedAt,
        responseTimeSecs: a.responseTimeSecs,
        status: a.status,
        note: a.note,
        // Booleans the Medical > SOS Log table renders directly. Without them
        // every row showed "No" for both columns regardless of the real state.
        acknowledged: a.status !== 'ACTIVE' || a.acknowledgedAt != null,
        resolved: a.resolvedAt != null,
        rating: null as number | null,
      };
    });
  }
}
