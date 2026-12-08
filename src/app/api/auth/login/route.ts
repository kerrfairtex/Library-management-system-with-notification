import { NextResponse } from "next/server";
import { serverError } from "@/lib/server-error";
import {
  SESSION_COOKIE,
  createSessionToken,
  sessionCookieOptions,
} from "@/lib/auth";
import { clientIp, rateLimitAsync as rateLimit } from "@/lib/rate-limit";
import { authenticateUser } from "@/lib/store";

const LOGIN_MAX_PER_IP = 40;
const LOGIN_MAX_PER_EMAIL = 10;

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      // request.json() throws on malformed JSON — return a generic 400
      // instead of letting it surface as a 500 with the raw parser message.
      return NextResponse.json(
        { error: "The request couldn’t be read. Try again." },
        { status: 400 }
      );
    }
    const email = String((body as { email?: unknown }).email ?? "").trim();
    const password = String((body as { password?: unknown }).password ?? "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "Enter your email and password." },
        { status: 400 }
      );
    }

    // In-memory fixed-window throttling (per lambda instance — see
    // src/lib/rate-limit.ts for the documented limitation).
    const ip = clientIp(request);
    const ipLimit = await rateLimit(`login:ip:${ip}`, LOGIN_MAX_PER_IP);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts. Try again later." },
        { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } }
      );
    }
    const emailLimit = await rateLimit(
      `login:email:${email.toLowerCase()}`,
      LOGIN_MAX_PER_EMAIL
    );
    if (!emailLimit.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts for this account. Try again later." },
        { status: 429, headers: { "Retry-After": String(emailLimit.retryAfterSeconds) } }
      );
    }

    // Password first: an unknown email or wrong password always gets the same
    // answer, so nobody learns which emails have an account or a request.
    const user = await authenticateUser(email, password);
    if (!user) {
      return NextResponse.json(
        { error: "Wrong email or password." },
        { status: 401 }
      );
    }

    // Fail closed: only an approved (active) account may sign in. A request
    // waits until a librarian checks the school ID (src/lib/account-request.ts).
    if (user.status !== "active") {
      return NextResponse.json(
        { error: "Your account is waiting for a librarian to approve it. Bring your school ID to the library desk." },
        { status: 403 }
      );
    }

    const response = NextResponse.json({ user });
    response.cookies.set(
      SESSION_COOKIE,
      await createSessionToken(user.id),
      sessionCookieOptions()
    );
    return response;
  } catch (error) {
    return serverError("POST /api/auth/login", error, { error: "Sign-in didn’t work. Try again." }, 500);
  }
}
