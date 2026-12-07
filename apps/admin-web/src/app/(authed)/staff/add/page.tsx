'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useId } from 'react';
import { toast } from 'sonner';

import { api } from '@/lib/api';

const DESIGNATIONS = [
  'Security Guard',
  'Housekeeping',
  'Electrician',
  'Plumber',
  'Gardener',
  'Manager',
  'Accountant',
  'Receptionist',
];

const CATEGORIES = [
  { id: 'SECURITY', label: 'Security' },
  { id: 'HOUSEKEEPING', label: 'Housekeeping' },
  { id: 'MAINTENANCE', label: 'Maintenance' },
  { id: 'ADMIN', label: 'Admin' },
  { id: 'MEDICAL', label: 'Medical' },
];

const DEPARTMENTS = [
  { id: 'SECURITY', label: 'Security' },
  { id: 'HOUSEKEEPING', label: 'Housekeeping' },
  { id: 'MAINTENANCE', label: 'Maintenance' },
  { id: 'ADMIN', label: 'Admin' },
  { id: 'MEDICAL', label: 'Medical' },
];

export default function AddStaffPage() {
  // Ties each label to its field, so a screen reader names it.
  const fieldId = useId();
  const router = useRouter();
  const qc = useQueryClient();
  const [step, setStep] = useState<'form' | 'success'>('form');
  const [form, setForm] = useState({
    name: '',
    phone: '',
    designation: '',
    categories: [] as string[],
    salary: '',
    department: '',
    gender: '',
    dateOfBirth: '',
  });

  const mutation = useMutation({
    mutationFn: () => {
      const trimmedPhone = form.phone.trim().replace(/\s/g, '');
      const phone = trimmedPhone.startsWith('+')
        ? trimmedPhone
        : `+91${trimmedPhone.replace(/^0+/, '')}`;
      return api.post('/admin/staff', {
        phone,
        name: form.name.trim(),
        designation: form.designation,
        categories: form.categories,
        salary: form.salary ? parseFloat(form.salary) : undefined,
        department: form.department || undefined,
        gender: form.gender || undefined,
        dateOfBirth: form.dateOfBirth || undefined,
      });
    },
    onSuccess: () => {
      setStep('success');
      toast.success('Staff added successfully');
      qc.invalidateQueries({ queryKey: ['admin-staff'] });
    },
    onError: (err: Error) => toast.error(err.message ?? 'Could not add staff'),
  });

  const toggleCategory = (id: string) => {
    setForm((prev) => ({
      ...prev,
      categories: prev.categories.includes(id)
        ? prev.categories.filter((c) => c !== id)
        : [...prev.categories, id],
    }));
  };

  const isValid = form.name.length > 0 && form.phone.length >= 10 && form.designation;

  if (step === 'success') {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 lg:p-8">
        <CheckCircle2 className="mb-4 h-16 w-16 text-green-500" />
        <h1 className="mb-2 text-2xl font-bold text-gray-900">Staff Added</h1>
        <p className="mb-6 text-center text-gray-500">
          {form.name} has been added to your society.
          <br />
          They can now login to the staff app.
        </p>
        <button
          onClick={() => router.push('/staff')}
          className="rounded-xl bg-primary-500 px-6 py-3 font-medium text-white transition-colors hover:bg-primary-600"
        >
          View All Staff
        </button>
        <button
          onClick={() => {
            setStep('form');
            setForm({
              name: '',
              phone: '',
              designation: '',
              categories: [],
              salary: '',
              department: '',
              gender: '',
              dateOfBirth: '',
            });
          }}
          className="mt-4 text-sm text-gray-500 hover:text-gray-700"
        >
          Add Another
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl p-6 lg:p-8">
      <div className="mb-6">
        <button
          onClick={() => router.back()}
          className="inline-flex items-center gap-1.5 text-sm text-primary-500 hover:text-primary-600"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <h1 className="mt-2 text-2xl font-bold text-gray-900">Add New Staff</h1>
        <p className="mt-1 text-sm text-gray-500">Create staff account for your society</p>
      </div>

      <div className="space-y-4 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
        <div>
          <label
            htmlFor={`${fieldId}-full-name`}
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Full Name *
          </label>
          <input
            id={`${fieldId}-full-name`}
            type="text"
            value={form.name}
            onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            className="w-full rounded-xl border border-gray-200 px-4 py-3"
            placeholder="e.g. Rajesh Kumar"
          />
        </div>

        <div>
          <label
            htmlFor={`${fieldId}-phone-number`}
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Phone Number *
          </label>
          <input
            id={`${fieldId}-phone-number`}
            type="tel"
            value={form.phone}
            onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
            className="w-full rounded-xl border border-gray-200 px-4 py-3"
            placeholder="+91 98765 43210"
          />
        </div>

        <div>
          <label
            htmlFor={`${fieldId}-designation`}
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Designation *
          </label>
          <select
            id={`${fieldId}-designation`}
            value={form.designation}
            onChange={(e) => setForm((prev) => ({ ...prev, designation: e.target.value }))}
            className="w-full rounded-xl border border-gray-200 px-4 py-3"
          >
            <option value="">Select designation</option>
            {DESIGNATIONS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div>
          <p id={`${fieldId}-categories`} className="mb-2 block text-sm font-medium text-gray-700">
            Categories
          </p>
          <div
            role="group"
            aria-labelledby={`${fieldId}-categories`}
            className="flex flex-wrap gap-2"
          >
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                aria-pressed={form.categories.includes(cat.id)}
                onClick={() => toggleCategory(cat.id)}
                className={`rounded-full border px-3 py-1.5 text-sm ${
                  form.categories.includes(cat.id)
                    ? 'border-primary-500 bg-primary-50 text-primary-600'
                    : 'border-gray-200 text-gray-600'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label
            htmlFor={`${fieldId}-monthly-salary`}
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Monthly Salary (₹)
          </label>
          <input
            id={`${fieldId}-monthly-salary`}
            type="number"
            value={form.salary}
            onChange={(e) => setForm((prev) => ({ ...prev, salary: e.target.value }))}
            className="w-full rounded-xl border border-gray-200 px-4 py-3"
            placeholder="e.g. 25000"
          />
        </div>

        <div>
          <label
            htmlFor={`${fieldId}-department`}
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Department
          </label>
          <select
            id={`${fieldId}-department`}
            value={form.department}
            onChange={(e) => setForm((prev) => ({ ...prev, department: e.target.value }))}
            className="w-full rounded-xl border border-gray-200 px-4 py-3"
          >
            <option value="">Select department (optional)</option>
            {DEPARTMENTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor={`${fieldId}-gender`}
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Gender
          </label>
          <select
            id={`${fieldId}-gender`}
            value={form.gender}
            onChange={(e) => setForm((prev) => ({ ...prev, gender: e.target.value }))}
            className="w-full rounded-xl border border-gray-200 px-4 py-3"
          >
            <option value="">Not specified</option>
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
            <option value="OTHER">Other</option>
          </select>
        </div>

        <div>
          <label
            htmlFor={`${fieldId}-date-of-birth`}
            className="mb-1 block text-sm font-medium text-gray-700"
          >
            Date of Birth
          </label>
          <input
            id={`${fieldId}-date-of-birth`}
            type="date"
            value={form.dateOfBirth}
            onChange={(e) => setForm((prev) => ({ ...prev, dateOfBirth: e.target.value }))}
            className="w-full rounded-xl border border-gray-200 px-4 py-3"
          />
        </div>

        <button
          onClick={() => mutation.mutate()}
          disabled={!isValid || mutation.isPending}
          className={`mt-2 w-full rounded-xl py-3.5 font-medium transition-colors ${
            isValid ? 'bg-primary-500 text-white hover:bg-primary-600' : 'bg-gray-200 text-gray-400'
          }`}
        >
          {mutation.isPending ? 'Adding…' : 'Add Staff Member'}
        </button>
      </div>
    </div>
  );
}
