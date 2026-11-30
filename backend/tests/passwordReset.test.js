const request = require("supertest");
const app = require("../src/app");
const mailer = require("../src/utils/mailer");
const { generateResetToken } = require("../src/utils/resetToken");
const { prisma, createUser, uniqueEmail } = require("./setup");

const GENERIC_MESSAGE =
  "If an account exists for that email, a password reset link has been sent.";

/** Pulls the raw token out of the reset link in the captured email. */
function tokenFromMail(sendMailSpy) {
  const { text } = sendMailSpy.mock.calls[0][0];
  const match = text.match(/reset-password\?token=([a-f0-9]+)/);
  return match && match[1];
}

describe("Password reset", () => {
  let sendMailSpy;

  beforeEach(() => {
    sendMailSpy = jest.spyOn(mailer, "sendMail").mockResolvedValue();
  });

  afterEach(() => {
    sendMailSpy.mockRestore();
  });

  describe("POST /api/auth/forgot-password", () => {
    it("emails a reset link to a registered user (200)", async () => {
      const user = await createUser({ email: uniqueEmail("forgot") });

      const res = await request(app)
        .post("/api/auth/forgot-password")
        .send({ email: user.email });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe(GENERIC_MESSAGE);
      expect(sendMailSpy).toHaveBeenCalledTimes(1);
      expect(sendMailSpy.mock.calls[0][0].to).toBe(user.email);
      expect(tokenFromMail(sendMailSpy)).toMatch(/^[a-f0-9]{64}$/);
    });

    it("stores only a hash of the token, never the raw token", async () => {
      const user = await createUser({ email: uniqueEmail("hash") });
      await request(app).post("/api/auth/forgot-password").send({ email: user.email });

      const rawToken = tokenFromMail(sendMailSpy);
      const rows = await prisma.passwordResetToken.findMany({ where: { userId: user.id } });

      expect(rows).toHaveLength(1);
      expect(rows[0].tokenHash).not.toBe(rawToken);
    });

    it("gives the same response for an unknown email and sends nothing", async () => {
      const res = await request(app)
        .post("/api/auth/forgot-password")
        .send({ email: uniqueEmail("nobody") });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe(GENERIC_MESSAGE);
      expect(sendMailSpy).not.toHaveBeenCalled();
    });

    it("rejects an invalid email with 400", async () => {
      const res = await request(app)
        .post("/api/auth/forgot-password")
        .send({ email: "not-an-email" });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("invalidates the previous link when a new one is requested", async () => {
      const user = await createUser({ email: uniqueEmail("twice") });
      await request(app).post("/api/auth/forgot-password").send({ email: user.email });
      const firstToken = tokenFromMail(sendMailSpy);
      sendMailSpy.mockClear();
      await request(app).post("/api/auth/forgot-password").send({ email: user.email });

      const res = await request(app)
        .post("/api/auth/reset-password")
        .send({ token: firstToken, password: "BrandNew123!" });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("INVALID_RESET_TOKEN");
    });

    it("still answers 200 if the email fails to send", async () => {
      const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
      sendMailSpy.mockRejectedValue(new Error("SMTP down"));
      const user = await createUser({ email: uniqueEmail("smtpdown") });

      const res = await request(app)
        .post("/api/auth/forgot-password")
        .send({ email: user.email });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe(GENERIC_MESSAGE);
      errorSpy.mockRestore();
    });
  });

  describe("POST /api/auth/reset-password", () => {
    async function requestToken(user) {
      await request(app).post("/api/auth/forgot-password").send({ email: user.email });
      return tokenFromMail(sendMailSpy);
    }

    it("sets a new password that works for login, and the old one stops working", async () => {
      const user = await createUser({ email: uniqueEmail("reset"), password: "OldPassword1!" });
      const token = await requestToken(user);

      const res = await request(app)
        .post("/api/auth/reset-password")
        .send({ token, password: "NewPassword1!" });
      expect(res.status).toBe(200);

      const oldLogin = await request(app)
        .post("/api/auth/login")
        .send({ email: user.email, password: "OldPassword1!" });
      const newLogin = await request(app)
        .post("/api/auth/login")
        .send({ email: user.email, password: "NewPassword1!" });

      expect(oldLogin.status).toBe(401);
      expect(newLogin.status).toBe(200);
    });

    it("rejects a token that has already been used", async () => {
      const user = await createUser({ email: uniqueEmail("reuse") });
      const token = await requestToken(user);

      await request(app).post("/api/auth/reset-password").send({ token, password: "NewPassword1!" });
      const res = await request(app)
        .post("/api/auth/reset-password")
        .send({ token, password: "Another123!" });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("INVALID_RESET_TOKEN");
    });

    it("rejects an expired token", async () => {
      const user = await createUser({ email: uniqueEmail("expired") });
      const { token, tokenHash } = generateResetToken();
      await prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() - 1000) },
      });

      const res = await request(app)
        .post("/api/auth/reset-password")
        .send({ token, password: "NewPassword1!" });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("INVALID_RESET_TOKEN");
    });

    it("rejects an unknown token", async () => {
      const res = await request(app)
        .post("/api/auth/reset-password")
        .send({ token: "deadbeef", password: "NewPassword1!" });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("INVALID_RESET_TOKEN");
    });

    it("rejects a short password with 400 and leaves the token usable", async () => {
      const user = await createUser({ email: uniqueEmail("short") });
      const token = await requestToken(user);

      const shortRes = await request(app)
        .post("/api/auth/reset-password")
        .send({ token, password: "short" });
      expect(shortRes.status).toBe(400);
      expect(shortRes.body.error.code).toBe("VALIDATION_ERROR");

      const okRes = await request(app)
        .post("/api/auth/reset-password")
        .send({ token, password: "LongEnough1!" });
      expect(okRes.status).toBe(200);
    });

    it("rejects a missing token with 400", async () => {
      const res = await request(app)
        .post("/api/auth/reset-password")
        .send({ password: "NewPassword1!" });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });
  });
});
