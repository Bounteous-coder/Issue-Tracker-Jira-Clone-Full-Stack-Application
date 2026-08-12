const request = require("supertest");
const app = require("../src/app");
const { createUser, signToken, createProject, addMember, createIssue, uniqueEmail } = require("./setup");

const auth = (user) => `Bearer ${signToken(user)}`;
const NIL_UUID = "00000000-0000-0000-0000-000000000000";

/**
 * A project with:
 *  - `admin`: creator, holds project-scoped ADMIN role (platform Role is
 *    deliberately DEVELOPER, to prove authorization is driven by
 *    ProjectMember.role, not User.role, per API_CONTRACT.md).
 *  - `dev`: a DEVELOPER project member.
 *  - `outsider`: a registered user who is not a member of the project.
 */
async function setupProjectWithMembers() {
  const admin = await createUser({ email: uniqueEmail("proj-admin"), role: "DEVELOPER" });
  const project = await createProject({ name: "Issue Test Project", ownerId: admin.id });
  const dev = await createUser({ email: uniqueEmail("proj-dev") });
  await addMember(project.id, dev.id, "DEVELOPER");
  const outsider = await createUser({ email: uniqueEmail("proj-outsider") });
  return { admin, project, dev, outsider };
}

describe("Issues", () => {
  describe("POST /api/projects/:projectId/issues", () => {
    it("creates an issue with default status/priority and reporter = current user", async () => {
      const { admin, project } = await setupProjectWithMembers();
      const res = await request(app)
        .post(`/api/projects/${project.id}/issues`)
        .set("Authorization", auth(admin))
        .send({ title: "Fix bug" });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ title: "Fix bug", status: "TODO", priority: "MEDIUM" });
      const reporterId = res.body.reporterId ?? res.body.reporter?.id;
      expect(reporterId).toBe(admin.id);
    });

    it("respects an explicit priority and assignee", async () => {
      const { admin, project, dev } = await setupProjectWithMembers();
      const res = await request(app)
        .post(`/api/projects/${project.id}/issues`)
        .set("Authorization", auth(admin))
        .send({ title: "Urgent fix", priority: "CRITICAL", assigneeId: dev.id });

      expect(res.status).toBe(201);
      expect(res.body.priority).toBe("CRITICAL");
      const assigneeId = res.body.assigneeId ?? res.body.assignee?.id;
      expect(assigneeId).toBe(dev.id);
    });

    it("rejects a non-member with 403", async () => {
      const { project, outsider } = await setupProjectWithMembers();
      const res = await request(app)
        .post(`/api/projects/${project.id}/issues`)
        .set("Authorization", auth(outsider))
        .send({ title: "Should fail" });
      expect(res.status).toBe(403);
    });

    it("rejects a missing title with 400", async () => {
      const { admin, project } = await setupProjectWithMembers();
      const res = await request(app)
        .post(`/api/projects/${project.id}/issues`)
        .set("Authorization", auth(admin))
        .send({ description: "no title" });
      expect(res.status).toBe(400);
    });

    it("returns 404 for a nonexistent project", async () => {
      const admin = await createUser({ email: uniqueEmail("noproj") });
      const res = await request(app)
        .post(`/api/projects/${NIL_UUID}/issues`)
        .set("Authorization", auth(admin))
        .send({ title: "Orphan issue" });
      expect(res.status).toBe(404);
    });

    it("rejects unauthenticated requests with 401", async () => {
      const { project } = await setupProjectWithMembers();
      const res = await request(app)
        .post(`/api/projects/${project.id}/issues`)
        .send({ title: "No token" });
      expect(res.status).toBe(401);
    });
  });

  describe("GET /api/projects/:projectId/issues", () => {
    it("lists issues for a member and supports the status filter", async () => {
      const { admin, project } = await setupProjectWithMembers();
      await createIssue({ projectId: project.id, reporterId: admin.id, title: "A", status: "TODO" });
      await createIssue({ projectId: project.id, reporterId: admin.id, title: "B", status: "DONE" });

      const res = await request(app)
        .get(`/api/projects/${project.id}/issues`)
        .query({ status: "DONE" })
        .set("Authorization", auth(admin));

      expect(res.status).toBe(200);
      const items = Array.isArray(res.body) ? res.body : res.body.data;
      expect(items.length).toBeGreaterThanOrEqual(1);
      expect(items.every((i) => i.status === "DONE")).toBe(true);
    });

    it("supports the priority filter", async () => {
      const { admin, project } = await setupProjectWithMembers();
      await createIssue({ projectId: project.id, reporterId: admin.id, title: "Low", priority: "LOW" });
      await createIssue({ projectId: project.id, reporterId: admin.id, title: "Critical", priority: "CRITICAL" });

      const res = await request(app)
        .get(`/api/projects/${project.id}/issues`)
        .query({ priority: "CRITICAL" })
        .set("Authorization", auth(admin));

      expect(res.status).toBe(200);
      const items = Array.isArray(res.body) ? res.body : res.body.data;
      expect(items.every((i) => i.priority === "CRITICAL")).toBe(true);
    });

    it("rejects a non-member with 403", async () => {
      const { project, outsider } = await setupProjectWithMembers();
      const res = await request(app)
        .get(`/api/projects/${project.id}/issues`)
        .set("Authorization", auth(outsider));
      expect(res.status).toBe(403);
    });
  });

  describe("GET /api/issues/:id", () => {
    it("includes reporter, assignee, labels and comments", async () => {
      const { admin, project, dev } = await setupProjectWithMembers();
      const issue = await createIssue({
        projectId: project.id,
        reporterId: admin.id,
        assigneeId: dev.id,
        title: "Detailed",
      });

      const res = await request(app).get(`/api/issues/${issue.id}`).set("Authorization", auth(admin));
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("comments");
      expect(res.body).toHaveProperty("labels");
      expect(res.body).toHaveProperty("reporter");
      expect(res.body).toHaveProperty("assignee");
    });

    it("returns 404 for a nonexistent issue", async () => {
      const admin = await createUser({ email: uniqueEmail("noissue") });
      const res = await request(app).get(`/api/issues/${NIL_UUID}`).set("Authorization", auth(admin));
      expect(res.status).toBe(404);
    });

    it("rejects a non-member with 403", async () => {
      const { admin, project, outsider } = await setupProjectWithMembers();
      const issue = await createIssue({ projectId: project.id, reporterId: admin.id, title: "Secret" });
      const res = await request(app).get(`/api/issues/${issue.id}`).set("Authorization", auth(outsider));
      expect(res.status).toBe(403);
    });
  });

  describe("PATCH /api/issues/:id", () => {
    it("updates status and records an Activity entry", async () => {
      const { admin, project } = await setupProjectWithMembers();
      const issue = await createIssue({ projectId: project.id, reporterId: admin.id, title: "Move me" });

      const res = await request(app)
        .patch(`/api/issues/${issue.id}`)
        .set("Authorization", auth(admin))
        .send({ status: "IN_PROGRESS" });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe("IN_PROGRESS");

      const activityRes = await request(app)
        .get(`/api/issues/${issue.id}/activity`)
        .set("Authorization", auth(admin));
      expect(activityRes.status).toBe(200);
      const activities = Array.isArray(activityRes.body) ? activityRes.body : activityRes.body.data;
      expect(activities.length).toBeGreaterThan(0);
    });

    it("walks an issue through the full status lifecycle", async () => {
      const { admin, project } = await setupProjectWithMembers();
      const issue = await createIssue({ projectId: project.id, reporterId: admin.id, title: "Lifecycle" });

      for (const status of ["IN_PROGRESS", "IN_REVIEW", "DONE"]) {
        const res = await request(app)
          .patch(`/api/issues/${issue.id}`)
          .set("Authorization", auth(admin))
          .send({ status });
        expect(res.status).toBe(200);
        expect(res.body.status).toBe(status);
      }
    });

    it("reassigns an issue to another project member", async () => {
      const { admin, project, dev } = await setupProjectWithMembers();
      const issue = await createIssue({ projectId: project.id, reporterId: admin.id, title: "Assign me" });

      const res = await request(app)
        .patch(`/api/issues/${issue.id}`)
        .set("Authorization", auth(admin))
        .send({ assigneeId: dev.id });
      expect(res.status).toBe(200);
      const assigneeId = res.body.assigneeId ?? res.body.assignee?.id;
      expect(assigneeId).toBe(dev.id);
    });

    it("rejects an invalid status enum value with 400", async () => {
      const { admin, project } = await setupProjectWithMembers();
      const issue = await createIssue({ projectId: project.id, reporterId: admin.id, title: "Invalid" });

      const res = await request(app)
        .patch(`/api/issues/${issue.id}`)
        .set("Authorization", auth(admin))
        .send({ status: "NOT_A_REAL_STATUS" });
      expect(res.status).toBe(400);
    });

    it("rejects a non-member with 403", async () => {
      const { admin, project, outsider } = await setupProjectWithMembers();
      const issue = await createIssue({ projectId: project.id, reporterId: admin.id, title: "Guarded" });

      const res = await request(app)
        .patch(`/api/issues/${issue.id}`)
        .set("Authorization", auth(outsider))
        .send({ title: "Hacked" });
      expect(res.status).toBe(403);
    });

    it("returns 404 updating a nonexistent issue", async () => {
      const admin = await createUser({ email: uniqueEmail("patchmissing") });
      const res = await request(app)
        .patch(`/api/issues/${NIL_UUID}`)
        .set("Authorization", auth(admin))
        .send({ status: "DONE" });
      expect(res.status).toBe(404);
    });
  });

  describe("DELETE /api/issues/:id", () => {
    it("allows the reporter (plain DEVELOPER, non-admin) to delete their own issue", async () => {
      const { project, dev } = await setupProjectWithMembers();
      const issue = await createIssue({ projectId: project.id, reporterId: dev.id, title: "Mine" });

      const res = await request(app).delete(`/api/issues/${issue.id}`).set("Authorization", auth(dev));
      expect([200, 204]).toContain(res.status);
    });

    it("forbids a DEVELOPER who is neither the reporter nor ADMIN/PM (403)", async () => {
      const { admin, project, dev } = await setupProjectWithMembers();
      const issue = await createIssue({ projectId: project.id, reporterId: admin.id, title: "Not mine" });

      const res = await request(app).delete(`/api/issues/${issue.id}`).set("Authorization", auth(dev));
      expect(res.status).toBe(403);
    });

    it("allows the project ADMIN to delete any issue, including ones they didn't report", async () => {
      const { admin, project, dev } = await setupProjectWithMembers();
      const issue = await createIssue({ projectId: project.id, reporterId: dev.id, title: "Admin can delete" });

      const res = await request(app).delete(`/api/issues/${issue.id}`).set("Authorization", auth(admin));
      expect([200, 204]).toContain(res.status);
    });

    it("returns 404 deleting a nonexistent issue", async () => {
      const admin = await createUser({ email: uniqueEmail("delmissing") });
      const res = await request(app)
        .delete(`/api/issues/${NIL_UUID}`)
        .set("Authorization", auth(admin));
      expect(res.status).toBe(404);
    });
  });

  describe("GET /api/issues/:id/activity", () => {
    it("returns the issue history feed newest first", async () => {
      const { admin, project } = await setupProjectWithMembers();
      const issue = await createIssue({ projectId: project.id, reporterId: admin.id, title: "History" });

      await request(app)
        .patch(`/api/issues/${issue.id}`)
        .set("Authorization", auth(admin))
        .send({ priority: "HIGH" });
      await request(app)
        .patch(`/api/issues/${issue.id}`)
        .set("Authorization", auth(admin))
        .send({ status: "IN_PROGRESS" });

      const res = await request(app)
        .get(`/api/issues/${issue.id}/activity`)
        .set("Authorization", auth(admin));
      expect(res.status).toBe(200);

      const activities = Array.isArray(res.body) ? res.body : res.body.data;
      expect(activities.length).toBeGreaterThanOrEqual(2);

      const timestamps = activities.map((a) => new Date(a.createdAt).getTime());
      const sortedDesc = [...timestamps].sort((a, b) => b - a);
      expect(timestamps).toEqual(sortedDesc);
    });
  });
});
