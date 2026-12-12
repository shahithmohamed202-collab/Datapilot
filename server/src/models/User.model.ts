import bcrypt from 'bcryptjs';
import mongoose, { Schema, type HydratedDocument, type Model } from 'mongoose';
import type { AccountStatus, SafeUserDto, UserRole } from '../types/auth.types';

export interface IRefreshTokenRecord {
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
  userAgent?: string;
}

export interface IUserProfile {
  title?: string;
  organization?: string;
  bio?: string;
  timezone?: string;
}

export interface IUser {
  name: string;
  email: string;
  passwordHash: string;
  profile: IUserProfile;
  role: UserRole;
  accountStatus: AccountStatus;
  emailVerified: boolean;
  emailVerificationTokenHash?: string | null;
  emailVerificationExpiresAt?: Date | null;
  passwordResetTokenHash?: string | null;
  passwordResetExpiresAt?: Date | null;
  refreshTokens: IRefreshTokenRecord[];
  lastLoginAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IUserMethods {
  comparePassword(candidatePassword: string): Promise<boolean>;
  toSafeDto(): SafeUserDto;
}

export type UserDocument = HydratedDocument<IUser, IUserMethods>;
type UserModelType = Model<IUser, object, IUserMethods>;

const refreshTokenSchema = new Schema<IRefreshTokenRecord>(
  {
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: Date.now },
    userAgent: { type: String },
  },
  { _id: false },
);

const userProfileSchema = new Schema<IUserProfile>(
  {
    title: { type: String, trim: true, maxlength: 100 },
    organization: { type: String, trim: true, maxlength: 120 },
    bio: { type: String, trim: true, maxlength: 500 },
    timezone: { type: String, trim: true, maxlength: 64 },
  },
  { _id: false },
);

const userSchema = new Schema<IUser, UserModelType, IUserMethods>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    profile: {
      type: userProfileSchema,
      default: () => ({}),
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    accountStatus: {
      type: String,
      enum: ['active', 'suspended', 'deleted'],
      default: 'active',
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    emailVerificationTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    emailVerificationExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
    passwordResetTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    passwordResetExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
    refreshTokens: {
      type: [refreshTokenSchema],
      default: [],
      select: false,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.passwordHash;
        delete ret.emailVerificationTokenHash;
        delete ret.emailVerificationExpiresAt;
        delete ret.passwordResetTokenHash;
        delete ret.passwordResetExpiresAt;
        delete ret.refreshTokens;
        delete ret.__v;
        return ret;
      },
    },
  },
);

userSchema.methods.comparePassword = async function comparePassword(
  candidatePassword: string,
): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.passwordHash);
};

userSchema.methods.toSafeDto = function toSafeDto(): SafeUserDto {
  return {
    id: String(this._id),
    name: this.name,
    email: this.email,
    role: this.role,
    accountStatus: this.accountStatus,
    emailVerified: this.emailVerified,
    profile: {
      title: this.profile?.title,
      organization: this.profile?.organization,
      bio: this.profile?.bio,
      timezone: this.profile?.timezone,
    },
    lastLoginAt: this.lastLoginAt ? this.lastLoginAt.toISOString() : null,
    createdAt: this.createdAt.toISOString(),
    updatedAt: this.updatedAt.toISOString(),
  };
};

export const UserModel =
  (mongoose.models.User as UserModelType | undefined) ??
  mongoose.model<IUser, UserModelType>('User', userSchema);
