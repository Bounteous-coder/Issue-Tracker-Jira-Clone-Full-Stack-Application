const request = require("supertest");
const jwt = require("jsonwebtoken");
const app = require("../src/app");
const { createUser, signToken, uniqueEmail } = require("./setup");

describe("Auth", () => {
  describe("POST /api/auth/register", () => {
    it("registers a new user and returns user + token (201)", async () => {
      const email = uniqueEmail("register");
      const res = await request(app)
        .post("/api/auth/register")
        .send({ email, password: "Password123!", name: "New User" });

      expect(res.status).toBe(201);
      expect(res.body.user).toMatchObject({
        email,
        name: "New User",
        role: "DEVELOPER",
      });
      expect(res.body.user).toHaveProperty("id");
      expect(res.body.user).not.toHaveProperty("password");
      expect(typeof res.body.token).toBe("string");
      expect(res.body.token.length).toBeGreaterThan(0);
    });

    it("never leaks a bcrypt password hash in the response body", async () => {
      const email = uniqueEmail("nopass");
      const res = await request(app)
        .post("/api/auth/register")
        .send({ email, password: "Password123!", name: "No Pass" });

      expect(JSON.stringify(res.body)).not.toMatch(/\$2[aby]\$/);
    });

    it("rejects a duplicate email with 409", async () => {
      const email = uniqueEmail("dup");
      await request(app)
        .post("/api/auth/register")
        .send({ email, password: "Password123!", name: "First" });

      const res = await request(app)
        .post("/api/auth/register")
        .send({ email, password: "Password123!", name: "Second" });

      expect(res.status).toBe(409);
      expect(res.body.error).toBeDefined();
      expect(res.body.error.message).toEqual(expect.any(String));
    });

    it("rejects missing required fields with 400", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send({ email: uniqueEmail("missing") });

      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
    });

    it("rejects an obviously invalid email with 400", async () => {
      const res = await request(app)
        .post("/api/auth/register")
        .send({ email: "not-an-email", password: "Password123!", name: "Bad Email" });

      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/auth/login", () => {
    it("logs in with correct credentials (200)", async () => {
      const email = uniqueEmail("login");
      await request(app)
        .post("/api/auth/register")
        .send({ email, password: "Password123!", name: "Login User" });

      const res = await request(app)
        .post("/api/auth/login")
        .send({ email, password: "Password123!" });

      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe(email);
      expect(res.body.user).not.toHaveProperty("password");
      expect(typeof res.body.token).toBe("string");
    });

    it("rejects the wrong password with 401", async () => {
      const email = uniqueEmail("wrongpw");
      await request(app)
        .post("/api/auth/register")
        .send({ email, password: "Password123!", name: "Wrong PW" });

      const res = await request(app)
        .post("/api/auth/login")
        .send({ email, password: "TotallyWrongPassword!" });

      expect(res.status).toBe(401);
      expect(res.body.error).toBeDefined();
    });

    it("rejects an unknown email with 401", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({ email: uniqueEmail("unknown"), password: "Whatever123!" });

      expect(res.status).toBe(401);
    });

    it("rejects missing fields with 400", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({ email: uniqueEmail("nofields") });

      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/auth/logout", () => {
    it("returns { success: true } (stateless JWT, no server session)", async () => {
      const res = await request(app).post("/api/auth/logout");
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ success: true });
    });
  });

  describe("GET /api/auth/me", () => {
    it("returns the current user's profile for a valid token", async () => {
      const user = await createUser({ email: uniqueEmail("me"), role: "DEVELOPER" });
      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${signToken(user)}`);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      });
      expect(res.body).not.toHaveProperty("password");
    });

    it("rejects a missing token with 401", async () => {
      const res = await request(app).get("/api/auth/me");
      expect(res.status).toBe(401);
      expect(res.body.error).toBeDefined();
    });

    it("rejects a malformed token with 401", async () => {
      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", "Bearer not-a-real-token");
      expect(res.status).toBe(401);
    });

    it("rejects a token signed with the wrong secret with 401", async () => {
      const fakeToken = jwt.sign({ sub: "some-id", role: "DEVELOPER" }, "wrong-secret");
      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${fakeToken}`);
      expect(res.status).toBe(401);
    });

    it("rejects a missing 'Bearer ' scheme with 401", async () => {
      const user = await createUser({ email: uniqueEmail("noscheme") });
      const res = await request(app)
        .get("/api/auth/me")
        .set("Authorization", signToken(user)); // raw token, no "Bearer " prefix
      expect(res.status).toBe(401);
    });
  });
});
