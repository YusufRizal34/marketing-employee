import cron, { type ScheduledTask } from "node-cron";
import { prisma } from "@/lib/prisma";
import { enqueueJob } from "@/lib/queue";

const globalScheduler = globalThis as unknown as {
  schedulerStarted?: boolean;
  ruleTasks?: Map<string, ScheduledTask>;
  dueCheckTask?: ScheduledTask;
};

export async function refreshAutomationSchedules() {
  if (!globalScheduler.ruleTasks) {
    globalScheduler.ruleTasks = new Map();
  }

  for (const [, task] of globalScheduler.ruleTasks) {
    task.stop();
  }
  globalScheduler.ruleTasks.clear();

  const activeRules = await prisma.automationRule.findMany({
    where: { isActive: true },
  });

  for (const rule of activeRules) {
    if (!cron.validate(rule.cronExpression)) {
      continue;
    }

    const task = cron.schedule(rule.cronExpression, () => {
      enqueueJob("RUN_AUTOMATION", { ruleId: rule.id }).catch((err) => {
        console.error(`Scheduled rule ${rule.id} failed:`, err);
      });
    });

    globalScheduler.ruleTasks.set(rule.id, task);
  }
}

export function ensureSchedulerStarted() {
  if (globalScheduler.schedulerStarted) return;
  if (process.env.ENABLE_LOCAL_SCHEDULER === "false") return;

  globalScheduler.schedulerStarted = true;

  globalScheduler.dueCheckTask = cron.schedule("* * * * *", () => {
    enqueueJob("CHECK_SCHEDULED", {}).catch((err) => {
      console.error("Due content check failed:", err);
    });
  });

  refreshAutomationSchedules().catch((err) => {
    console.error("Initial schedule load failed:", err);
  });
}
