const request = require("supertest");
const app = require("../src/app");
const { createUser, signToken, createProject, addMember, createIssue, uniqueEmail } = require("./setup");

const auth = (user) => `Bearer ${signToken(user)}`;
const NIL_UUID = "00000000-0000-0000-0000-000000000000";

async function setupIssue() {
  const admin = await createUser({ email: uniqueEmail("c-admin"), role: "DEVELOPER" });
  const project = await createProject({ name: "Comment Project", ownerId: admin.id });
  const dev = await createUser({ email: uniqueEmail("c-dev") });
  await addMember(project.id, dev.id, "DEVELOPER");
  const outsider = await createUser({ email: uniqueEmail("c-outsider") });
  const issue = await createIssue({ projectId: project.id, reporterId: admin.id, title: "Commentable" });
  return { admin, project, dev, outsider, issue };
}

describe("Comments", () => {
  describe("POST /api/issues/:id/comments", () => {
    it("creates a comment authored by the current user (201)", async () => {
      const { admin, issue } = await setupIssue();
      const res = await request(app)
        .post(`/api/issues/${issue.id}/comments`)
        .set("Authorization", auth(admin))
        .send({ content: "Looks good to me" });

      expect(res.status).toBe(201);
      expect(res.body.content).toBe("Looks good to me");
      const authorId = res.body.authorId ?? res.body.author?.id;
      expect(authorId).toBe(admin.id);
    });

    it("allows any project member (not just the reporter) to comment", async () => {
      const { dev, issue } = await setupIssue();
      const res = await request(app)
        .post(`/api/issues/${issue.id}/comments`)
        .set("Authorization", auth(dev))
        .send({ content: "Adding context" });
      expect(res.status).toBe(201);
    });

    it("rejects a non-member with 403", async () => {
      const { outsider, issue } = await setupIssue();
      const res = await request(app)
        .post(`/api/issues/${issue.id}/comments`)
        .set("Authorization", auth(outsider))
        .send({ content: "Should not work" });
      expect(res.status).toBe(403);
    });

    it("rejects missing content with 400", async () => {
      const { admin, issue } = await setupIssue();
      const res = await request(app)
        .post(`/api/issues/${issue.id}/comments`)
        .set("Authorization", auth(admin))
        .send({});
      expect(res.status).toBe(400);
    });

    it("rejects empty-string content with 400", async () => {
      const { admin, issue } = await setupIssue();
      const res = await request(app)
        .post(`/api/issues/${issue.id}/comments`)
        .set("Authorization", auth(admin))
        .send({ content: "" });
      expect(res.status).toBe(400);
    });

    it("returns 404 for a nonexistent issue", async () => {
      const admin = await createUser({ email: uniqueEmail("c-noissue") });
      const res = await request(app)
        .post(`/api/issues/${NIL_UUID}/comments`)
        .set("Authorization", auth(admin))
        .send({ content: "Orphan comment" });
      expect(res.status).toBe(404);
    });

    it("rejects unauthenticated requests with 401", async () => {
      const { issue } = await setupIssue();
      const res = await request(app).post(`/api/issues/${issue.id}/comments`).send({ content: "No token" });
      expect(res.status).toBe(401);
    });
  });

  describe("GET /api/issues/:id/comments", () => {
    it("returns a paginated list of comments for the issue", async () => {
      const { admin, issue } = await setupIssue();
      await request(app)
        .post(`/api/issues/${issue.id}/comments`)
        .set("Authorization", auth(admin))
        .send({ content: "First" });
      await request(app)
        .post(`/api/issues/${issue.id}/comments`)
        .set("Authorization", auth(admin))
        .send({ content: "Second" });

      const res = await request(app)
        .get(`/api/issues/${issue.id}/comments`)
        .set("Authorization", auth(admin));
      expect(res.status).toBe(200);

      const items = Array.isArray(res.body) ? res.body : res.body.data;
      expect(items.length).toBeGreaterThanOrEqual(2);
    });

    it("rejects a non-member with 403", async () => {
      const { outsider, issue } = await setupIssue();
      const res = await request(app)
        .get(`/api/issues/${issue.id}/comments`)
        .set("Authorization", auth(outsider));
      expect(res.status).toBe(403);
    });

    it("returns 404 for a nonexistent issue", async () => {
      const admin = await createUser({ email: uniqueEmail("c-list-noissue") });
      const res = await request(app)
        .get(`/api/issues/${NIL_UUID}/comments`)
        .set("Authorization", auth(admin));
      expect(res.status).toBe(404);
    });
  });
});
