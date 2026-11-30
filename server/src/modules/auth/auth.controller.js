import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { ApiError } from "../../utils/ApiError.js";
import { failIfInvalid } from "../../utils/validation.js";
import { User } from "../users/user.model.js";
import { validateLogin, validateRegister } from "./auth.validation.js";

// Compared against when the email is unknown, so a wrong email takes as long
// as a wrong password and response times don't reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

function createToken(user) {
  return jwt.sign({ sub: user.id }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

// POST /api/v1/auth/register
export async function register(req, res) {
  const { errors, value } = validateRegister(req.body);
  failIfInvalid(errors);

  if (await User.exists({ email: value.email })) {
    throw new ApiError(409, "An account with this email already exists");
  }

  const passwordHash = await bcrypt.hash(value.password, 10);
  const user = await User.create({ name: value.name, email: value.email, passwordHash });

  res.status(201).json({ success: true, data: { user, token: createToken(user) } });
}

// POST /api/v1/auth/login
export async function login(req, res) {
  const { errors, value } = validateLogin(req.body);
  failIfInvalid(errors);

  const user = await User.findOne({ email: value.email }).select("+passwordHash");
  // Always run bcrypt and use the same message, so the API doesn't reveal
  // which emails exist.
  const passwordMatches = await bcrypt.compare(value.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !passwordMatches) {
    throw new ApiError(401, "Email or password is incorrect");
  }

  res.json({ success: true, data: { user, token: createToken(user) } });
}

// GET /api/v1/auth/me (requires a token)
export function me(req, res) {
  res.json({ success: true, data: { user: req.user } });
}
