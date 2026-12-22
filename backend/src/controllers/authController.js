import crypto from 'node:crypto';
import { z } from 'zod';
import { OAuth2Client } from 'google-auth-library';
import { env } from '../config/env.js';
import { User } from '../models/index.js';
import { setAuthCookie, clearAuthCookie } from '../middleware/auth.js';
import { sendPasswordResetEmail, sendWelcomeEmail } from '../services/email.js';
import { ApiError, asyncHandler } from '../utils/http.js';

const password = z
  .string()
  .min(8, 'Le mot de passe doit contenir au moins 8 caractères')
  .max(128)
  .regex(/[A-Za-z]/, 'Le mot de passe doit contenir une lettre')
  .regex(/\d/, 'Le mot de passe doit contenir un chiffre');

export const schemas = {
  register: z.object({
    name: z.string().trim().min(2, 'Nom trop court').max(80),
    email: z.string().trim().toLowerCase().email('Email invalide'),
    password,
  }),
  login: z.object({
    email: z.string().trim().toLowerCase().email('Email invalide'),
    password: z.string().min(1, 'Mot de passe requis'),
  }),
  google: z.object({ credential: z.string().min(10) }),
  forgot: z.object({ email: z.string().trim().toLowerCase().email('Email invalide') }),
  reset: z.object({ password }),
  profile: z.object({
    name: z.string().trim().min(2).max(80).optional(),
    phone: z.string().trim().max(30).optional(),
  }),
  changePassword: z.object({ currentPassword: z.string().optional(), newPassword: password }),
  address: z.object({
    fullName: z.string().trim().max(80).optional(),
    phone: z.string().trim().max(30).optional(),
    street: z.string().trim().min(3, 'Adresse requise').max(200),
    city: z.string().trim().min(1, 'Ville requise').max(80),
    state: z.string().trim().max(80).optional(),
    postalCode: z.string().trim().min(2, 'Code postal requis').max(20),
    country: z.string().trim().min(2, 'Pays requis').max(80),
    isDefault: z.boolean().optional(),
  }),
};

const respondWithUser = (res, user, status = 200) => {
  setAuthCookie(res, user);
  res.status(status).json({ user });
};

export const register = asyncHandler(async (req, res) => {
  const { name, email, password: pwd } = req.body;
  if (await User.exists({ email })) throw ApiError.conflict('Cet email est déjà utilisé');
  const user = await User.create({ name, email, password: pwd, lastLoginAt: new Date() });
  sendWelcomeEmail(user);
  respondWithUser(res, user, 201);
});

export const login = asyncHandler(async (req, res) => {
  const { email, password: pwd } = req.body;
  const user = await User.findOne({ email }).select('+password');
  if (!user || !user.isActive || !(await user.comparePassword(pwd))) {
    throw ApiError.unauthorized('Email ou mot de passe incorrect');
  }
  user.lastLoginAt = new Date();
  await user.save();
  respondWithUser(res, user);
});

const googleClient = env.googleClientId ? new OAuth2Client(env.googleClientId) : null;

// FR-1.1: Google OAuth — the client sends the Google ID token, verified server-side.
export const googleLogin = asyncHandler(async (req, res) => {
  if (!googleClient) throw ApiError.badRequest('Connexion Google non configurée');
  const ticket = await googleClient
    .verifyIdToken({ idToken: req.body.credential, audience: env.googleClientId })
    .catch(() => null);
  const payload = ticket?.getPayload();
  if (!payload?.email || !payload.email_verified) throw ApiError.unauthorized('Jeton Google invalide');

  let user = await User.findOne({ $or: [{ googleId: payload.sub }, { email: payload.email.toLowerCase() }] });
  let created = false;
  if (!user) {
    user = new User({ name: payload.name || payload.email.split('@')[0], email: payload.email, googleId: payload.sub });
    created = true;
  } else if (!user.isActive) {
    throw ApiError.forbidden('Compte désactivé');
  }
  user.googleId = payload.sub;
  user.avatar = user.avatar || payload.picture;
  user.lastLoginAt = new Date();
  await user.save();
  if (created) sendWelcomeEmail(user);
  respondWithUser(res, user, created ? 201 : 200);
});

export const logout = (_req, res) => {
  clearAuthCookie(res);
  res.json({ message: 'Déconnecté' });
};

export const me = (req, res) => res.json({ user: req.user });

export const forgotPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  if (user?.isActive) {
    const token = user.createPasswordResetToken();
    await user.save({ validateBeforeSave: false });
    await sendPasswordResetEmail(user, token);
  }
  // Same answer whether or not the account exists (no user enumeration).
  res.json({ message: 'Si un compte existe pour cet email, un lien de réinitialisation a été envoyé.' });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const hashed = crypto.createHash('sha256').update(req.params.token).digest('hex');
  const user = await User.findOne({ passwordResetToken: hashed, passwordResetExpires: { $gt: new Date() } });
  if (!user) throw ApiError.badRequest('Lien invalide ou expiré');
  user.password = req.body.password;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  await user.save();
  respondWithUser(res, user);
});

export const updateProfile = asyncHandler(async (req, res) => {
  Object.assign(req.user, req.body);
  await req.user.save();
  res.json({ user: req.user });
});

export const changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (user.password && !(await user.comparePassword(req.body.currentPassword || ''))) {
    throw ApiError.badRequest('Mot de passe actuel incorrect');
  }
  user.password = req.body.newPassword;
  await user.save();
  respondWithUser(res, user);
});

const normalizeDefault = (user, chosen) => {
  if (chosen?.isDefault || user.addresses.length === 1) {
    user.addresses.forEach((a) => (a.isDefault = a._id.equals(chosen._id)));
  } else if (!user.addresses.some((a) => a.isDefault) && user.addresses[0]) {
    user.addresses[0].isDefault = true;
  }
};

export const addAddress = asyncHandler(async (req, res) => {
  if (req.user.addresses.length >= 10) throw ApiError.badRequest('Maximum 10 adresses');
  req.user.addresses.push(req.body);
  normalizeDefault(req.user, req.user.addresses.at(-1));
  await req.user.save();
  res.status(201).json({ addresses: req.user.addresses, address: req.user.addresses.at(-1) });
});

export const updateAddress = asyncHandler(async (req, res) => {
  const address = req.user.addresses.id(req.params.addressId);
  if (!address) throw ApiError.notFound('Adresse introuvable');
  address.set(req.body);
  normalizeDefault(req.user, address);
  await req.user.save();
  res.json({ addresses: req.user.addresses });
});

export const deleteAddress = asyncHandler(async (req, res) => {
  const address = req.user.addresses.id(req.params.addressId);
  if (!address) throw ApiError.notFound('Adresse introuvable');
  address.deleteOne();
  normalizeDefault(req.user, null);
  await req.user.save();
  res.json({ addresses: req.user.addresses });
});
