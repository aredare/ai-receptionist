// The front desk: open slots, bookings, messages and hand-offs. These are the actions the
// receptionist can take, and each one checks its own inputs, so a bad conversation can never
// double-book a slot or save a message nobody can return.

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December'];

// A US phone number as "(312) 555-0142", or null unless the text holds exactly ten digits
// (eleven with a leading 1).
export function parsePhone(text) {
  let digits = String(text ?? '').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  if (digits.length !== 10) return null;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

// A slot's start ("2027-01-06T10:00", the shop's local time) split into parts.
export function slotTime(slot) {
  const [date, time] = slot.start.split('T');
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return { weekday: WEEKDAYS[weekday], month: MONTHS[month - 1], day, hour, minute };
}

// "Wednesday, January 6 at 10 AM"
export function formatSlot(slot) {
  const { weekday, month, day, hour, minute } = slotTime(slot);
  const clock = minute ? `${hour % 12 || 12}:${String(minute).padStart(2, '0')}` : `${hour % 12 || 12}`;
  return `${weekday}, ${month} ${day} at ${clock} ${hour < 12 ? 'AM' : 'PM'}`;
}

function required(value, what) {
  const text = String(value ?? '').trim();
  if (!text) throw new Error(`A ${what} is required.`);
  return text;
}

function phoneOf(value) {
  const phone = parsePhone(value);
  if (!phone) throw new Error('A full 10-digit phone number is required.');
  return phone;
}

export function createDesk(business) {
  const taken = new Set();
  const bookings = [];
  const messages = [];
  const handoffs = [];

  return {
    bookings,
    messages,
    handoffs,

    openSlots: () => business.slots.filter(s => !taken.has(s.id)),

    book({ slotId, service, name, phone }) {
      const slot = business.slots.find(s => s.id === slotId);
      if (!slot || taken.has(slotId)) throw new Error(`Slot ${slotId} is not open.`);
      const booking = { slot, service: required(service, 'service'), name: required(name, 'name'), phone: phoneOf(phone) };
      taken.add(slotId);
      bookings.push(booking);
      return booking;
    },

    takeMessage({ name, phone, reason }) {
      const message = { name: required(name, 'name'), phone: phoneOf(phone), reason: required(reason, 'reason') };
      messages.push(message);
      return message;
    },

    handOff({ reason, summary }) {
      const { name, role, phone } = business.handoff;
      const handoff = { to: name, role, phone, reason: required(reason, 'reason'), summary: required(summary, 'summary') };
      handoffs.push(handoff);
      return handoff;
    },
  };
}
