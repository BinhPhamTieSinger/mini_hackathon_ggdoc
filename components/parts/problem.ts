/** Turns the server's message about a failed AI step into a title and what to do next. */
export function aiProblem(message: string, step: "list_tasks" | "assign_tasks"): { title: string; body: string; retry: boolean } {
  if (/AI attempts/.test(message)) return { title: "This project is out of AI attempts", body: "You can still edit the plan by hand.", retry: false };
  if (/one task per member/.test(message)) return { title: "Too few tasks for the group", body: message, retry: false };
  if (/too few tasks/.test(message)) return { title: "AI returned too few tasks", body: "Try again, or add them by hand.", retry: true };
  return { title: step === "list_tasks" ? "AI couldn’t list the tasks" : "AI couldn’t divide the work", body: `Nothing was changed. ${message}`, retry: true };
}
