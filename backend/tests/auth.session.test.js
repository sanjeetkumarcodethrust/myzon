import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import generateToken, {
  DEFAULT_JWT_EXPIRES_IN,
  getTokenExpiry,
} from "../utils/generateToken.js";
import {
  decodeJwtPayload,
  getStoredSessionExpiresAt,
  isStoredSessionValid,
  resolveSessionExpiry,
} from "../../frontend/src/utils/sessionExpiry.js";

test("Session Expiry Suite", async (t) => {
  await t.test("generateToken defaults to 1h when JWT_EXPIRES_IN is unset", () => {
    const prevSecret = process.env.JWT_SECRET;
    const prevExpires = process.env.JWT_EXPIRES_IN;
    try {
      process.env.JWT_SECRET = "test_secret_key";
      delete process.env.JWT_EXPIRES_IN;

      assert.equal(DEFAULT_JWT_EXPIRES_IN, "1h");
      const token = generateToken("user123");
      const decoded = jwt.verify(token, "test_secret_key");
      assert.equal(decoded.id, "user123");
      assert.equal(decoded.exp - decoded.iat, 3600);
      assert.equal(getTokenExpiry(token), decoded.exp * 1000);
    } finally {
      if (prevSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = prevSecret;
      if (prevExpires === undefined) delete process.env.JWT_EXPIRES_IN;
      else process.env.JWT_EXPIRES_IN = prevExpires;
    }
  });

  await t.test("resolveSessionExpiry caps long JWT and guest sessions at 1h max TTL", () => {
    const now = 1_700_000_000_000;
    const oneHourMs = 60 * 60 * 1000;

    // Simulate an older backend returning a 30-day JWT
    const thirtyDayToken = jwt.sign({ id: "u1" }, "s", { expiresIn: "30d" });
    const capped = resolveSessionExpiry({ token: thirtyDayToken }, now, oneHourMs);
    assert.equal(capped, now + oneHourMs);

    // Simulate a tokenless guest session
    const guestExpiry = resolveSessionExpiry({ name: "Guest Collector" }, now, oneHourMs);
    assert.equal(guestExpiry, now + oneHourMs);

    // Simulate a shorter 15m backend JWT -> uses shorter 15m expiry
    const shortToken = jwt.sign(
      { id: "u1", iat: Math.floor(now / 1000), exp: Math.floor(now / 1000) + 900 },
      "s"
    );
    const shortExpiry = resolveSessionExpiry({ token: shortToken }, now, oneHourMs);
    assert.equal(shortExpiry, now + 900 * 1000);
  });

  await t.test("isStoredSessionValid rejects expired and legacy logins without valid expiry", () => {
    const now = 1_700_000_000_000;
    const oneHourMs = 60 * 60 * 1000;

    // Legacy tokenless user (no expiresAt) -> must be cleared immediately
    assert.equal(
      isStoredSessionValid({ name: "Guest Collector", email: "guest@myzon.in" }, now, oneHourMs),
      false
    );

    // Legacy JWT user from 2 hours ago without expiresAt -> expired
    const oldToken = jwt.sign(
      { id: "u1", iat: Math.floor((now - 2 * oneHourMs) / 1000), exp: Math.floor((now + 10 * oneHourMs) / 1000) },
      "s"
    );
    assert.equal(isStoredSessionValid({ token: oldToken }, now, oneHourMs), false);

    // Explicit expired timestamp -> invalid
    const validToken = jwt.sign(
      { id: "u1", iat: Math.floor(now / 1000), exp: Math.floor((now + oneHourMs) / 1000) },
      "s"
    );
    assert.equal(
      isStoredSessionValid({ token: validToken, expiresAt: now - 1000 }, now, oneHourMs),
      false
    );

    // Valid active session -> valid
    const session = { token: validToken, expiresAt: now + oneHourMs };
    assert.equal(isStoredSessionValid(session, now, oneHourMs), true);
    assert.equal(getStoredSessionExpiresAt(session, oneHourMs), now + oneHourMs);
    assert.equal(decodeJwtPayload(validToken)?.id, "u1");
  });
});
