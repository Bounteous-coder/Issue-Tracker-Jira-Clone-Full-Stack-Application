const request = require("supertest");
const app = require("../src/app");
const { createUser, signToken, createProject, createIssue, uniqueEmail } = require("./setup");

const auth = (user) => `Bearer ${signToken(user)}`;

describe("Dashboard", () => {
  describe("GET /api/dashboard", () => {
    it("aggregates issue counts across the current user's projects", async () => {
      const user = await createUser({ email: uniqueEmail("dash"), role: "DEVELOPER" });
      const project = await createProject({ name: "Dashboard Project", ownerId: user.id });
      await createIssue({ projectId: project.id, reporterId: user.id, title: "Open one", status: "TODO" });
      await createIssue({
        projectId: project.id,
        reporterId: user.id,
        assigneeId: user.id,
        title: "Done one",
        status: "DONE",
      });

      const res = await request(app).get("/api/dashboard").set("Authorization", auth(user));
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("totalIssues");
      expect(res.body).toHaveProperty("openIssues");
      expect(res.body).toHaveProperty("completedIssues");
      expect(res.body).toHaveProperty("byPriority");
      expect(res.body).toHaveProperty("byStatus");
      expect(res.body).toHaveProperty("assignedToMe");
      expect(res.body).toHaveProperty("recentActivity");
      expect(res.body.totalIssues).toBeGreaterThanOrEqual(2);
      expect(res.body.completedIssues).toBeGreaterThanOrEqual(1);
    });

    it("does not include issues from projects the user is not a member of", async () => {
      const user = await createUser({ email: uniqueEmail("dash-scope") });
      const other = await createUser({ email: uniqueEmail("dash-other") });
      const otherProject = await createProject({ name: "Not mine", ownerId: other.id });
      await createIssue({ projectId: otherProject.id, reporterId: other.id, title: "Not visible" });

      const res = await request(app).get("/api/dashboard").set("Authorization", auth(user));
      expect(res.status).toBe(200);
      expect(res.body.totalIssues).toBe(0);
    });

    it("rejects unauthenticated requests with 401", async () => {
      const res = await request(app).get("/api/dashboard");
      expect(res.status).toBe(401);
    });
  });
});
