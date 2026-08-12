const request = require("supertest");
const app = require("../src/app");
const { createUser, signToken, createProject, addMember, uniqueEmail } = require("./setup");

const auth = (user) => `Bearer ${signToken(user)}`;
const NIL_UUID = "00000000-0000-0000-0000-000000000000";

/**
 * A project with:
 *  - `admin`: creator, holds project-scoped ADMIN role.
 *  - `dev`: a DEVELOPER project member.
 *  - `outsider`: a registered user who is not a member of the project.
 */
async function setupProjectWithMembers() {
  const admin = await createUser({ email: uniqueEmail("label-admin"), role: "DEVELOPER" });
  const project = await createProject({ name: "Label Test Project", ownerId: admin.id });
  const dev = await createUser({ email: uniqueEmail("label-dev") });
  await addMember(project.id, dev.id, "DEVELOPER");
  const outsider = await createUser({ email: uniqueEmail("label-outsider") });
  return { admin, project, dev, outsider };
}

describe("Labels", () => {
  describe("POST /api/projects/:projectId/labels", () => {
    it("creates a label for a project member (201)", async () => {
      const { admin, project } = await setupProjectWithMembers();
      const res = await request(app)
        .post(`/api/projects/${project.id}/labels`)
        .set("Authorization", auth(admin))
        .send({ name: "bug", color: "#FF0000" });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ name: "bug", color: "#FF0000", projectId: project.id });
      expect(res.body).toHaveProperty("id");
    });

    it("allows a DEVELOPER project member to create a label", async () => {
      const { project, dev } = await setupProjectWithMembers();
      const res = await request(app)
        .post(`/api/projects/${project.id}/labels`)
        .set("Authorization", auth(dev))
        .send({ name: "feature" });

      expect(res.status).toBe(201);
      expect(res.body.name).toBe("feature");
      // No color supplied -> falls back to the Prisma schema default.
      expect(res.body.color).toBe("#999999");
    });

    it("rejects a duplicate name within the same project with 409", async () => {
      const { admin, project } = await setupProjectWithMembers();
      await request(app)
        .post(`/api/projects/${project.id}/labels`)
        .set("Authorization", auth(admin))
        .send({ name: "duplicate" });

      const res = await request(app)
        .post(`/api/projects/${project.id}/labels`)
        .set("Authorization", auth(admin))
        .send({ name: "duplicate" });

      expect(res.status).toBe(409);
      expect(res.body.error).toBeDefined();
    });

    it("allows the same label name in two different projects", async () => {
      const { admin, project } = await setupProjectWithMembers();
      const otherProject = await createProject({ name: "Other Project", ownerId: admin.id });

      await request(app)
        .post(`/api/projects/${project.id}/labels`)
        .set("Authorization", auth(admin))
        .send({ name: "shared-name" });

      const res = await request(app)
        .post(`/api/projects/${otherProject.id}/labels`)
        .set("Authorization", auth(admin))
        .send({ name: "shared-name" });

      expect(res.status).toBe(201);
    });

    it("rejects a non-member with 403", async () => {
      const { project, outsider } = await setupProjectWithMembers();
      const res = await request(app)
        .post(`/api/projects/${project.id}/labels`)
        .set("Authorization", auth(outsider))
        .send({ name: "should-fail" });
      expect(res.status).toBe(403);
    });

    it("rejects an empty name with 400", async () => {
      const { admin, project } = await setupProjectWithMembers();
      const res = await request(app)
        .post(`/api/projects/${project.id}/labels`)
        .set("Authorization", auth(admin))
        .send({ name: "" });
      expect(res.status).toBe(400);
    });

    it("rejects a missing name with 400", async () => {
      const { admin, project } = await setupProjectWithMembers();
      const res = await request(app)
        .post(`/api/projects/${project.id}/labels`)
        .set("Authorization", auth(admin))
        .send({ color: "#00FF00" });
      expect(res.status).toBe(400);
    });

    it("rejects an invalid color with 400", async () => {
      const { admin, project } = await setupProjectWithMembers();
      const res = await request(app)
        .post(`/api/projects/${project.id}/labels`)
        .set("Authorization", auth(admin))
        .send({ name: "bad-color", color: "not-a-color" });
      expect(res.status).toBe(400);
    });

    it("returns 404 for a nonexistent project", async () => {
      const admin = await createUser({ email: uniqueEmail("label-noproj") });
      const res = await request(app)
        .post(`/api/projects/${NIL_UUID}/labels`)
        .set("Authorization", auth(admin))
        .send({ name: "orphan" });
      expect(res.status).toBe(404);
    });

    it("rejects unauthenticated requests with 401", async () => {
      const { project } = await setupProjectWithMembers();
      const res = await request(app)
        .post(`/api/projects/${project.id}/labels`)
        .send({ name: "no-auth" });
      expect(res.status).toBe(401);
    });
  });

  describe("GET /api/projects/:projectId/labels", () => {
    it("lists labels for a project member", async () => {
      const { admin, project, dev } = await setupProjectWithMembers();
      await request(app)
        .post(`/api/projects/${project.id}/labels`)
        .set("Authorization", auth(admin))
        .send({ name: "backend" });
      await request(app)
        .post(`/api/projects/${project.id}/labels`)
        .set("Authorization", auth(admin))
        .send({ name: "frontend" });

      const res = await request(app)
        .get(`/api/projects/${project.id}/labels`)
        .set("Authorization", auth(dev));

      expect(res.status).toBe(200);
      const items = Array.isArray(res.body) ? res.body : res.body.data;
      expect(Array.isArray(items)).toBe(true);
      const names = items.map((l) => l.name);
      expect(names).toEqual(expect.arrayContaining(["backend", "frontend"]));
    });

    it("rejects a non-member with 403", async () => {
      const { project, outsider } = await setupProjectWithMembers();
      const res = await request(app)
        .get(`/api/projects/${project.id}/labels`)
        .set("Authorization", auth(outsider));
      expect(res.status).toBe(403);
    });

    it("rejects unauthenticated requests with 401", async () => {
      const { project } = await setupProjectWithMembers();
      const res = await request(app).get(`/api/projects/${project.id}/labels`);
      expect(res.status).toBe(401);
    });
  });

  describe("DELETE /api/projects/:projectId/labels/:id", () => {
    it("allows the project ADMIN to delete a label", async () => {
      const { admin, project } = await setupProjectWithMembers();
      const createRes = await request(app)
        .post(`/api/projects/${project.id}/labels`)
        .set("Authorization", auth(admin))
        .send({ name: "to-delete" });

      const res = await request(app)
        .delete(`/api/projects/${project.id}/labels/${createRes.body.id}`)
        .set("Authorization", auth(admin));
      expect([200, 204]).toContain(res.status);

      const listRes = await request(app)
        .get(`/api/projects/${project.id}/labels`)
        .set("Authorization", auth(admin));
      const items = Array.isArray(listRes.body) ? listRes.body : listRes.body.data;
      expect(items.map((l) => l.id)).not.toContain(createRes.body.id);
    });

    it("forbids a DEVELOPER member from deleting a label (403)", async () => {
      const { admin, project, dev } = await setupProjectWithMembers();
      const createRes = await request(app)
        .post(`/api/projects/${project.id}/labels`)
        .set("Authorization", auth(admin))
        .send({ name: "protected" });

      const res = await request(app)
        .delete(`/api/projects/${project.id}/labels/${createRes.body.id}`)
        .set("Authorization", auth(dev));
      expect(res.status).toBe(403);
    });

    it("rejects a non-member with 403", async () => {
      const { admin, project, outsider } = await setupProjectWithMembers();
      const createRes = await request(app)
        .post(`/api/projects/${project.id}/labels`)
        .set("Authorization", auth(admin))
        .send({ name: "outsider-target" });

      const res = await request(app)
        .delete(`/api/projects/${project.id}/labels/${createRes.body.id}`)
        .set("Authorization", auth(outsider));
      expect(res.status).toBe(403);
    });

    it("returns 404 for a nonexistent label", async () => {
      const { admin, project } = await setupProjectWithMembers();
      const res = await request(app)
        .delete(`/api/projects/${project.id}/labels/${NIL_UUID}`)
        .set("Authorization", auth(admin));
      expect(res.status).toBe(404);
    });

    it("rejects unauthenticated requests with 401", async () => {
      const { admin, project } = await setupProjectWithMembers();
      const createRes = await request(app)
        .post(`/api/projects/${project.id}/labels`)
        .set("Authorization", auth(admin))
        .send({ name: "no-auth-delete" });

      const res = await request(app).delete(
        `/api/projects/${project.id}/labels/${createRes.body.id}`
      );
      expect(res.status).toBe(401);
    });
  });
});
