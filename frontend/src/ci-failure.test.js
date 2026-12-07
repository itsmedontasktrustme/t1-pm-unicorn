describe("CI failure verification", () => {
  it("intentionally fails to verify frontend CI reporting", () => {
    throw new Error("INTENTIONAL FRONTEND CI TEST FAILURE — remove after CI reporting has been verified");
  });
});
