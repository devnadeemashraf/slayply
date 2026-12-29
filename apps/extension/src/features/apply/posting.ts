import { jobReadSchema, LIMITS } from "@slayply/core";
import { z } from "zod";

const facts = jobReadSchema.pick({ title: true, company: true, location: true, salary: true });

/** Only the posting and match survive a panel restart. Never restore field refs or answers. */
export const postingSchema = z.object({
  key: z.string().min(1),
  text: z.string().min(1).max(LIMITS.jdChars),
  started: z.boolean().optional(),
  posting: z.object({ title: z.string(), facts }),
  job: z
    .object({
      info: facts.extend({ workMode: jobReadSchema.shape.workMode }),
      match: z.object({
        score: z.number().min(0).max(100),
        band: z.enum(["strong", "possible", "weak"]),
        requirements: jobReadSchema.shape.requirements,
        targets: z.array(z.object({ label: z.string(), verdict: jobReadSchema.shape.roleFit })),
        dealbreakers: z.array(z.string()),
      }),
    })
    .optional(),
});
