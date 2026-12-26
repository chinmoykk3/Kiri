import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(100),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  role: z.enum(['buyer', 'vendor']).default('buyer'),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6-digit code.');

export const verifyEmailSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  code: otpCodeSchema,
});

export const resendOtpSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  purpose: z.enum(['verify_email', 'reset_password']),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
});

export const resetPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  code: otpCodeSchema,
  newPassword: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

export const googleAuthSchema = z.object({
  credential: z.string().trim().min(20, 'Missing Google credential.'),
  role: z.enum(['buyer', 'vendor']).default('buyer'),
});
