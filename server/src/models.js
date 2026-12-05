import mongoose from 'mongoose'

const { Schema, model } = mongoose
const timestamps = { timestamps: true }
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name, required: true })
const spot = new Schema({ type: { type: String }, coordinates: [Number] }, { _id: false })
const place = new Schema({ name: String, lat: Number, lng: Number }, { _id: false })

const user = new Schema({
  email: { type: String, required: true, unique: true },
  phone: { type: String, unique: true, sparse: true }, // added with the profile
  name: String,
  workStatus: { type: String, enum: ['working', 'looking'] },
  hub: String, // name of the workplace, or where they want to work
  location: spot,
  company: String,
  role: String,
  about: String,
  skills: String,
  interests: String,
  askMe: String,
  links: [String],
  commute: new Schema({ home: place, leave: String, back: String, days: [Number] }, { _id: false }),
  targetRoles: String,
  experience: Number,
  upiId: String,
  resume: Schema.Types.ObjectId,
  blocked: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  suspended: { type: Boolean, default: false },
  isDemo: { type: Boolean, default: false },
  lastDay: String,
}, timestamps)
user.index({ location: '2dsphere' })
export const User = model('User', user)

export const LoginCode = model('LoginCode', new Schema({
  email: { type: String, unique: true },
  hash: String,
  tries: Number,
  sends: Number,
  sentAt: Date,
  validUntil: Date,
  expiresAt: { type: Date, expires: 0 },
}))

// What other people may see. Never add email, phone, location, commute or upiId here.
export const PUBLIC = 'name workStatus hub company role about skills interests askMe links isDemo'

const session = new Schema({
  user: ref('User'),
  token: { type: String, unique: true },
  previous: { type: String, index: true },
  rotatedAt: Date,
  expiresAt: { type: Date, expires: 0 },
})
export const Session = model('Session', session)

const ride = new Schema({
  driver: ref('User'),
  from: place,
  stops: [place],
  to: place,
  route: { type: { type: String, default: 'LineString' }, coordinates: [[Number]] },
  km: Number,
  date: String, // one-time rides
  days: [Number], // regular rides, 0 is Sunday
  time: String,
  seats: Number,
  pricePerKm: Number,
  active: { type: Boolean, default: true },
}, timestamps)
ride.index({ route: '2dsphere' })
export const Ride = model('Ride', ride)

const trip = new Schema({ ride: ref('Ride'), date: String, seatsLeft: Number })
trip.index({ ride: 1, date: 1 }, { unique: true })
export const Trip = model('Trip', trip)

const booking = new Schema({
  ride: ref('Ride'),
  driver: ref('User'),
  rider: ref('User'),
  date: String,
  time: String,
  from: place,
  stops: [place],
  to: place,
  km: Number,
  fare: Number,
  pin: String,
  status: { type: String, default: 'requested' },
  payment: String,
  refund: { type: String, default: 'none' },
  active: { type: Boolean, default: true },
  history: [{ _id: false, action: String, by: Schema.Types.ObjectId, at: Date }],
}, timestamps)
booking.index({ ride: 1, date: 1, rider: 1 }, { unique: true, partialFilterExpression: { active: true } })
export const Booking = model('Booking', booking)

// People sharing an auto or cab that one of them books in another app.
const cab = new Schema({
  host: ref('User'),
  members: [{ _id: false, user: ref('User'), from: place }], // includes the host
  seats: Number,
  to: place,
  route: { type: { type: String, default: 'LineString' }, coordinates: [[Number]] },
  date: String,
  time: String,
  plate: String,
  fare: Number,
  share: Number, // what each person owes
  booked: { type: Boolean, default: false },
  cancelled: { type: Boolean, default: false },
}, timestamps)
cab.index({ route: '2dsphere' })
cab.index({ 'members.user': 1 })
export const Cab = model('Cab', cab)

export const Connection = model('Connection', new Schema({
  pair: { type: String, unique: true },
  from: ref('User'),
  to: ref('User'),
  accepted: { type: Boolean, default: false },
}, timestamps))

const message = new Schema({ pair: String, from: ref('User'), to: ref('User'), text: String, read: { type: Boolean, default: false } }, timestamps)
message.index({ pair: 1, _id: 1 })
export const Message = model('Message', message)

const notification = new Schema({
  user: ref('User'),
  text: String,
  url: String,
  read: { type: Boolean, default: false },
  at: { type: Date, expires: '30d' },
})
notification.index({ user: 1, at: -1 })
export const Notification = model('Notification', notification)

// A browser where someone turned alerts on.
export const Device = model('Device', new Schema({
  user: ref('User'),
  endpoint: { type: String, unique: true },
  keys: { p256dh: String, auth: String },
}))
export const PushKeys = model('PushKeys', new Schema({ _id: String, publicKey: String, privateKey: String }))

export const Referral = model('Referral', new Schema({
  from: ref('User'),
  to: ref('User'),
  role: String,
  note: String,
  status: { type: String, default: 'sent' },
}, timestamps))

export const Report = model('Report', new Schema({
  from: ref('User'),
  about: ref('User'),
  reason: String,
  open: { type: Boolean, default: true },
}, timestamps))

const activity = new Schema({ user: ref('User'), day: String })
activity.index({ day: 1, user: 1 }, { unique: true })
export const DailyActivity = model('DailyActivity', activity)

// The same two people always get the same key, whoever started it.
export const pairKey = (a, b) => [String(a), String(b)].sort().join('_')

export async function hiddenFrom(user) {
  return [...user.blocked, ...(await User.distinct('_id', { blocked: user._id }))]
}
