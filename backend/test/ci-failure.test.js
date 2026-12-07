describe("CI failure verification", () => {
  it("intentionally fails to verify backend CI reporting", () => {
    throw new Error("INTENTIONAL BACKEND CI TEST FAILURE — remove after CI reporting has been verified");
  });
});
