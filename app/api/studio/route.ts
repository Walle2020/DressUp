import { studioHealth } from "@/lib/studio";

export const dynamic = "force-dynamic";

/** For checking a deployment: whether pictures can be paid for, and what stops them. Numbers only, about nobody in particular. */
export const GET = async () => Response.json(await studioHealth());
