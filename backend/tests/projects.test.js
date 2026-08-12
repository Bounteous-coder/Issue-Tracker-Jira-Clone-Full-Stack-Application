const request = require("supertest");
const app = require("../src/app");
const { createUser, signToken, createProject, addMember, uniqueEmail } = require("./setup");

const auth = (user) => `Bearer ${signToken(user)}`;
const NIL_UUID = "00000000-0000-0000-0000-000000000000";

describe("Projects", () => {
  describe("POST /api/projects", () => {
    it("creates a project and makes the creator an ADMIN member (201)", async () => {
      const user = await createUser({ email: uniqueEmail("pcreate") });
      const res = await request(app)
        .post("/api/projects")
        .set("Authorization", auth(user))
        .send({ name: "Alpha", description: "First project" });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ name: "Alpha", description: "First project" });
      expect(res.body).toHaveProperty("id");

      // Creator should now be able to read it back as a member.
      const getRes = await request(app)
        .get(`/api/projects/${res.body.id}`)
        .set("Authorization", auth(user));
      expect(getRes.status).toBe(200);
    });

    it("rejects a missing name with 400", async () => {
      const user = await createUser({ email: uniqueEmail("pcreate2") });
      const res = await request(app)
        .post("/api/projects")
        .set("Authorization", auth(user))
        .send({ description: "no name" });
      expect(res.status).toBe(400);
    });

    it("rejects unauthenticated requests with 401", async () => {
      const res = await request(app).post("/api/projects").send({ name: "Nope" });
      expect(res.status).toBe(401);
    });
  });

  describe("GET /api/projects", () => {
    it("returns only projects the current user is a member of", async () => {
      const member = await createUser({ email: uniqueEmail("list1") });
      const visible = await createProject({ name: "Visible", ownerId: member.id });
      await createProject({ name: "Hidden" }); // member is not part of this one

      const res = await request(app).get("/api/projects").set("Authorization", auth(member));
      expect(res.status).toBe(200);

      const items = Array.isArray(res.body) ? res.body : res.body.data;
      expect(Array.isArray(items)).toBe(true);
      const names = items.map((p) => p.name);
      expect(names).toContain(visible.name);
      expect(names).not.toContain("Hidden");
    });

    it("rejects unauthenticated requests with 401", async () => {
      const res = await request(app).get("/api/projects");
      expect(res.status).toBe(401);
    });
  });

  describe("GET /api/projects/:id", () => {
    it("returns the project for a member (200)", async () => {
      const user = await createUser({ email: uniqueEmail("get1") });
      const project = await createProject({ name: "Beta", ownerId: user.id });
      const res = await request(app)
        .get(`/api/projects/${project.id}`)
        .set("Authorization", auth(user));
      expect(res.status).toBe(200);
      expect(res.body.id).toBe(project.id);
    });

    it("forbids a non-member (403)", async () => {
      const owner = await createUser({ email: uniqueEmail("get2a") });
      const outsider = await createUser({ email: uniqueEmail("get2b") });
      const project = await createProject({ name: "Gamma", ownerId: owner.id });

      const res = await request(app)
        .get(`/api/projects/${project.id}`)
        .set("Authorization", auth(outsider));
      expect(res.status).toBe(403);
    });

    it("returns 404 for a nonexistent project", async () => {
      const user = await createUser({ email: uniqueEmail("get3") });
      const res = await request(app)
        .get(`/api/projects/${NIL_UUID}`)
        .set("Authorization", auth(user));
      expect(res.status).toBe(404);
    });
  });

  describe("PATCH /api/projects/:id", () => {
    it("allows the project ADMIN to update it", async () => {
      const admin = await createUser({ email: uniqueEmail("patch1") });
      const project = await createProject({ name: "Delta", ownerId: admin.id });
      const res = await request(app)
        .patch(`/api/projects/${project.id}`)
        .set("Authorization", auth(admin))
        .send({ name: "Delta Updated" });
      expect(res.status).toBe(200);
      expect(res.body.name).toBe("Delta Updated");
    });

    it("allows a PROJECT_MANAGER member to update it", async () => {
      const admin = await createUser({ email: uniqueEmail("patch2a") });
      const pm = await createUser({ email: uniqueEmail("patch2b") });
      const project = await createProject({ name: "Epsilon", ownerId: admin.id });
      await addMember(project.id, pm.id, "PROJECT_MANAGER");

      const res = await request(app)
        .patch(`/api/projects/${project.id}`)
        .set("Authorization", auth(pm))
        .send({ description: "updated by PM" });
      expect(res.status).toBe(200);
    });

    it("forbids a DEVELOPER member from updating it (403)", async () => {
      const admin = await createUser({ email: uniqueEmail("patch3a") });
      const dev = await createUser({ email: uniqueEmail("patch3b") });
      const project = await createProject({ name: "Zeta", ownerId: admin.id });
      await addMember(project.id, dev.id, "DEVELOPER");

      const res = await request(app)
        .patch(`/api/projects/${project.id}`)
        .set("Authorization", auth(dev))
        .send({ name: "Hacked" });
      expect(res.status).toBe(403);
    });

    it("returns 404 patching a nonexistent project", async () => {
      const user = await createUser({ email: uniqueEmail("patch4") });
      const res = await request(app)
        .patch(`/api/projects/${NIL_UUID}`)
        .set("Authorization", auth(user))
        .send({ name: "Ghost" });
      expect(res.status).toBe(404);
    });
  });

  describe("DELETE /api/projects/:id", () => {
    it("allows the project ADMIN to delete it", async () => {
      const admin = await createUser({ email: uniqueEmail("del1") });
      const project = await createProject({ name: "Eta", ownerId: admin.id });
      const res = await request(app)
        .delete(`/api/projects/${project.id}`)
        .set("Authorization", auth(admin));
      expect([200, 204]).toContain(res.status);
    });

    it("forbids a PROJECT_MANAGER member from deleting it (403)", async () => {
      const admin = await createUser({ email: uniqueEmail("del2a") });
      const pm = await createUser({ email: uniqueEmail("del2b") });
      const project = await createProject({ name: "Theta", ownerId: admin.id });
      await addMember(project.id, pm.id, "PROJECT_MANAGER");

      const res = await request(app)
        .delete(`/api/projects/${project.id}`)
        .set("Authorization", auth(pm));
      expect(res.status).toBe(403);
    });

    it("forbids a DEVELOPER member from deleting it (403)", async () => {
      const admin = await createUser({ email: uniqueEmail("del3a") });
      const dev = await createUser({ email: uniqueEmail("del3b") });
      const project = await createProject({ name: "Iota", ownerId: admin.id });
      await addMember(project.id, dev.id, "DEVELOPER");

      const res = await request(app)
        .delete(`/api/projects/${project.id}`)
        .set("Authorization", auth(dev));
      expect(res.status).toBe(403);
    });

    it("returns 404 deleting a nonexistent project", async () => {
      const admin = await createUser({ email: uniqueEmail("del4") });
      const res = await request(app)
        .delete(`/api/projects/${NIL_UUID}`)
        .set("Authorization", auth(admin));
      expect(res.status).toBe(404);
    });
  });

  describe("POST /api/projects/:id/members", () => {
    it("allows the ADMIN to add a member", async () => {
      const admin = await createUser({ email: uniqueEmail("mem1a") });
      const newMember = await createUser({ email: uniqueEmail("mem1b") });
      const project = await createProject({ name: "Kappa", ownerId: admin.id });

      const res = await request(app)
        .post(`/api/projects/${project.id}/members`)
        .set("Authorization", auth(admin))
        .send({ userId: newMember.id, role: "DEVELOPER" });
      expect(res.status).toBe(201);
    });

    it("forbids a DEVELOPER from adding a member (403)", async () => {
      const admin = await createUser({ email: uniqueEmail("mem2a") });
      const dev = await createUser({ email: uniqueEmail("mem2b") });
      const target = await createUser({ email: uniqueEmail("mem2c") });
      const project = await createProject({ name: "Lambda", ownerId: admin.id });
      await addMember(project.id, dev.id, "DEVELOPER");

      const res = await request(app)
        .post(`/api/projects/${project.id}/members`)
        .set("Authorization", auth(dev))
        .send({ userId: target.id, role: "DEVELOPER" });
      expect(res.status).toBe(403);
    });

    it("rejects a missing userId with 400", async () => {
      const admin = await createUser({ email: uniqueEmail("mem3") });
      const project = await createProject({ name: "Mu", ownerId: admin.id });

      const res = await request(app)
        .post(`/api/projects/${project.id}/members`)
        .set("Authorization", auth(admin))
        .send({ role: "DEVELOPER" });
      expect(res.status).toBe(400);
    });
  });

  describe("DELETE /api/projects/:id/members/:userId", () => {
    it("allows the ADMIN to remove a member", async () => {
      const admin = await createUser({ email: uniqueEmail("rm1a") });
      const member = await createUser({ email: uniqueEmail("rm1b") });
      const project = await createProject({ name: "Nu", ownerId: admin.id });
      await addMember(project.id, member.id, "DEVELOPER");

      const res = await request(app)
        .delete(`/api/projects/${project.id}/members/${member.id}`)
        .set("Authorization", auth(admin));
      expect([200, 204]).toContain(res.status);
    });

    it("forbids a DEVELOPER from removing a member (403)", async () => {
      const admin = await createUser({ email: uniqueEmail("rm2a") });
      const dev = await createUser({ email: uniqueEmail("rm2b") });
      const member = await createUser({ email: uniqueEmail("rm2c") });
      const project = await createProject({ name: "Xi", ownerId: admin.id });
      await addMember(project.id, dev.id, "DEVELOPER");
      await addMember(project.id, member.id, "DEVELOPER");

      const res = await request(app)
        .delete(`/api/projects/${project.id}/members/${member.id}`)
        .set("Authorization", auth(dev));
      expect(res.status).toBe(403);
    });
  });
});
