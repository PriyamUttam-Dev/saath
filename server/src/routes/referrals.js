import express, { Router } from 'express'
import mongoose from 'mongoose'
import { z } from 'zod'
import { isAdmin } from '../auth.js'
import { fail } from '../http.js'
import { hiddenFrom, PUBLIC, Referral, Report, User } from '../models.js'
import { tell } from '../tell.js'

const WEEKLY_LIMIT = 5
const files = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'resumes' })

export async function deleteResume(user) {
  if (user.resume) await files().delete(user.resume)
}

export const referrals = Router()

referrals.get('/', async (req, res) => {
  const me = req.user._id
  const details = `${PUBLIC} skills targetRoles experience resume`
  const found = await Referral.find({ $or: [{ from: me }, { to: me }] }).sort('-_id').limit(100)
    .populate('from', details).populate('to', PUBLIC)
  res.json(found.filter((r) => r.from && r.to).map((r) => ({ ...r.toObject(), received: r.to._id.equals(me) })))
})

referrals.post('/', async (req, res) => {
  const { to, role, note } = z.object({
    to: z.string(),
    role: z.string().trim().min(2, 'Enter the job you want').max(100),
    note: z.string().trim().max(500, 'Keep your note under 500 characters').default(''),
  }).parse(req.body)
  const me = req.user._id
  const person = await User.findOne({ _id: to, workStatus: 'working', suspended: false })
  if (!person || person._id.equals(me) || (await hiddenFrom(req.user)).some((id) => id.equals(person._id))) {
    fail(404, 'This person can’t take referral requests')
  }
  const thisWeek = await Referral.countDocuments({ from: me, createdAt: { $gt: new Date(Date.now() - 7 * 864e5) } })
  if (thisWeek >= WEEKLY_LIMIT) fail(429, `You can ask for ${WEEKLY_LIMIT} referrals a week`)
  if (await Referral.exists({ from: me, to: person._id, status: 'sent' })) fail(409, 'You’ve already asked this person')
  await Referral.create({ from: me, to: person._id, role, note })
  await tell([person._id], `${req.user.name} asked you for a referral`, '/people?tab=referrals')
  res.status(201).json({ ok: true })
})

const STEPS = { accepted: ['sent'], declined: ['sent', 'accepted'], referred: ['accepted'] }

referrals.post('/:id/:status', async (req, res) => {
  const { id, status } = req.params
  if (!Object.hasOwn(STEPS, status)) fail(404, 'Not found')
  const changed = await Referral.findOneAndUpdate({ _id: id, to: req.user._id, status: { $in: STEPS[status] } }, { status })
  if (!changed) fail(409, 'This has already changed. Check the latest status.')
  await tell([changed.from], `${req.user.name} ${status === 'referred' ? 'referred you' : `${status} your referral request`}`, '/people?tab=referrals')
  res.json({ ok: true })
})

export const resumes = Router()

resumes.put('/', express.raw({ type: 'application/pdf', limit: '2mb' }), async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.subarray(0, 5).equals(Buffer.from('%PDF-'))) fail(400, 'Choose a PDF file')
  const upload = files().openUploadStream('resume.pdf')
  await new Promise((resolve, reject) => upload.on('error', reject).end(req.body, resolve))
  await User.updateOne({ _id: req.user._id }, { resume: upload.id })
  await deleteResume(req.user)
  res.json({ ok: true })
})

resumes.get('/:userId', async (req, res) => {
  const owner = await User.findById(req.params.userId)
  const me = req.user._id
  const allowed = owner?.resume && (owner._id.equals(me) || owner.resumePublic
    || (await Referral.exists({ from: owner._id, to: me, status: { $ne: 'declined' } }))
    || (isAdmin(req.user) && (await Report.exists({ about: owner._id, open: true }))))
  if (!allowed) fail(404, 'Resume not found')
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="resume.pdf"', 'Cache-Control': 'private, no-store' })
  files().openDownloadStream(owner.resume).on('error', () => res.destroy()).pipe(res)
})
